const sharp = require('sharp')
const path = require('path')
const SRC = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/skin'
const name = process.argv[2] || 'groom'
const S = 4
;(async () => {
  const files = [path.join(SRC, `${name}-under.png`), path.join(SRC, `${name}-body.png`), `D:/weddingCode/wedding-backEnd/wedding/public/cover/cast/${name}.png`]
  const m = await sharp(files[0]).metadata()
  const W = m.width * S, H = m.height * S
  const bufs = []
  for (const f of files) bufs.push(await sharp(f).ensureAlpha().resize(W, H, { kernel: 'nearest' }).png().toBuffer())
  const total = W * bufs.length + (bufs.length - 1) * 12
  await sharp({ create: { width: total, height: H, channels: 4, background: { r: 255, g: 0, b: 255, alpha: 1 } } })
    .composite(bufs.map((b, i) => ({ input: b, left: i * (W + 12), top: 0 })))
    .png().toFile(`./accept-l3/underview-${name}.png`)
  console.log('ok', total, H)
})()
