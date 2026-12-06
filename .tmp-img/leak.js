/** 找出「在部件多边形附近、属于角色轮廓、却没被任何部件掩码覆盖」的不透明像素 */
const sharp = require('sharp')
const fs = require('fs')
const path = require('path')
const { buildMask } = require('./masklib')
const CAST = JSON.parse(fs.readFileSync(path.join(__dirname, 'parts.json'), 'utf8'))
const SRC = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'
const name = process.argv[2] || 'groom'
const [x0, y0, x1, y1] = (process.argv[3] || '130,310,184,385').split(',').map(Number)
;(async () => {
  const cast = CAST[name]
  const { w, h } = cast
  const { data } = await sharp(path.join(SRC, name + '.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const masks = cast.parts.map((def) => buildMask(def, data, w, h).mask)
  const isSkin = (i) => { const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2]; return r > 140 && r - b > 25 && r >= g }
  let n = 0, bx0 = 1e9, by0 = 1e9, bx1 = -1, by1 = -1
  const rows = {}
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * w + x
    if (data[i * 4 + 3] < 40) continue
    if (masks.some((m) => m[i] > 0)) continue
    if (!isSkin(i)) continue
    n++
    bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y)
    ;(rows[y] ||= []).push(x)
  }
  console.log(`${name}: 漏掉的肤色像素 ${n} 个，bbox=[${bx0},${by0}]-[${bx1},${by1}]`)
  for (const y of Object.keys(rows).map(Number).sort((a, b) => a - b)) {
    const xs = rows[y]
    console.log(`  y=${y}: x ${xs[0]}..${xs[xs.length - 1]} (${xs.length}px)`)
  }
  // 顺带打印掩码自身的范围
  for (const [k, def] of cast.parts.entries()) {
    const m = masks[k]
    let a = 1e9, b = 1e9, c = -1, d = -1, cnt = 0
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x] > 0) { cnt++; a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y) }
    console.log(`  mask ${def.id}: ${cnt}px bbox=[${a},${b}]-[${c},${d}]`)
  }
})()
