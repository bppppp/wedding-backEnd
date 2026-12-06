/**
 * 分割调试：按颜色判据分类并输出着色预览，用来确定各部件的精确区域。
 * node seg.js <name> <x0> <y0> <x1> <y1> <scale>
 */
const sharp = require('sharp')
const fs = require('fs')
const path = require('path')
const SRC = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'
const OUT = 'D:/weddingCode/wedding-backEnd/.tmp-img/seg'
fs.mkdirSync(OUT, { recursive: true })

const [name, x0s, y0s, x1s, y1s, ss = '4'] = process.argv.slice(2)
const X0 = +x0s, Y0 = +y0s, X1 = +x1s, Y1 = +y1s, S = +ss

function classify(r, g, b, a) {
  if (a < 40) return 0
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
  const sat = (mx - mn) / Math.max(1, mx)
  const warm = r - b
  // 肤色：明显偏橙、饱和度较高
  if (warm > 34 && sat > 0.2 && r > 170) return 1
  // 浅肤/阴影肤
  if (warm > 26 && sat > 0.15 && r > 150) return 2
  // 奶白裙/纱
  if (warm > 8 && sat < 0.15 && r > 180) return 3
  return 4
}

;(async () => {
  const { data, info } = await sharp(path.join(SRC, name + '.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const W = info.width, H = info.height
  const cw = X1 - X0, ch = Y1 - Y0
  const PW = cw * S, PH = ch * S
  const bg = Buffer.alloc(PW * PH * 4)
  const TINT = { 0: null, 1: [255, 60, 60], 2: [255, 180, 60], 3: [80, 140, 255], 4: [120, 220, 120] }
  const counts = [0, 0, 0, 0, 0]
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const i = ((Y0 + y) * W + (X0 + x)) * 4
    const cls = classify(data[i], data[i + 1], data[i + 2], data[i + 3])
    counts[cls]++
    const a = data[i + 3] / 255
    let r = Math.round(247 * (1 - a) + data[i] * a)
    let g = Math.round(241 * (1 - a) + data[i + 1] * a)
    let b = Math.round(231 * (1 - a) + data[i + 2] * a)
    const t = TINT[cls]
    if (t) { r = Math.round(r * 0.45 + t[0] * 0.55); g = Math.round(g * 0.45 + t[1] * 0.55); b = Math.round(b * 0.45 + t[2] * 0.55) }
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const j = ((y * S + sy) * PW + (x * S + sx)) * 4
      bg[j] = r; bg[j + 1] = g; bg[j + 2] = b; bg[j + 3] = 255
    }
  }
  const svg = []
  for (let x = 0; x <= cw; x += 10) {
    const gx = X0 + x
    svg.push(`<line x1="${x * S}" y1="0" x2="${x * S}" y2="${PH}" stroke="#000" stroke-width="${gx % 50 === 0 ? 1.2 : 0.5}" opacity="${gx % 50 === 0 ? 0.6 : 0.25}"/>`)
    if (gx % 10 === 0) svg.push(`<text x="${x * S + 2}" y="12" font-size="11" font-weight="bold" fill="#000">${gx}</text>`)
  }
  for (let y = 0; y <= ch; y += 10) {
    const gy = Y0 + y
    svg.push(`<line x1="0" y1="${y * S}" x2="${PW}" y2="${y * S}" stroke="#000" stroke-width="${gy % 50 === 0 ? 1.2 : 0.5}" opacity="${gy % 50 === 0 ? 0.6 : 0.25}"/>`)
    if (gy % 10 === 0) svg.push(`<text x="2" y="${y * S + 12}" font-size="11" font-weight="bold" fill="#000">${gy}</text>`)
  }
  await sharp(bg, { raw: { width: PW, height: PH, channels: 4 } })
    .composite([{ input: Buffer.from(`<svg width="${PW}" height="${PH}">${svg.join('')}</svg>`) }])
    .png().toFile(path.join(OUT, `${name}.png`))
  console.log(name, 'counts', counts.join(','), '->', path.join(OUT, `${name}.png`))
})()
