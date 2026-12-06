/** 调试：点击某个角色，在指定时刻同时读取探针与截图 */
const http = require('http')
const fs = require('fs')
const path = require('path')
const OUT = 'D:/weddingCode/wedding-backEnd/.tmp-img/accept-l3'
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
function getJson(p) {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9222' + p, (r) => {
      let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => { try { resolve(JSON.parse(d)) } catch (e) { reject(e) } })
    }).on('error', reject)
  })
}
const key = process.argv[2] || 'groom'
const ms = +(process.argv[3] || 600)
;(async () => {
  const targets = await getJson('/json/list')
  const page = targets.find((t) => t.type === 'page')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((r) => ws.addEventListener('open', r))
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
  })
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
  const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value

  await send('Page.navigate', { url: 'http://127.0.0.1:5173/' })
  await delay(2600)
  await ev('window.__coverFreeze()')
  await delay(100)
  await ev(`document.querySelector('[data-actor="${key}"]').click()`)
  await delay(ms)
  const p = JSON.parse(await ev('JSON.stringify(window.__coverProbe())'))
  console.log(key, 'at', ms, 'ms')
  for (const [n, a] of Object.entries(p)) {
    if (!a || !a.parts) continue
    for (const part of a.parts) {
      // 取前 3 个顶点看是否真的移动
      const d = Math.hypot(part.positions[0] - part.rest[0], part.positions[1] - part.rest[1])
      console.log(' ', n, part.id, 'angles=', part.angles.map((v) => +(v * 180 / Math.PI).toFixed(1)), 'v0move=', +d.toFixed(2))
    }
  }
  const r = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 390, height: 844, scale: 1 } })
  fs.writeFileSync(path.join(OUT, `dbg-${key}-${ms}.png`), Buffer.from(r.result.data, 'base64'))
  ws.close()
  process.exit(0)
})()
