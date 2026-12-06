const sharp = require('sharp')
const fs = require('fs')
const path = require('path')
const R = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/rig'
const O = 'D:/weddingCode/wedding-backEnd/.tmp-img/rigview2'
fs.mkdirSync(O, { recursive: true })
const sets = {
  groom: ['body','fore','fore-patch'],
  bride: ['body','fore','fore-patch'],
  cat: ['body','head','tail'],
  dog: ['body','head','tail'],
}
;(async () => {
  for (const [name, ids] of Object.entries(sets)) {
    const cellW = 250, cellH = name === 'groom' || name === 'bride' ? 340 : 220
    const W = ids.length * cellW, H = cellH + 24
    const layers = []
    for (let k = 0; k < ids.length; k++) {
      layers.push({ input: await sharp(path.join(R, `${name}-${ids[k]}.png`)).resize({ height: cellH - 6, fit: 'inside' }).png().toBuffer(), left: k*cellW + 10, top: 3 })
      layers.push({ input: Buffer.from(`<svg width="${cellW}" height="20"><text x="4" y="15" font-size="12" fill="#333">${ids[k]}</text></svg>`), left: k*cellW + 4, top: cellH })
    }
    await sharp({ create: { width: W, height: H, channels: 4, background: '#F7F1E7' } }).composite(layers).png().toFile(path.join(O, name + '.png'))
    console.log(name)
  }
})()
