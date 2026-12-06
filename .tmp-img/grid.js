const sharp = require('sharp')
const fs = require('fs')
const path = require('path')
const dir = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'
const out = 'D:/weddingCode/wedding-backEnd/.tmp-img/grid'
fs.mkdirSync(out, { recursive: true })
const names = ['groom', 'bride', 'cat', 'dog']
;(async () => {
  for (const n of names) {
    const p = path.join(dir, n + '.png')
    const m = await sharp(p).metadata()
    const w = m.width, h = m.height
    const scale = w > 300 ? 1 : 2
    const W = w * scale, H = h * scale
    const { data } = await sharp(p).ensureAlpha().resize(W, H).raw().toBuffer({ resolveWithObject: true })
    // composite onto cream
    const bg = Buffer.alloc(W * H * 4)
    for (let i = 0; i < W * H; i++) { bg[i*4]=247; bg[i*4+1]=241; bg[i*4+2]=231; bg[i*4+3]=255 }
    for (let i = 0; i < W * H; i++) {
      const a = data[i*4+3] / 255
      for (let c = 0; c < 3; c++) bg[i*4+c] = Math.round(bg[i*4+c]*(1-a) + data[i*4+c]*a)
    }
    const svg = []
    for (let x = 0; x <= W; x += 40) svg.push(`<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="#c0392b" stroke-width="0.6" opacity="0.55"/><text x="${x+2}" y="12" font-size="10" fill="#c0392b">${Math.round(x/scale)}</text>`)
    for (let y = 0; y <= H; y += 40) svg.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#c0392b" stroke-width="0.6" opacity="0.55"/><text x="2" y="${y+12}" font-size="10" fill="#c0392b">${Math.round(y/scale)}</text>`)
    await sharp(bg, { raw: { width: W, height: H, channels: 4 } })
      .composite([{ input: Buffer.from(`<svg width="${W}" height="${H}">${svg.join('')}</svg>`) }])
      .png().toFile(path.join(out, n + '.png'))
    console.log(n, 'orig', w, h, 'preview', W, H)
  }
})()
