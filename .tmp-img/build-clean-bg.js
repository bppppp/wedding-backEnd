const sharp = require('sharp')
const path = require('path')

const design = 'D:/weddingCode/第三版-完整稿/01-迎宾剧场.png'
const erase =
  'D:/weddingCode/wedding-backEnd/.tmp-img/processed_image_1439661065-ProcessImageAsync-3e99c5422e1f8b02b31d8dbef85a1129t_1.png'
const castDir = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'
const dest = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/bg-clean.webp'
const s = 852 / 390

const boxes = {
  groom: [108, 360, 192, 625],
  bride: [178, 350, 275, 625],
  cat: [38, 475, 122, 618],
  dog: [265, 470, 362, 620],
}

;(async () => {
  // 去角色后的干净背景，线性映射到设计稿坐标系
  const clean = await sharp(erase).resize(852, 1846, { fit: 'fill' }).png().toBuffer()
  let base = await sharp(design).png().toBuffer()

  for (const [name, [x1, y1, x2, y2]] of Object.entries(boxes)) {
    const left = Math.round(x1 * s)
    const top = Math.round(y1 * s)
    const width = Math.round((x2 - x1) * s)
    const height = Math.round((y2 - y1) * s)

    const cleanCrop = await sharp(clean).extract({ left, top, width, height }).png().toBuffer()
    const actor = await sharp(path.join(castDir, `${name}.png`)).ensureAlpha().png().toBuffer()
    // 用角色轮廓的 alpha 作蒙版：只替换角色实际覆盖的像素，轮廓外保持设计稿原样
    const alpha = await sharp(actor)
      .extractChannel('alpha')
      .blur(1.2)
      .png()
      .toBuffer()
    const masked = await sharp(cleanCrop).removeAlpha().joinChannel(alpha).png().toBuffer()

    base = await sharp(base)
      .composite([{ input: masked, left, top, blend: 'over' }])
      .png()
      .toBuffer()
    console.log('replaced', name, `${width}x${height}`)
  }

  await sharp(base).webp({ quality: 92 }).toFile(dest)
  console.log('bg-clean.webp done')
})()
