/**
 * 掩码叠加校对：把部件掩码轮廓、网格顶点、骨骼链画在原图放大图上。
 * 与 build-skin.js 共用 masklib，保证看到的与产出的一致。
 * node overlay.js <name> <part> <x0> <y0> <x1> <y1> <scale>
 */
const sharp = require('sharp')
const fs = require('fs')
const path = require('path')
const { buildMask } = require('./masklib')

const SRC = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'
const OUT = 'D:/weddingCode/wedding-backEnd/.tmp-img/overlay'
fs.mkdirSync(OUT, { recursive: true })

const [name, part, x0s, y0s, x1s, y1s, ss = '6'] = process.argv.slice(2)
const X0 = +x0s, Y0 = +y0s, X1 = +x1s, Y1 = +y1s, S = +ss

const DEF = JSON.parse(fs.readFileSync(path.join(__dirname, 'parts.json'), 'utf8'))
const def = DEF[name].parts.find(p => p.id === part)

;(async () => {
  const { data, info } = await sharp(path.join(SRC, name + '.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const W = info.width, H = info.height
  const { mask } = buildMask(def, data, W, H)

  const cw = X1 - X0, ch = Y1 - Y0, PW = cw * S, PH = ch * S
  const bg = Buffer.alloc(PW * PH * 4)
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const gx = X0 + x, gy = Y0 + y
    const i = (gy * W + gx) * 4
    const a = data[i + 3] / 255
    let r = Math.round(247 * (1 - a) + data[i] * a)
    let g = Math.round(241 * (1 - a) + data[i + 1] * a)
    let b = Math.round(231 * (1 - a) + data[i + 2] * a)
    const m = mask[gy * W + gx] > 0
    if (m) { r = Math.round(r * 0.6 + 255 * 0.4); g = Math.round(g * 0.6 + 60 * 0.4); b = Math.round(b * 0.6 + 60 * 0.4) }
    if (m) {
      const l = gx > 0 ? mask[gy * W + gx - 1] > 0 : false
      const rr = gx < W - 1 ? mask[gy * W + gx + 1] > 0 : false
      const u = gy > 0 ? mask[(gy - 1) * W + gx] > 0 : false
      const d = gy < H - 1 ? mask[(gy + 1) * W + gx] > 0 : false
      if (!l || !rr || !u || !d) { r = 0; g = 80; b = 255 }
    }
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const j = ((y * S + sy) * PW + (x * S + sx)) * 4
      bg[j] = r; bg[j + 1] = g; bg[j + 2] = b; bg[j + 3] = 255
    }
  }
  const svg = []
  for (let x = 0; x <= cw; x += 5) {
    const gx = X0 + x
    svg.push(`<line x1="${x * S}" y1="0" x2="${x * S}" y2="${PH}" stroke="#000" stroke-width="${gx % 10 === 0 ? 0.9 : 0.4}" opacity="${gx % 10 === 0 ? 0.5 : 0.22}"/>`)
    if (gx % 10 === 0) svg.push(`<text x="${x * S + 2}" y="11" font-size="11" font-weight="bold" fill="#000">${gx}</text>`)
  }
  for (let y = 0; y <= ch; y += 5) {
    const gy = Y0 + y
    svg.push(`<line x1="0" y1="${y * S}" x2="${PW}" y2="${y * S}" stroke="#000" stroke-width="${gy % 10 === 0 ? 0.9 : 0.4}" opacity="${gy % 10 === 0 ? 0.5 : 0.22}"/>`)
    if (gy % 10 === 0) svg.push(`<text x="2" y="${y * S + 11}" font-size="11" font-weight="bold" fill="#000">${gy}</text>`)
  }
  const chain = def.chain
  for (let i = 0; i < chain.length - 1; i++) {
    const a = chain[i], b = chain[i + 1]
    svg.push(`<line x1="${(a[0] - X0) * S}" y1="${(a[1] - Y0) * S}" x2="${(b[0] - X0) * S}" y2="${(b[1] - Y0) * S}" stroke="#000" stroke-width="5"/>`)
    svg.push(`<line x1="${(a[0] - X0) * S}" y1="${(a[1] - Y0) * S}" x2="${(b[0] - X0) * S}" y2="${(b[1] - Y0) * S}" stroke="#00e676" stroke-width="2.6"/>`)
  }
  for (const p of chain) svg.push(`<circle cx="${(p[0] - X0) * S}" cy="${(p[1] - Y0) * S}" r="5" fill="#fff" stroke="#000" stroke-width="1.5"/>`)
  await sharp(bg, { raw: { width: PW, height: PH, channels: 4 } })
    .composite([{ input: Buffer.from(`<svg width="${PW}" height="${PH}">${svg.join('')}</svg>`) }])
    .png().toFile(path.join(OUT, `${name}-${part}.png`))
  let n = 0
  for (let i = 0; i < W * H; i++) if (mask[i] > 0) n++
  console.log(`-> ${name}-${part}.png  maskPx=${n}`)
})()
