const sharp = require('sharp')
const fs = require('fs')
const p = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast/bride.png'
;(async () => {
  const { data, info } = await sharp(p).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const w = info.width, h = info.height
  let n = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      // 左上邻景(湖/树)、左侧新郎西装角、右下金毛角
      if ((x < 36 && y < 165) || (x < 24 && y >= 190 && y <= 400) || (x > 202 && y > 560)) {
        if (data[i + 3] !== 0) n++
        data[i + 3] = 0
      }
    }
  }
  await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toFile(p + '.tmp')
  fs.renameSync(p + '.tmp', p)
  console.log('bride cleaned, cleared px', n)
})()
