/**
 * L3 蒙皮验收：数值探针 + 逐帧截图
 *
 * 两轮采样，避免互相干扰：
 *   曲线轮 —— 只读数值，不截图（截图会阻塞 rAF、放大帧间隔，导致虚假跳变）
 *   截图轮 —— 每个时刻独立触发，逐帧出图供目视检查
 *
 * node accept-l3.js
 */
const http = require('http')
const fs = require('fs')
const path = require('path')
const sharp = require('sharp')

const OUT = 'D:/weddingCode/wedding-backEnd/.tmp-img/accept-l3'
fs.mkdirSync(OUT, { recursive: true })
const results = []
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

class CDP {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pending = new Map()
    this.events = []
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data)
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        if (msg.error) reject(new Error(JSON.stringify(msg.error)))
        else resolve(msg.result)
      } else if (msg.method) this.events.push(msg)
    })
  }
  send(method, params = {}) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails))
    return r.result.value
  }
  async shot(file, clip) {
    const params = { format: 'png' }
    if (clip) params.clip = { ...clip, scale: 1 }
    const r = await this.send('Page.captureScreenshot', params)
    const buf = Buffer.from(r.data, 'base64')
    fs.writeFileSync(path.join(OUT, file), buf)
    return buf
  }
}

function check(name, pass, detail) {
  results.push({ name, pass: !!pass, detail })
  console.log((pass ? 'PASS  ' : 'FAIL  ') + name + '  ' + JSON.stringify(detail))
}

const CLIP = { x: 0, y: 0, width: 390, height: 844 }
const SCENES = [
  { key: 'bride', label: '新娘挥手', part: 'arm', actor: 'bride' },
  { key: 'groom', label: '新郎点赞', part: 'arm', actor: 'groom' },
  { key: 'cat', label: '猫咪舔爪', part: 'head', actor: 'cat' },
  { key: 'dog', label: '点狗摸头', part: 'arm', actor: 'bride' },
]

;(async () => {
  const targets = await getJson('/json/list')
  const page = targets.find((t) => t.type === 'page')
  if (!page) { console.error('no page'); process.exit(1) }
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((r) => ws.addEventListener('open', r))
  const cdp = new CDP(ws)

  await cdp.send('Runtime.enable')
  await cdp.send('Page.enable')
  await cdp.send('Log.enable')
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:5173/' })
  await delay(2600)

  const boot = await cdp.eval(`(() => {
    const c = document.querySelector('.cover__stage');
    return { hasCanvas: !!c, w: c?.width, h: c?.height, fallback: !!document.querySelector('.cover__fallback') };
  })()`)
  check('L3 画布已挂载（未降级到静态立绘）', boot.hasCanvas && !boot.fallback && boot.w > 0, boot)

  // ---- 静止态：冻结待机后，蒙皮顶点必须等于原始顶点
  await cdp.eval('window.__coverFreeze()')
  await delay(120)
  const P = JSON.parse(await cdp.eval('JSON.stringify(window.__coverProbe())'))
  check('四个角色均已装配', ['cat', 'groom', 'bride', 'dog'].every((k) => P[k]), Object.keys(P))
  let maxRest = 0, verts = 0
  for (const k of ['cat', 'groom', 'bride', 'dog']) {
    for (const part of P[k].parts) {
      verts += part.positions.length / 2
      for (let i = 0; i < part.positions.length; i++) maxRest = Math.max(maxRest, Math.abs(part.positions[i] - part.rest[i]))
    }
  }
  check('静止态蒙皮零形变（顶点偏差 < 0.01px）', maxRest < 0.01, { maxRest, verts })
  await cdp.shot('rest.png', CLIP)

  // ---- 关节锚定：只转前臂，肩部不动、肘部几乎不动、腕部明显位移
  const anchor = await cdp.eval(`(() => {
    const p = window.__coverProbe();
    const arm = p.bride.parts.find(x => x.id === 'arm');
    return { rest: arm.rest, n: arm.rest.length / 2 };
  })()`)
  const anchorRes = await cdp.eval(`(async () => {
    const mod = await import('/src/skin/stage.ts');
    const mesh = await (await fetch('/cover/skin/bride-arm.json')).json();
    const rest = ${JSON.stringify(anchor.rest)};
    const out = mod.probeSkinned(mesh, [0, Math.PI / 2, 0]);
    let maxAll = 0;
    const near = (x, y) => { let m = 1e9; for (let i = 0; i < rest.length; i += 2) { const d = Math.hypot(rest[i] - x, rest[i + 1] - y); if (d < m) m = d; } return m; };
    // 找到离肩、肘、腕最近的顶点
    const pick = (x, y) => { let bi = 0, bd = 1e9; for (let i = 0; i < rest.length; i += 2) { const d = Math.hypot(rest[i] - x, rest[i + 1] - y); if (d < bd) { bd = d; bi = i; } } return bi; };
    const sh = pick(128, 214), el = pick(150, 295), wr = pick(158, 345), tip = pick(166, 378);
    const d = (i) => Math.hypot(out[i] - rest[i], out[i + 1] - rest[i + 1]);
    return { shoulder: d(sh), elbow: d(el), wrist: d(wr), tip: d(tip), maxAll: Math.max(...Array.from({ length: rest.length / 2 }, (_, k) => d(k * 2))) };
  })()`)
  check('关节锚定：肩不动 / 肘微动 / 腕与指尖明显位移', anchorRes.shoulder < 1 && anchorRes.elbow < 6 && anchorRes.wrist > 20 && anchorRes.tip > 30, anchorRes)

  // ---- 曲线轮：只读数值
  for (const sc of SCENES) {
    await cdp.eval('window.__coverFreeze()')
    await delay(80)
    await cdp.eval(`document.querySelector('[data-actor="${sc.key}"]').click()`)
    const series = []
    const t0 = Date.now()
    for (let i = 0; i < 40; i++) {
      const s = JSON.parse(await cdp.eval('JSON.stringify(window.__coverProbe())'))
      const part = s[sc.actor].parts.find((p) => p.id === sc.part)
      series.push({
        t: Date.now() - t0,
        angles: part.angles.map((a) => +(a * 180 / Math.PI).toFixed(2)),
        offset: part.offset.map((v) => +v.toFixed(2)),
        thumb: s.thumb ? { o: +s.thumb.opacity.toFixed(3), s: +s.thumb.scale.toFixed(3) } : null,
        lift: s.liftBrideArm,
      })
      await delay(45)
    }
    // 角速度（度/秒），消除采样间隔不均的影响
    let maxVel = 0
    for (let i = 1; i < series.length; i++) {
      const dt = (series[i].t - series[i - 1].t) / 1000
      if (dt <= 0) continue
      for (let k = 0; k < series[i].angles.length; k++) {
        maxVel = Math.max(maxVel, Math.abs(series[i].angles[k] - series[i - 1].angles[k]) / dt)
      }
    }
    const peak = Math.max(...series.map((s) => Math.max(...s.angles.map(Math.abs))))
    check(`${sc.label} 动作幅度足够`, peak > 8, { peak })
    check(`${sc.label} 曲线连续（角速度 < 720°/s）`, maxVel < 720, { maxVel: +maxVel.toFixed(1) })
    // 收势必须回到零位
    const last = series[series.length - 1]
    const settled = Math.max(...last.angles.map(Math.abs)) < 1.5
    check(`${sc.label} 收势归位`, settled, { last: last.angles })
    fs.writeFileSync(path.join(OUT, `${sc.key}-series.json`), JSON.stringify(series, null, 1))
    await delay(700)
  }

  // ---- 截图轮：每个时刻独立触发
  for (const sc of SCENES) {
    for (const ms of [350, 620, 900, 1250]) {
      await cdp.eval('window.__coverFreeze()')
      await delay(60)
      await cdp.eval(`document.querySelector('[data-actor="${sc.key}"]').click()`)
      await delay(ms)
      await cdp.shot(`${sc.key}-t${String(ms).padStart(4, '0')}.png`, CLIP)
      await delay(1600)
    }
  }

  const jsErrors = cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'))
  check('无 JS 错误', jsErrors.length === 0, { count: jsErrors.length, sample: jsErrors.slice(0, 2) })

  const pass = results.filter((r) => r.pass).length
  console.log(`\n== ${pass}/${results.length} 通过 ==`)
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ results }, null, 2))
  ws.close()
  process.exit(pass === results.length ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })
