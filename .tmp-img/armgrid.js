const sharp = require('sharp')
const fs = require('fs')
const path = require('path')
const SRC = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'
const O = 'D:/weddingCode/wedding-backEnd/.tmp-img/grid2'
;(async () => {
  const name = 'bride'
  const [x0, y0, cw, ch] = [120, 210, 92, 200]
  const S = 8
  const W = cw * S, H = ch * S
  const { data } = await sharp(path.join(SRC, name + '.png')).ensureAlpha()
    .extract({ left: x0, top: y0, width: cw, height: ch })
    .resize(W, H, { kernel: 'nearest' }).raw().toBuffer({ resolveWithObject: true })
  const bg = Buffer.alloc(W * H * 4)
  for (let i = 0; i < W * H; i++) { bg[i*4]=247; bg[i*4+1]=241; bg[i*4+2]=231; bg[i*4+3]=255 }
  for (let i = 0; i < W * H; i++) {
    const a = data[i*4+3] / 255
    for (let c = 0; c < 3; c++) bg[i*4+c] = Math.round(bg[i*4+c]*(1-a) + data[i*4+c]*a)
  }
  const svg = []
  for (let x = 0; x <= W; x += 5 * S) {
    const ox = x0 + x / S
    const major = ox % 10 === 0
    svg.push(`<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="#c0392b" stroke-width="${major?1.6:0.6}" opacity="${major?0.85:0.45}"/>`)
    if (major) svg.push(`<text x="${x+3}" y="18" font-size="17" font-weight="bold" fill="#c0392b">${ox}</text>`)
  }
  for (let y = 0; y <= H; y += 5 * S) {
    const oy = y0 + y / S
    const major = oy % 10 === 0
    svg.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#c0392b" stroke-width="${major?1.6:0.6}" opacity="${major?0.85:0.45}"/>`)
    if (major) svg.push(`<text x="3" y="${y+18}" font-size="17" font-weight="bold" fill="#c0392b">${oy}</text>`)
  }
  await sharp(bg, { raw: { width: W, height: H, channels: 4 } })
    .composite([{ input: Buffer.from(`<svg width="${W}" height="${H}">${svg.join('')}</svg>`) }])
    .png().toFile(path.join(O, 'bride-arm.png'))
  console.log('crop', x0, y0, cw, ch, '->', W, H)
})()
