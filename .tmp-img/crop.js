/** 从验收截图里裁出某个角色的区域并放大：node crop.js <key> <x> <y> <w> <h> <scale> [ms...] */
const sharp = require('sharp')
const path = require('path')
const OUT = 'D:/weddingCode/wedding-backEnd/.tmp-img/accept-l3'
const [key, x, y, w, h, s, ...times] = process.argv.slice(2)
const X = +x, Y = +y, W = +w, H = +h, S = +s
;(async () => {
  const list = times.length ? times : ['0350', '0620', '0900', '1250']
  const tiles = []
  for (const t of list) {
    const f = path.join(OUT, `${key}-t${String(t).padStart(4, '0')}.png`)
    tiles.push(await sharp(f).extract({ left: X, top: Y, width: W, height: H }).resize(W * S, H * S, { kernel: 'lanczos3' }).png().toBuffer())
  }
  await sharp({ create: { width: W * S * tiles.length + (tiles.length - 1) * 8, height: H * S, channels: 4, background: { r: 255, g: 0, b: 255, alpha: 1 } } })
    .composite(tiles.map((b, i) => ({ input: b, left: i * (W * S + 8), top: 0 })))
    .png().toFile(path.join(OUT, `crop-${key}.png`))
  console.log('ok', tiles.length)
})()
