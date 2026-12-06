/**
 * v3 验收：虚影专项 + 流畅性量化 + 交互规范
 * 页面内 rAF 逐帧采样，直接读 DOMMatrix 取关节角度 / 缩放 / 位移，不靠肉眼猜。
 */
const http = require('http')
const fs = require('fs')
const path = require('path')
const sharp = require('sharp')

const OUT = 'D:/weddingCode/wedding-backEnd/.tmp-img/accept2'
const RIGDIR = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/rig'
const SRCDIR = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'
fs.mkdirSync(OUT, { recursive: true })
const results = []
const errors = []
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
function getJson(p) {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9222' + p, (r) => {
      let d = ''
      r.on('data', (c) => (d += c))
      r.on('end', () => { try { resolve(JSON.parse(d)) } catch (e) { reject(e) } })
    }).on('error', reject)
  })
}
function check(name, pass, detail) {
  results.push({ name, pass: !!pass, detail })
  console.log((pass ? 'PASS  ' : 'FAIL  ') + name + '  ' + JSON.stringify(detail))
}

/** 曲线指标：帧间跳变 / 有效帧数 / 回位过冲 */
function curve(series, key) {
  const vals = series.map(s => s[key])
  let maxJump = 0, hardCuts = 0
  for (let i = 1; i < vals.length; i++) {
    const d = Math.abs(vals[i] - vals[i - 1])
    maxJump = Math.max(maxJump, d)
    if (d > 25) hardCuts++
  }
  const active = series.filter(s => Math.abs(s[key]) > 1.5)
  const distinct = new Set(vals.map(v => Math.round(v * 2) / 2)).size
  return { maxJump: Math.round(maxJump * 10) / 10, hardCuts, activeFrames: active.length, distinct }
}

;(async () => {
  // ---------- 0. 素材层：alpha 互补 1:1 像素校验（虚影根因的硬证据） ----------
  const RIGS = {
    groom: { w: 184, h: 579, parts: ['fore'] },
    bride: { w: 212, h: 601, parts: ['fore'] },
    cat: { w: 184, h: 312, parts: ['head', 'tail', 'paw'] },
    dog: { w: 212, h: 328, parts: ['head', 'tail'] },
  }
  const cream = [247, 241, 231]
  const flatten = (buf, n) => {
    const o = Buffer.alloc(n * 3)
    for (let i = 0; i < n; i++) {
      const a = buf[i * 4 + 3] / 255
      for (let c = 0; c < 3; c++) o[i * 3 + c] = Math.round(cream[c] * (1 - a) + buf[i * 4 + c] * a)
    }
    return o
  }
  for (const [name, r] of Object.entries(RIGS)) {
    const n = r.w * r.h
    const orig = await sharp(path.join(SRCDIR, name + '.png')).ensureAlpha().raw().toBuffer()
    const body = await sharp(path.join(RIGDIR, `${name}-body.png`)).ensureAlpha().raw().toBuffer()
    // alpha 互补检测：body 与每个部件在同一像素上不得同时不透明
    let overlap = 0
    for (const p of r.parts) {
      const m = await sharp(path.join(RIGDIR, `${name}-${p}.png`)).ensureAlpha().raw().toBuffer()
      for (let i = 0; i < n; i++) if (body[i * 4 + 3] > 8 && m[i * 4 + 3] > 8) overlap++
    }
    // 静止合成顺序：under(底) -> body(挖空) -> 部件(原位覆盖)
    const layers = [{ input: path.join(RIGDIR, `${name}-under.png`), left: 0, top: 0 },
      { input: path.join(RIGDIR, `${name}-body.png`), left: 0, top: 0 }]
      .concat(r.parts.map(p => ({ input: path.join(RIGDIR, `${name}-${p}.png`), left: 0, top: 0 })))
    const merged = await sharp({ create: { width: r.w, height: r.h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(layers).ensureAlpha().raw().toBuffer()
    const under = await sharp(path.join(RIGDIR, `${name}-under.png`)).ensureAlpha().raw().toBuffer()
    let underPx = 0
    for (let i = 0; i < n; i++) if (under[i * 4 + 3] > 250) underPx++
    check(`S-${name} 挖空区有常驻 inpainting 底色`, underPx > 500, { underPx })
    const A = flatten(orig, n), B = flatten(merged, n)
    let diff = 0
    for (let i = 0; i < n * 3; i++) if (Math.abs(A[i] - B[i]) > 6) diff++
    check(`S-${name} body/部件 alpha 严格互补(重叠像素=0)`, overlap === 0, { overlap })
    check(`S-${name} 静止 1:1 逐像素还原(差异=0)`, diff === 0, { diffChannels: diff })
  }
  const patches = fs.readdirSync(RIGDIR).filter(f => f.includes('patch'))
  check('S-patch 素材层已彻底移除补丁图', patches.length === 0, patches)

  // ---------- CDP ----------
  let tabs
  for (let i = 0; i < 30; i++) { try { tabs = await getJson('/json'); break } catch (e) { await delay(300) } }
  const page = tabs.find((t) => t.type === 'page')
  if (!page) throw new Error('no page target')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej) })
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return }
    if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text))
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console: ' + m.params.args.map((a) => a.value || a.description).join(' '))
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push('log: ' + m.params.entry.text + ' @ ' + (m.params.entry.url || ''))
  })
  const send = (method, params = {}) => new Promise((resolve) => {
    const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params }))
  })
  async function ev(expr) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.text)
    return r.result?.result?.value
  }
  async function shot(name) {
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64'))
  }

  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true, screenWidth: 390, screenHeight: 844 })
  await send('Page.navigate', { url: 'http://127.0.0.1:5173/' })
  await delay(2800)

  // ---------- A. 静止基线 ----------
  const init = await ev(`(() => {
    const c = document.querySelector('.cover__canvas');
    const r = c.getBoundingClientRect();
    const imgs = [...document.querySelectorAll('.cover__canvas img')];
    const semi = imgs.filter(i => { const o = parseFloat(getComputedStyle(i).opacity); return o > 0.01 && o < 0.99 }).map(i => i.getAttribute('src'));
    return {
      canvas: Math.round(r.width) + 'x' + Math.round(r.height),
      bgOk: (() => { const b = document.querySelector('.cover__bg'); return b.complete && b.naturalWidth > 0 })(),
      imgBroken: imgs.filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src')),
      semiTransparent: semi,
      actors: [...document.querySelectorAll('[data-actor]')].map(a => a.dataset.actor),
      tags: [...document.querySelectorAll('.actor__tag')].map(e => e.innerText.replace(/\\s+/g, '')),
      boot: !!document.getElementById('boot'),
      patchLayers: document.querySelectorAll('.rig__patch').length,
      flipLayers: document.querySelectorAll('.rig__flip').length,
      foreCount: document.querySelectorAll('.rig__fore').length,
      headCount: document.querySelectorAll('.rig__head').length,
      tailCount: document.querySelectorAll('.rig__tail').length,
      pawCount: document.querySelectorAll('.rig__paw').length,
      prepCount: document.querySelectorAll('.rig__prep').length,
      underCount: document.querySelectorAll('.rig__under').length,
    };
  })()`)
  console.log('INITIAL', JSON.stringify(init))
  await shot('A0-static')
  check('A1 画布尺寸 390x844', init.canvas === '390x844', init.canvas)
  check('A2 底图加载', init.bgOk, init.bgOk)
  check('A3 全部图片加载成功(无404/空白)', init.imgBroken.length === 0, init.imgBroken)
  check('A4 四个角色热区', init.actors.length === 4 && ['cat','groom','bride','dog'].every(k => init.actors.includes(k)), init.actors)
  check('A5 名牌 姜健/易静/JOJO/COCO', ['姜健','易静','JOJO','COCO'].every(n => init.tags.some(t => t.includes(n))), init.tags)
  check('A6 启动遮罩已移除', init.boot === false, init.boot)
  check('A7 运行时无补丁层 / 无翻转层', init.patchLayers === 0 && init.flipLayers === 0, { patch: init.patchLayers, flip: init.flipLayers })
  check('A8 骨骼层齐全(前臂2/头2/尾2/爪1/预备4)', init.foreCount === 2 && init.headCount === 2 && init.tailCount === 2 && init.pawCount === 1 && init.prepCount === 4, { fore: init.foreCount, head: init.headCount, tail: init.tailCount, paw: init.pawCount, prep: init.prepCount })
  check('A9 静止态无半透明叠加层(虚影零来源)', init.semiTransparent.length === 0, init.semiTransparent)
  check('A9b 四个角色均有常驻 inpainting 底色层', init.underCount === 4, init.underCount)

  // ---------- B. 逐帧采样 ----------
  const probeSrc = `function() {
    const M = (el) => el ? new DOMMatrix(getComputedStyle(el).transform) : null;
    const rot = el => { const m = M(el); return m ? Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI * 10) / 10 : 0 };
    const sy  = el => { const m = M(el); return m ? Math.round(Math.hypot(m.c, m.d) * 1000) / 1000 : 1 };
    const ty  = el => { const m = M(el); return m ? Math.round(m.f * 10) / 10 : 0 };
    const tx  = el => { const m = M(el); return m ? Math.round(m.e * 10) / 10 : 0 };
    const op  = el => el ? Math.round(parseFloat(getComputedStyle(el).opacity) * 100) / 100 : 0;
    const g = (k, s) => document.querySelector('[data-actor="' + k + '"] ' + s);
    return {
      t0: performance.now(),
      prepY: ty(g('bride', '.rig__prep')), prepSY: sy(g('bride', '.rig__prep')),
      gPrepY: ty(g('groom', '.rig__prep')), cPrepY: ty(g('cat', '.rig__prep')), dPrepY: ty(g('dog', '.rig__prep')),
      groomFore: rot(g('groom', '.rig__fore')), groomBody: rot(g('groom', '.rig__body')),
      groomBodyX: tx(g('groom', '.rig__body')), groomHand: op(g('groom', '.rig__hand')),
      brideFore: rot(g('bride', '.rig__fore')), brideBody: rot(g('bride', '.rig__body')),
      brideBodyX: tx(g('bride', '.rig__body')),
      catHeadRot: rot(g('cat', '.rig__head')), catHeadSY: sy(g('cat', '.rig__head')),
      catHeadY: ty(g('cat', '.rig__head')), catPawRot: rot(g('cat', '.rig__paw')),
      catPawY: ty(g('cat', '.rig__paw')), catTail: rot(g('cat', '.rig__tail')),
      catBody: rot(g('cat', '.rig__body')),
      dogHeadRot: rot(g('dog', '.rig__head')), dogHeadSY: sy(g('dog', '.rig__head')),
      dogTail: rot(g('dog', '.rig__tail')), dogBodyY: ty(g('dog', '.rig__body')),
      bubble: (document.querySelector('.cover__bubble') || {}).innerText || '',
      dogGlow: !!document.querySelector('.cover__dog-glow'),
      // 只检测骨骼部件层；点赞手是刻意的前景手势贴纸，其淡入不属于"静态副本虚影"
      semi: [...document.querySelectorAll('[data-actor] .rig__part')].filter(i => { const o = parseFloat(getComputedStyle(i).opacity); return o > 0.01 && o < 0.99 }).length,
    };
  }`
  await ev(`window.__probe = ${probeSrc}`)

  /**
   * 曲线采样与截图必须分离：CDP 截图会阻塞页面 rAF，GSAP 按真实时间一帧补进大段
   * 时间，制造出 50~110° 的假"跳变"。纯采样轮不截图，截图轮不参与曲线判定。
   */
  async function sample(label, key, duration = 2300) {
    const sel = key === 'heart' ? '.cover__heart' : `[data-actor="${key}"]`
    await ev(`window.__samples = []; window.__stop = false; window.__t0 = performance.now();`)
    await ev(`document.querySelector('${sel}').click()`)
    await ev(`(function tick(){ if (window.__stop) return; const s = window.__probe(); s.t = Math.round(performance.now() - window.__t0); window.__samples.push(s); requestAnimationFrame(tick); })()`)
    await delay(duration)
    await ev(`window.__stop = true`)
    const raw = await ev(`window.__samples`)
    for (const k of ['brideFore', 'groomFore', 'catHeadRot', 'catPawRot', 'dogHeadRot']) {
      for (let i = 1; i < raw.length; i++) {
        const d = Math.abs(raw[i][k] - raw[i - 1][k])
        if (d > 20) console.log(`JUMP ${label} ${k} t=${raw[i].t} ${raw[i - 1][k]} -> ${raw[i][k]} (${d.toFixed(1)})`)
      }
    }
    console.log('SERIES ' + label + ' (' + raw.length + ' frames) ' + [0, 100, 200, 400, 700, 1000, 1300, 1600, 1900].map(t => { const s = raw.reduce((b, x) => Math.abs(x.t - t) < Math.abs(b.t - t) ? x : b, raw[0]); return `${t}:${s.brideFore}/${s.groomFore}/${s.catHeadRot}/${s.catPawY}` }).join(' '))
    return raw
  }
  /**
   * 截图轮：每个时刻独立重新触发一次动作再截一张。
   * CDP 截图本身耗时 200~500ms，若连续截 5 张，时间会累积漂移，后面拍到的其实是动作回位后的画面。
   */
  async function shoot(label, key, times) {
    const sel = key === 'heart' ? '.cover__heart' : `[data-actor="${key}"]`
    for (const t of times) {
      await ev(`document.querySelector('${sel}').click()`)
      await delay(t)
      await shot(label + '-t' + t)
    }
  }
  const firstActive = (raw, key, thr) => {
    const i = raw.findIndex(s => Math.abs(s[key]) > thr)
    return i < 0 ? Infinity : raw[i].t
  }

  // --- 新娘挥手 ---
  const bride = await sample('B-bride', 'bride')
  await shoot('B-bride', 'bride', [130, 420, 760, 1150, 1500])
  const bc = curve(bride, 'brideFore')
  check('B1 前臂举到头侧成挥手姿态(<=-150°)', Math.min(...bride.map(s => s.brideFore)) <= -150, { min: Math.min(...bride.map(s => s.brideFore)) })
  check('B2 关节动作而非整片刚体(|前臂|>=15x|躯干|)', Math.abs(Math.min(...bride.map(s => s.brideFore))) >= 15 * Math.max(...bride.map(s => Math.abs(s.brideBody)), 0.1), { fore: Math.min(...bride.map(s => s.brideFore)), body: Math.max(...bride.map(s => Math.abs(s.brideBody))) })
  check('B3 挥手连续往复(>=6个不同角度)', bc.distinct >= 6, bc)
  check('B4 曲线连续无硬切(最大帧间跳变<20°、跳变次数=0)', bc.maxJump < 20 && bc.hardCuts === 0, bc)
  check('B5 动作持续>1.3s 且逐帧插值(有效帧>=60)', bc.activeFrames >= 60, { activeFrames: bc.activeFrames, total: bride.length })
  check('B6 存在预备动作(前160ms躯干反向微沉)', bride.some(s => s.t < 160 && s.prepY > 0.6) && bride.some(s => s.t > 500 && Math.abs(s.prepY) < 0.3), { early: bride.filter(s => s.t < 160).map(s => s.prepY), late: bride[bride.length - 1].prepY })
  check('B7 弹性余震回位(峰后角度序列有过冲/非单调)', (() => { const seg = bride.filter(s => s.t > 1500 && s.t < 2150).map(s => s.brideFore); return seg.some(v => v > 1.5) && new Set(seg.map(v => Math.round(v))).size >= 4 })(), bride.filter(s => s.t > 1500 && s.t < 2150).map(s => s.brideFore).slice(0, 18))
  check('B8 全程无半透明部件层(零虚影)', bride.every(s => s.semi === 0), { max: Math.max(...bride.map(s => s.semi)) })
  check('B9 台词「见到你真好！」', bride.some(s => s.bubble.includes('见到你真好')), bride.find(s => s.bubble)?.bubble || '')
  check('B10 结束归位', Math.abs(bride[bride.length - 1].brideFore) < 3, bride[bride.length - 1].brideFore)

  // --- 新郎点赞 ---
  await delay(500)
  const groom = await sample('B-groom', 'groom')
  await shoot('B-groom', 'groom', [130, 420, 760, 1150, 1500])
  const gc = curve(groom, 'groomFore')
  check('B11 前臂抬到胸前(>=+95°)', Math.max(...groom.map(s => s.groomFore)) >= 95, { max: Math.max(...groom.map(s => s.groomFore)) })
  check('B12 点赞手部件真实渲染且淡入', groom.some(s => s.groomHand > 0.8) && await ev(`(() => { const h = document.querySelector('[data-actor="groom"] .rig__hand'); return !!(h && h.complete && h.naturalWidth > 0) })()`), { opacity: Math.max(...groom.map(s => s.groomHand)) })
  check('B13 曲线连续无硬切', gc.maxJump < 20 && gc.hardCuts === 0, gc)
  check('B14 预备动作存在', groom.some(s => s.t < 160 && s.gPrepY > 0.6), groom.filter(s => s.t < 160).map(s => s.gPrepY))
  check('B15 点头(躯干角度变化>1.5°)', Math.max(...groom.map(s => Math.abs(s.groomBody))) > 1.5, Math.max(...groom.map(s => Math.abs(s.groomBody))))
  check('B16 台词「等你来呀！」', groom.some(s => s.bubble.includes('等你来呀')), groom.find(s => s.bubble)?.bubble || '')
  check('B17 全程零半透明层', groom.every(s => s.semi === 0), { max: Math.max(...groom.map(s => s.semi)) })

  // --- 猫低头舔爪子 ---
  await delay(500)
  const cat = await sample('B-cat', 'cat')
  await shoot('B-cat', 'cat', [130, 420, 760, 1150, 1500])
  const minSY = Math.min(...cat.map(s => s.catHeadSY))
  const minPawY = Math.min(...cat.map(s => s.catPawY))
  const minPawRot = Math.min(...cat.map(s => s.catPawRot))
  check('B18 猫不再转圈(无 flip 层)', init.flipLayers === 0, init.flipLayers)
  check('B19 头真实低下(scaleY<=0.88 且倾角>=6°)', minSY <= 0.88 && Math.max(...cat.map(s => Math.abs(s.catHeadRot))) >= 6, { minScaleY: minSY, maxHeadRot: Math.max(...cat.map(s => Math.abs(s.catHeadRot))) })
  check('B20 前爪抬起(y<=-8px 且 rotation<=-10°)', minPawY <= -8 && minPawRot <= -10, { minPawY, minPawRot })
  check('B21 舔的往复(爪>=4个不同位移值)', new Set(cat.filter(s => s.t > 500 && s.t < 1200).map(s => Math.round(s.catPawY))).size >= 4, [...new Set(cat.filter(s => s.t > 500 && s.t < 1200).map(s => Math.round(s.catPawY)))])
  check('B22 尾巴跟随延迟(晚于躯干>=100ms)', firstActive(cat, 'catTail', 1.5) - firstActive(cat, 'catBody', 0.6) >= 100, { body: firstActive(cat, 'catBody', 0.6), tail: firstActive(cat, 'catTail', 1.5) })
  check('B23 猫曲线连续无硬切', (() => { const c = curve(cat, 'catHeadRot'); return c.maxJump < 12 && c.hardCuts === 0 })(), curve(cat, 'catHeadRot'))
  check('B24 台词「座位给你留好啦。」', cat.some(s => s.bubble.includes('座位给你留好')), cat.find(s => s.bubble)?.bubble || '')
  check('B25 全程零半透明层', cat.every(s => s.semi === 0), { max: Math.max(...cat.map(s => s.semi)) })
  check('B26 动作结束头/爪归位', Math.abs(cat[cat.length - 1].catHeadRot) < 3 && Math.abs(cat[cat.length - 1].catPawY) < 2, { head: cat[cat.length - 1].catHeadRot, pawY: cat[cat.length - 1].catPawY })

  // --- 点狗狗 ---
  await delay(500)
  const dog = await sample('B-dog', 'dog')
  await shoot('B-dog', 'dog', [130, 420, 760, 1150, 1500])
  check('B27 新娘伸前臂摸狗头(<=-40°)', Math.min(...dog.map(s => s.brideFore)) <= -40, { min: Math.min(...dog.map(s => s.brideFore)) })
  check('B28 狗头下压回弹(scaleY<=0.96 且峰值倾角>=5°)', Math.min(...dog.map(s => s.dogHeadSY)) <= 0.96 && Math.max(...dog.map(s => Math.abs(s.dogHeadRot))) >= 5, { minSY: Math.min(...dog.map(s => s.dogHeadSY)), maxRot: Math.max(...dog.map(s => Math.abs(s.dogHeadRot))) })
  check('B29 尾巴摇动(>=5个不同角度)', new Set(dog.map(s => Math.round(s.dogTail))).size >= 5, [...new Set(dog.map(s => Math.round(s.dogTail)))].slice(0, 12))
  check('B30 尾巴跟随延迟(晚于新娘躯干>=100ms)', firstActive(dog, 'dogTail', 1.5) - firstActive(dog, 'brideBody', 0.6) >= 100, { body: firstActive(dog, 'brideBody', 0.6), tail: firstActive(dog, 'dogTail', 1.5) })
  check('B31 设计稿「婚礼见！」气泡高亮而非重复气泡', dog.some(s => s.dogGlow) && !dog.some(s => s.bubble.includes('婚礼见')), { glow: dog.some(s => s.dogGlow) })
  check('B32 全程零半透明层', dog.every(s => s.semi === 0), { max: Math.max(...dog.map(s => s.semi)) })
  check('B33 新娘前臂归位', Math.abs(dog[dog.length - 1].brideFore) < 3, dog[dog.length - 1].brideFore)

  // --- 爱心 ---
  await delay(500)
  const heart = await sample('B-heart', 'heart', 1600)
  await shoot('B-heart', 'heart', [300])
  check('B34 双人靠拢(位移方向相反)', heart.some(s => s.groomBodyX > 3 && s.brideBodyX < -3), heart.filter(s => s.groomBodyX > 3).slice(0, 3).map(s => [s.groomBodyX, s.brideBodyX]))
  check('B35 台词「我们结婚啦！」', heart.some(s => s.bubble.includes('我们结婚啦')), heart.find(s => s.bubble)?.bubble || '')

  // ---------- C. 交互规范 ----------
  const a11y = await ev(`(() => {
    const hot = [...document.querySelectorAll('.cover__canvas button')];
    return { total: hot.length, labels: hot.map(b => b.getAttribute('aria-label')), small: hot.filter(b => { const r = b.getBoundingClientRect(); return r.width < 44 || r.height < 44 }).map(b => b.className) };
  })()`)
  check('C1 全部热区>=44x44 且有读屏名称', a11y.small.length === 0 && a11y.labels.every(Boolean), a11y)
  await ev(`document.querySelector('[data-actor="cat"]').focus()`)
  check('C2 键盘可聚焦角色', (await ev(`document.activeElement.dataset.actor`)) === 'cat', true)
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
  await send('Input.dispatchKeyEvent', { type: 'char', key: 'Enter', code: 'Enter', text: '\r', unmodifiedText: '\r', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
  await delay(400)
  check('C2b 键盘 Enter 可触发角色反馈', (await ev(`((document.querySelector('.cover__bubble')||{}).innerText||'')`)).includes('座位给你留好'), true)

  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await send('Page.navigate', { url: 'http://127.0.0.1:5173/' })
  await delay(2200)
  await ev(`document.querySelector('[data-actor="bride"]').click()`)
  await delay(220)
  const rm = await ev(`(() => { const b = document.querySelector('.cover__bubble'); const f = document.querySelector('[data-actor="bride"] .rig__fore'); return { bubble: b ? b.innerText : '', fore: getComputedStyle(f).transform } })()`)
  check('C3 reduced-motion 下仍可读反馈、不做动画', rm.bubble.includes('见到你真好') && (rm.fore === 'none' || rm.fore === 'matrix(1, 0, 0, 1, 0, 0)'), rm)
  await send('Emulation.setEmulatedMedia', { features: [] })

  await send('Page.navigate', { url: 'http://127.0.0.1:5173/' })
  await delay(2400)
  await ev(`document.querySelector('.cover__enter').click()`)
  await delay(950)
  check('C4 「参加婚礼」进入主框架', (await ev(`location.hash`)).startsWith('#/main'), await ev(`location.hash`))
  await shot('C-enter')

  check('D1 控制台 / 运行时 JS 错误为 0', errors.length === 0, errors)

  const pass = results.filter(r => r.pass).length
  console.log(`\n===== 验收汇总 ${pass}/${results.length} =====`)
  results.filter(r => !r.pass).forEach(r => console.log('  FAILED: ' + r.name + ' ' + JSON.stringify(r.detail)))
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ results, errors, init }, null, 2))
  ws.close()
  process.exit(pass === results.length ? 0 : 2)
})().catch((e) => { console.error('ACCEPT_FAILED', e); process.exit(1) })
