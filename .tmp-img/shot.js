/**
 * 调试：点击角色，在多个时刻各截一张放大图（用于目视核对姿势与接缝）
 * 用法：node shot.js <key> <ms,ms,...> [x y w h scale]
 */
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
const times = (process.argv[3] || '600').split(',').map(Number)
const clip = {
  x: +(process.argv[4] ?? 0), y: +(process.argv[5] ?? 0),
  width: +(process.argv[6] ?? 390), height: +(process.argv[7] ?? 844),
  scale: +(process.argv[8] ?? 1),
}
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
  for (const ms of times) {
    await ev('window.__coverFreeze()')
    await delay(120)
    await ev(`document.querySelector('[data-actor="${key}"]').click()`)
    await delay(ms)
    const p = JSON.parse(await ev('JSON.stringify(window.__coverProbe())'))
    const a = p[key]
    const line = a.parts.map((part) => `${part.id}=[${part.angles.map((v) => (v * 180 / Math.PI).toFixed(0)).join(',')}]`).join(' ')
    console.log(`${key}@${ms}ms  ${line}  lift=${p.liftGroomArm ? 'G' : ''}${p.liftBrideArm ? 'B' : ''}  thumb=${p.thumb ? `op${p.thumb.opacity.toFixed(2)} rot${(p.thumb.rotation * 180 / Math.PI).toFixed(0)}` : '-'}`)
    const r = await send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: clip.scale } })
    fs.writeFileSync(path.join(OUT, `shot-${key}-${ms}.png`), Buffer.from(r.result.data, 'base64'))
    await delay(2400)
  }
  ws.close()
  process.exit(0)
})()
