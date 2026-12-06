const sharp = require('sharp')
const path = require('path')
const fs = require('fs')
const dir = 'D:/weddingCode/wedding-backEnd/.tmp-img'
const out = path.join(dir, 'previews')
fs.mkdirSync(out, { recursive: true })
const files = {
  cat: 'processed_image_1439661065-ProcessImageAsync-48e11742903f309a11c0bc02cee8d0b3t_1.png',
  groom: 'processed_image_1439661065-ProcessImageAsync-f5e0c656ba44d795b0aa0f96eeb4ef8ct_1.png',
  bride: 'processed_image_1439661065-ProcessImageAsync-bfc413b611712bbec18d5e4900672658t_1.png',
  dog: 'processed_image_1439661065-ProcessImageAsync-dc12ec924f218d47ff48adf12433a166t_1.png',
}
;(async () => {
  for (const [name, f] of Object.entries(files)) {
    const p = path.join(dir, f)
    const m = await sharp(p).metadata()
    console.log(name, m.width, m.height, 'alpha', m.hasAlpha, 'channels', m.channels)
    const buf = await sharp(p).png().toBuffer()
    await sharp({ create: { width: m.width, height: m.height, channels: 4, background: '#F7F1E7' } })
      .composite([{ input: buf }]).png().toFile(path.join(out, `${name}.png`))
  }
  const e = await sharp(path.join(dir, 'processed_image_1439661065-ProcessImageAsync-3e99c5422e1f8b02b31d8dbef85a1129t_1.png')).metadata()
  console.log('erase-bg', e.width, e.height, 'alpha', e.hasAlpha)
})()
