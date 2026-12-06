const http = require('http')
const fs = require('fs')
const path = require('path')

const OUT = 'D:/weddingCode/wedding-backEnd/.tmp-img/accept'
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

;(async () => {
  let tabs
  for (let i = 0; i < 30; i++) {
    try { tabs = await getJson('/json'); break } catch (e) { await delay(300) }
  }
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

  // ---------- A. 静态 1:1 基线 ----------
  const init = await ev(`(() => {
    const c = document.querySelector('.cover__canvas');
    const r = c.getBoundingClientRect();
    const imgs = [...document.querySelectorAll('.cover__canvas img')];
    return {
      canvas: Math.round(r.width) + 'x' + Math.round(r.height),
      bgOk: (() => { const b = document.querySelector('.cover__bg'); return b.complete && b.naturalWidth > 0 })(),
      imgTotal: imgs.length,
      imgBroken: imgs.filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src')),
      actors: [...document.querySelectorAll('[data-actor]')].map(a => a.dataset.actor),
      tags: [...document.querySelectorAll('.actor__tag')].map(e => e.innerText.replace(/\\s+/g, '')),
      boot: !!document.getElementById('boot'),
      heartBtn: !!document.querySelector('.cover__heart'),
      enterBtn: !!document.querySelector('.cover__enter'),
      foreCount: document.querySelectorAll('.rig__fore').length,
      patchCount: document.querySelectorAll('.rig__patch').length,
      headCount: document.querySelectorAll('.rig__head').length,
      tailCount: document.querySelectorAll('.rig__tail').length,
    };
  })()`)
  console.log('INITIAL', JSON.stringify(init))
  await shot('A0-static')
  check('A1 画布尺寸 390x844', init.canvas === '390x844', init.canvas)
  check('A2 底图加载', init.bgOk, init.bgOk)
  check('A3 全部图片资源加载成功(无404/空白)', init.imgBroken.length === 0, init.imgBroken)
  check('A4 四个角色热区', init.actors.length === 4 && ['cat','groom','bride','dog'].every(k => init.actors.includes(k)), init.actors)
  check('A5 名牌文字 姜健/易静/JOJO/COCO', ['姜健','易静','JOJO','COCO'].every(n => init.tags.some(t => t.includes(n))), init.tags)
  check('A6 启动遮罩已移除', init.boot === false, init.boot)
  check('A7 骨骼部件齐全(前臂2/补丁2/头2/尾2)', init.foreCount === 2 && init.patchCount === 2 && init.headCount === 2 && init.tailCount === 2, { fore: init.foreCount, patch: init.patchCount, head: init.headCount, tail: init.tailCount })

  // ---------- B. 动效：多帧采样 + 角度硬证据 ----------
  const probeSrc = `function() {
    const rot = (el) => { if (!el) return 0; const m = new DOMMatrix(getComputedStyle(el).transform); return Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI * 10) / 10 };
    const tx = (el) => { if (!el) return 0; const m = new DOMMatrix(getComputedStyle(el).transform); return Math.round(m.e * 10) / 10 };
    const a = (k) => document.querySelector('[data-actor="' + k + '"]');
    const g = (k, s) => a(k).querySelector(s);
    const op = (el) => el ? Math.round(parseFloat(getComputedStyle(el).opacity) * 100) / 100 : 0;
    return {
      groomFore: rot(g('groom', '.rig__fore')),
      groomBody: rot(g('groom', '.rig__body')),
      groomPatch: op(g('groom', '.rig__patch')),
      groomHand: op(g('groom', '.rig__hand')),
      brideFore: rot(g('bride', '.rig__fore')),
      brideBody: rot(g('bride', '.rig__body')),
      bridePatch: op(g('bride', '.rig__patch')),
      catFlip: getComputedStyle(g('cat', '.rig__flip')).transform,
      catTail: rot(g('cat', '.rig__tail')),
      catBodyX: tx(g('cat', '.rig__body')),
      dogHead: rot(g('dog', '.rig__head')),
      dogTail: rot(g('dog', '.rig__tail')),
      groomBodyX: tx(g('groom', '.rig__body')),
      brideBodyX: tx(g('bride', '.rig__body')),
      bubble: (document.querySelector('.cover__bubble') || {}).innerText || '',
      dogGlow: !!document.querySelector('.cover__dog-glow'),
    };
  }`
  await ev(`window.__probe = ${probeSrc}`)

  // 页面内 rAF 逐帧采样：不受 CDP 往返 / 截图耗时影响，能捕获全部中间帧
  async function sample(label, key, frames, shotTimes) {
    const sel = key === 'heart' ? '.cover__heart' : `[data-actor="${key}"]`
    await ev(`window.__samples = []; window.__stop = false; window.__t0 = performance.now();`)
    await ev(`document.querySelector('${sel}').click()`)
    await ev(`(function tick(){ if (window.__stop) return; window.__samples.push(Object.assign({ t: Math.round(performance.now() - window.__t0) }, window.__probe())); requestAnimationFrame(tick); })()`)
    let last = 0
    for (const t of shotTimes) {
      await delay(Math.max(0, t - last)); last = t
      await shot(label + '-t' + t)
    }
    await delay(Math.max(0, 1900 - last))
    await ev(`window.__stop = true`)
    const raw = await ev(`window.__samples`)
    const pick = (t) => raw.reduce((best, x) => Math.abs(x.t - t) < Math.abs(best.t - t) ? x : best, raw[0])
    const series = frames.map((t) => Object.assign({}, pick(t), { t }))
    series.raw = raw
    console.log('SERIES ' + label + ' (' + raw.length + ' frames)', JSON.stringify(series.map(s => ({ t: s.t, gf: s.groomFore, bf: s.brideFore, gb: s.groomBody, bb: s.brideBody, gp: s.groomPatch, bp: s.bridePatch, gh: s.groomHand, dh: s.dogHead, dt: s.dogTail, ct: s.catTail, cx: s.catBodyX, flip: s.catFlip.slice(0, 22), gx: s.groomBodyX, bx: s.brideBodyX, bub: s.bubble, glow: s.dogGlow }))))
    return series
  }

  const brideS = await sample('B-bride', 'bride', [80, 260, 450, 620, 800, 1000, 1400, 1800], [80, 450, 800, 1400])
  const brideMax = Math.min(...brideS.map(s => s.brideFore))
  const brideBodyAbs = Math.max(...brideS.map(s => Math.abs(s.brideBody)))
  check('B1 新娘前臂绕肘真实旋转(角度<= -45°)', brideMax <= -45, { minFore: brideMax })
  check('B2 挥手为关节动作而非整片刚体(|前臂|>=20x|躯干|)', Math.abs(brideMax) >= 20 * Math.max(brideBodyAbs, 0.1), { fore: brideMax, body: brideBodyAbs })
  check('B3 挥手为往复摆动(>=3个不同角度)', new Set(brideS.slice(0, 6).map(s => s.brideFore)).size >= 3, brideS.slice(0, 6).map(s => s.brideFore))
  check('B4 轮廓补丁动画时淡入、结束淡出', brideS.some(s => s.bridePatch > 0.8) && brideS[brideS.length - 1].bridePatch < 0.1, brideS.map(s => s.bridePatch))
  check('B5 台词「见到你真好！」', brideS.some(s => s.bubble.includes('见到你真好')), brideS.map(s => s.bubble))
  check('B6 动画结束前臂归位', Math.abs(brideS[brideS.length - 1].brideFore) < 3, brideS[brideS.length - 1].brideFore)

  await delay(600)
  const groomS = await sample('B-groom', 'groom', [80, 260, 450, 620, 800, 1000, 1400, 1800], [80, 450, 800, 1400])
  const groomMax = Math.max(...groomS.map(s => s.groomFore))
  check('B7 新郎前臂抬到胸前(>= +80°)', groomMax >= 80, { maxFore: groomMax })
  const handOk = await ev(`(() => { const h = document.querySelector('[data-actor="groom"] .rig__hand'); return !!(h && h.complete && h.naturalWidth > 0) })()`)
  check('B8 点赞手部件出现且图片真实渲染', groomS.some(s => s.groomHand > 0.8) && handOk, { opacity: groomS.map(s => s.groomHand), loaded: handOk })
  check('B9 轮廓补丁生效并正确淡出', groomS.some(s => s.groomPatch > 0.8) && groomS[groomS.length - 1].groomPatch < 0.1, groomS.map(s => s.groomPatch))
  check('B10 台词「等你来呀！」', groomS.some(s => s.bubble.includes('等你来呀')), groomS.map(s => s.bubble))
  check('B11 点头动作(躯干角度有变化)', groomS.some(s => Math.abs(s.groomBody) > 1), groomS.map(s => s.groomBody))

  await delay(600)
  const catS = await sample('B-cat', 'cat', [80, 280, 500, 750, 1000, 1400], [80, 500, 1000])
  check('B12 猫整圈旋转(flip 为 3D 矩阵且中途变化)', catS.some(s => s.catFlip.startsWith('matrix3d')) && new Set(catS.map(s => s.catFlip)).size >= 2, catS.map(s => s.catFlip))
  check('B13 尾巴独立二次运动', new Set(catS.map(s => s.catTail)).size >= 2, catS.map(s => s.catTail))
  check('B14 蹭一步(躯干水平位移>=3px)', catS.some(s => Math.abs(s.catBodyX) >= 3), catS.map(s => s.catBodyX))
  check('B15 台词「座位给你留好啦。」', catS.some(s => s.bubble.includes('座位给你留好')), catS.map(s => s.bubble))

  await delay(600)
  const dogS = await sample('B-dog', 'dog', [80, 300, 520, 750, 1000, 1400, 1800], [80, 520, 1000, 1400])
  check('B16 新娘伸前臂摸狗头(< -35°)', Math.min(...dogS.map(s => s.brideFore)) <= -35, dogS.map(s => s.brideFore))
  const dogAll = dogS.raw || dogS
  const dogHeadPeak = Math.max(...dogAll.map(s => Math.abs(s.dogHead)))
  check('B17 狗头下压并回弹(全帧峰值>=4°且归位)', dogHeadPeak >= 4 && Math.abs(dogS[dogS.length - 1].dogHead) < 2, { peak: dogHeadPeak, sampled: dogS.map(s => s.dogHead), frames: dogAll.length })
  check('B18 狗尾轻抖', new Set(dogS.map(s => s.dogTail)).size >= 2, dogS.map(s => s.dogTail))
  check('B19 设计稿「婚礼见！」气泡高亮而非重复气泡', dogS.some(s => s.dogGlow) && !dogS.some(s => s.bubble.includes('婚礼见')), { glow: dogS.map(s => s.dogGlow), bubble: dogS.map(s => s.bubble) })
  check('B20 新娘前臂归位', Math.abs(dogS[dogS.length - 1].brideFore) < 3, dogS[dogS.length - 1].brideFore)

  await delay(600)
  const heartS = await sample('B-heart', 'heart', [80, 300, 600, 1100], [300])
  check('B21 双人靠拢(位移方向相反)', heartS.some(s => s.groomBodyX > 3 && s.brideBodyX < -3), heartS.map(s => [s.groomBodyX, s.brideBodyX]))
  check('B22 台词「我们结婚啦！」', heartS.some(s => s.bubble.includes('我们结婚啦')), heartS.map(s => s.bubble))

  // ---------- C. 交互规范 ----------
  const a11y = await ev(`(() => {
    const hot = [...document.querySelectorAll('.cover__canvas button')];
    const small = hot.filter(b => { const r = b.getBoundingClientRect(); return r.width < 44 || r.height < 44 });
    return { total: hot.length, labels: hot.map(b => b.getAttribute('aria-label')), small: small.map(b => b.className + ' ' + Math.round(b.getBoundingClientRect().width) + 'x' + Math.round(b.getBoundingClientRect().height)) };
  })()`)
  check('C1 全部热区 >=44x44 且有读屏名称', a11y.small.length === 0 && a11y.labels.every(Boolean), a11y)
  await ev(`document.querySelector('[data-actor="cat"]').focus()`)
  const focused = await ev(`document.activeElement.dataset.actor`)
  check('C2 键盘可聚焦角色', focused === 'cat', focused)
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
  await send('Input.dispatchKeyEvent', { type: 'char', key: 'Enter', code: 'Enter', text: '\r', unmodifiedText: '\r', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
  await delay(400)
  const kb = await ev(`((document.querySelector('.cover__bubble')||{}).innerText||'')`)
  check('C2b 键盘 Enter 可触发角色反馈', kb.includes('座位给你留好'), kb)

  // reduced-motion 降级
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await send('Page.navigate', { url: 'http://127.0.0.1:5173/' })
  await delay(2200)
  await ev(`document.querySelector('[data-actor="bride"]').click()`)
  await delay(220)
  const rm = await ev(`(() => {
    const b = document.querySelector('.cover__bubble');
    const f = document.querySelector('[data-actor="bride"] .rig__fore');
    return { bubble: b ? b.innerText : '', fore: getComputedStyle(f).transform };
  })()`)
  check('C3 reduced-motion 下仍可读反馈、不做动画', rm.bubble.includes('见到你真好') && (rm.fore === 'none' || rm.fore === 'matrix(1, 0, 0, 1, 0, 0)'), rm)
  await send('Emulation.setEmulatedMedia', { features: [] })

  await send('Page.navigate', { url: 'http://127.0.0.1:5173/' })
  await delay(2400)
  await ev(`document.querySelector('.cover__enter').click()`)
  await delay(950)
  const after = await ev(`({ hash: location.hash })`)
  check('C4 「参加婚礼」进入主框架', after.hash.startsWith('#/main'), after)
  await shot('C-enter')

  check('D1 控制台 / 运行时 JS 错误为 0', errors.length === 0, errors)

  const pass = results.filter(r => r.pass).length
  console.log(`\n===== 验收汇总 ${pass}/${results.length} =====`)
  results.filter(r => !r.pass).forEach(r => console.log('  FAILED: ' + r.name + ' ' + JSON.stringify(r.detail)))
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ results, errors, init }, null, 2))
  ws.close()
  process.exit(pass === results.length ? 0 : 2)
})().catch((e) => { console.error('ACCEPT_FAILED', e); process.exit(1) })
