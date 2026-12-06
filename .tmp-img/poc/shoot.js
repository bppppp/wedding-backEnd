/**
 * PoC 对比截图：L2 剪纸 vs L3 网格蒙皮
 * 在多个关节角度下截图，用于人工核对皮肤是否连续变形。
 */
const fs = require('fs')
const path = require('path')
const OUT = 'D:/weddingCode/wedding-backEnd/.tmp-img/poc/shots'
fs.mkdirSync(OUT, { recursive: true })

const PORT = 9222
const URL = 'file:///D:/weddingCode/wedding-backEnd/.tmp-img/poc/compare.html'

async function cdp() {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
  const page = list.find(t => t.type === 'page')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  let id = 0
  const pending = new Map()
  const events = []
  await new Promise(r => ws.addEventListener('open', r))
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data)
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
    else events.push(m)
  })
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
  return { send, events, ws }
}

const delay = (ms) => new Promise(r => setTimeout(r, ms))

;(async () => {
  const { send, events, ws } = await cdp()
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Log.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 640, height: 420, deviceScaleFactor: 2, mobile: false })
  await send('Page.navigate', { url: URL })
  await delay(1400)

  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400))
    return r.result?.result?.value
  }
  const shot = async (name) => {
    const r = await send('Page.captureScreenshot', { format: 'png' })
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64'))
  }

  const ready = await ev('window.__ready === true')
  const glOk = await ev(`(() => { const c = document.getElementById('gl'); const g = c.getContext('webgl'); return !!g && !g.isContextLost() })()`)
  console.log('ready', ready, 'gl', glOk)

  // 数值自检：肘/腕/指尖在弯曲后的位移
  const rest = await ev('window.__probe(0,0,0)')
  const bent = await ev('window.__probe(0,-90,0)')
  console.log('PROBE rest', JSON.stringify(rest))
  console.log('PROBE bent(-90)', JSON.stringify(bent))
  const moved = Math.hypot(bent.wrist[0]-rest.wrist[0], bent.wrist[1]-rest.wrist[1])
  const tipMoved = Math.hypot(bent.tip[0]-rest.tip[0], bent.tip[1]-rest.tip[1])
  const elbowMoved = Math.hypot(bent.elbow[0]-rest.elbow[0], bent.elbow[1]-rest.elbow[1])
  console.log('MOVED wrist', moved.toFixed(1), 'tip', tipMoved.toFixed(1), 'elbow', elbowMoved.toFixed(1))

  // 静止态
  await ev('window.__set(0,0,0)')
  await delay(200)
  await shot('00-rest')

  // 肘部弯曲 60°：L2 会断缝，L3 皮肤连续
  await ev('window.__set(0,-60,0)')
  await delay(200)
  await shot('01-elbow60')

  // 抬手挥手姿态：上臂抬起 + 肘弯
  await ev('window.__set(-12,-70,-10)')
  await delay(200)
  await shot('02-wave')

  // 极限：肘弯 140°
  await ev('window.__set(-12,-100,0)')
  await delay(200)
  await shot('03-elbow140')

  // 回到静止，验证可逆
  await ev('window.__set(0,0,0)')
  await delay(200)
  await shot('04-back')

  const drawn = await ev('window.__drawn')
  const errs = events.filter(m => (m.method === 'Runtime.exceptionThrown') || (m.method === 'Log.entryAdded' && m.params.entry.level === 'error'))
    .map(m => m.method === 'Log.entryAdded' ? 'log: ' + m.params.entry.text : 'exc: ' + JSON.stringify(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails).slice(0, 200))
  console.log('frames drawn', drawn, 'errors', errs.length, errs.slice(0, 3))
  ws.close()
})().catch(e => { console.error('FAIL', e.message); process.exit(1) })
