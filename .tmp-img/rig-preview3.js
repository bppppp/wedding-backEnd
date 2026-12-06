const sharp = require('sharp')
const fs = require('fs')
const path = require('path')
const R = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/rig'
const O = 'D:/weddingCode/wedding-backEnd/.tmp-img/rigview3'
const SRC = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'
fs.mkdirSync(O, { recursive: true })
const sets = {
  groom: ['ORIG', 'body', 'fore'],
  bride: ['ORIG', 'body', 'fore'],
  cat: ['ORIG', 'body', 'head', 'paw', 'tail'],
  dog: ['ORIG', 'body', 'head', 'tail'],
}
;(async () => {
  for (const [name, ids] of Object.entries(sets)) {
    const cellW = 200, cellH = (name === 'groom' || name === 'bride') ? 330 : 225
    const W = ids.length * cellW, H = cellH + 24
    const layers = []
    for (let k = 0; k < ids.length; k++) {
      const id = ids[k]
      const p = id === 'ORIG' ? path.join(SRC, name + '.png') : path.join(R, `${name}-${id}.png`)
      const buf = await sharp(p).resize({ height: cellH - 8, fit: 'inside' }).png().toBuffer()
      layers.push({ input: buf, left: k * cellW + 8, top: 3 })
      layers.push({ input: Buffer.from(`<svg width="${cellW}" height="20"><text x="4" y="15" font-size="12" fill="#333">${id}</text></svg>`), left: k * cellW + 4, top: cellH })
    }
    await sharp({ create: { width: W, height: H, channels: 4, background: '#F7F1E7' } }).composite(layers).png().toFile(path.join(O, name + '.png'))
    // 静止合成图（单独输出，确认挖空后叠加仍完整）
    const parts = ids.filter(x => x !== 'ORIG')
    await sharp({ create: { width: 400, height: 700, channels: 4, background: '#F7F1E7' } })
      .composite([{ input: path.join(R, `${name}-body.png`), left: 0, top: 0 }].concat(parts.map(p => ({ input: path.join(R, `${name}-${p}.png`), left: 0, top: 0 }))))
      .extract({ left: 0, top: 0, width: 260, height: name === 'groom' || name === 'bride' ? 620 : 340 })
      .png().toFile(path.join(O, name + '-merged.png'))
    console.log(name)
  }
})()
