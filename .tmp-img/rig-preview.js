const sharp = require('sharp')
const fs = require('fs')
const path = require('path')
const R = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/rig'
const O = 'D:/weddingCode/wedding-backEnd/.tmp-img/rigview'
fs.mkdirSync(O, { recursive: true })
const sets = {
  groom: ['body','armR','armR-patch','armRUpper','armRFore'],
  bride: ['body','armR','armR-patch','armRUpper','armRFore'],
  cat: ['body','tail','tail-patch','head','head-patch'],
  dog: ['body','head','head-patch','earL','earR','tail'],
}
;(async () => {
  for (const [name, ids] of Object.entries(sets)) {
    const cols = ids.length
    const cellW = 220, cellH = name === 'groom' || name === 'bride' ? 300 : 200
    const W = cols * cellW, H = cellH + 26
    const layers = []
    for (let k = 0; k < ids.length; k++) {
      const p = path.join(R, `${name}-${ids[k]}.png`)
      layers.push({ input: await sharp(p).resize({ height: cellH - 6, fit: 'inside' }).png().toBuffer(), left: k * cellW + 12, top: 4 })
      layers.push({ input: Buffer.from(`<svg width="${cellW}" height="20"><text x="4" y="15" font-size="12" fill="#333">${ids[k]}</text></svg>`), left: k * cellW + 4, top: cellH })
    }
    await sharp({ create: { width: W, height: H, channels: 4, background: '#F7F1E7' } }).composite(layers).png().toFile(path.join(O, name + '.png'))
    console.log(name, W, H)
  }
})()
