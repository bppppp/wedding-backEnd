const sharp = require('sharp')
const fs = require('fs')
const path = require('path')
const SRC = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'
const O = 'D:/weddingCode/wedding-backEnd/.tmp-img/grid2'
fs.mkdirSync(O, { recursive: true })
;(async () => {
  const name = process.argv[2] || 'bride'
  const p = path.join(SRC, name + '.png')
  const m = await sharp(p).metadata()
  const w = m.width, h = m.height
  const S = 3
  const W = w * S, H = h * S
  const { data } = await sharp(p).ensureAlpha().resize(W, H, { kernel: 'nearest' }).raw().toBuffer({ resolveWithObject: true })
  const bg = Buffer.alloc(W * H * 4)
  for (let i = 0; i < W * H; i++) { bg[i*4]=247; bg[i*4+1]=241; bg[i*4+2]=231; bg[i*4+3]=255 }
  for (let i = 0; i < W * H; i++) {
    const a = data[i*4+3] / 255
    for (let c = 0; c < 3; c++) bg[i*4+c] = Math.round(bg[i*4+c]*(1-a) + data[i*4+c]*a)
  }
  const svg = []
  for (let x = 0; x <= W; x += 10 * S) {
    const major = (x / S) % 50 === 0
    svg.push(`<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="#c0392b" stroke-width="${major?1.4:0.5}" opacity="${major?0.8:0.4}"/>`)
    if ((x / S) % 20 === 0) svg.push(`<text x="${x+2}" y="14" font-size="13" font-weight="bold" fill="#c0392b">${x/S}</text>`)
  }
  for (let y = 0; y <= H; y += 10 * S) {
    const major = (y / S) % 50 === 0
    svg.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#c0392b" stroke-width="${major?1.4:0.5}" opacity="${major?0.8:0.4}"/>`)
    if ((y / S) % 20 === 0) svg.push(`<text x="2" y="${y+14}" font-size="13" font-weight="bold" fill="#c0392b">${y/S}</text>`)
  }
  await sharp(bg, { raw: { width: W, height: H, channels: 4 } })
    .composite([{ input: Buffer.from(`<svg width="${W}" height="${H}">${svg.join('')}</svg>`) }])
    .png().toFile(path.join(O, name + '.png'))
  console.log(name, w, h, '->', W, H)
})()
