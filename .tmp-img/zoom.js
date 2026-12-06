const sharp = require('sharp')
const path = require('path')
const SK = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/skin'
const CAST = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'
const name = process.argv[2] || 'groom'
const [x0, y0, w, h] = (process.argv[3] || '130,170,60,220').split(',').map(Number)
const S = +(process.argv[4] || 8)
;(async () => {
  const files = [path.join(SK, `${name}-under.png`), path.join(SK, `${name}-body.png`),
    path.join(SK, `${name}-arm.png`), path.join(SK, `${name}-hand.png`), path.join(CAST, `${name}.png`)]
  const tiles = []
  for (const f of files) {
    try {
      tiles.push(await sharp(f).ensureAlpha().extract({ left: x0, top: y0, width: w, height: h })
        .resize(w * S, h * S, { kernel: 'nearest' }).png().toBuffer())
    } catch (e) { console.log('skip', f, e.message) }
  }
  const W = w * S, H = h * S
  await sharp({ create: { width: W * tiles.length + (tiles.length - 1) * 10, height: H, channels: 4, background: { r: 255, g: 0, b: 255, alpha: 1 } } })
    .composite(tiles.map((b, i) => ({ input: b, left: i * (W + 10), top: 0 })))
    .png().toFile(`./accept-l3/zoom-${name}.png`)
  console.log('ok', tiles.length)
})()
