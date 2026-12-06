const sharp = require('sharp')
const path = require('path')
const fs = require('fs')

const base = 'D:/weddingCode/第三版-完整稿'
const out = 'D:/weddingCode/wedding-backEnd/.tmp-img/crops'
fs.mkdirSync(out, { recursive: true })

const design = path.join(base, '01-迎宾剧场.png')
const photos = [
  'e415e08b74c640ba21bf90ad99bd7abe.jpg',
  'a83b04607facd260808a59cb29dbb5b0.jpg',
  '155323702f260ae79d1c9b4ae2dd142a.jpg',
  'fc04805322e50591ac1e330333dcb217.jpg',
]

// 以 390x844 基准稿估算的区域（x1,y1,x2,y2）
const boxes = {
  stage: [8, 225, 382, 645],
  groom: [108, 360, 192, 625],
  bride: [178, 350, 275, 625],
  cat: [38, 475, 122, 618],
  dog: [265, 470, 362, 620],
  top: [0, 0, 390, 230],
  bottom: [0, 640, 390, 844],
}

;(async () => {
  const meta = await sharp(design).metadata()
  const s = meta.width / 390
  console.log('design', meta.width, meta.height, 'scale', s.toFixed(4), 'logicalH', (meta.height / s).toFixed(1), 'alpha', meta.hasAlpha)
  for (const f of photos) {
    const m = await sharp(path.join(base, f)).metadata()
    console.log('photo', f.slice(0, 8), m.width, m.height)
  }
  await sharp(design).resize({ width: 390 }).png().toFile(path.join(out, 'full-small.png'))
  for (const [name, [x1, y1, x2, y2]] of Object.entries(boxes)) {
    const left = Math.round(x1 * s)
    const top = Math.round(y1 * s)
    const width = Math.round((x2 - x1) * s)
    const height = Math.round((y2 - y1) * s)
    await sharp(design)
      .extract({ left, top, width, height })
      .png()
      .toFile(path.join(out, `${name}.png`))
    console.log(name, `${left},${top} ${width}x${height}`)
  }
})()
