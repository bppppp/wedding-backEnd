const sharp = require('sharp')
const fs = require('fs')
const path = require('path')

const SRC = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'
const OUT = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/rig'
fs.mkdirSync(OUT, { recursive: true })

/**
 * 部件定义：rect 为原始像素 [x0,y0,x1,y1]，mask 取原贴片 alpha 精确轮廓。
 * part = 原图 ∩ mask（可动部件）
 * patch = 高斯模糊图 ∩ mask（动画时盖住 body 上的静态肢体，形状与部件一致，无方块）
 * body 保持原贴片完整，静止时 part 与 body 完全重合 => 1:1 还原设计稿
 */
const RIG = {
  groom: {
    w: 184, h: 579,
    parts: [
      { id: 'armR', rect: [138, 168, 184, 372], exclude: [] },
      { id: 'armRUpper', rect: [138, 168, 184, 282], from: 'armR' },
      { id: 'armRFore', rect: [138, 272, 184, 372], from: 'armR' },
    ],
  },
  bride: {
    w: 212, h: 601,
    parts: [
      { id: 'armR', rect: [148, 212, 206, 382], exclude: [] },
      { id: 'armRUpper', rect: [148, 212, 206, 308], from: 'armR' },
      { id: 'armRFore', rect: [148, 298, 206, 382], from: 'armR' },
    ],
  },
  cat: {
    w: 184, h: 312,
    parts: [
      { id: 'tail', rect: [0, 230, 102, 292], exclude: [] },
      { id: 'head', rect: [48, 48, 174, 166], exclude: [] },
    ],
  },
  dog: {
    w: 212, h: 328,
    parts: [
      { id: 'head', rect: [0, 18, 154, 154], exclude: [[0, 38, 44, 124], [108, 38, 154, 128]] },
      { id: 'earL', rect: [0, 38, 44, 124], exclude: [] },
      { id: 'earR', rect: [108, 38, 154, 128], exclude: [] },
      { id: 'tail', rect: [170, 238, 212, 304], exclude: [] },
    ],
  },
}

function inRect(x, y, r) { return x >= r[0] && x < r[2] && y >= r[1] && y < r[3] }

async function load(name, w, h) {
  const { data } = await sharp(path.join(SRC, name + '.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data, w, h }
}

function copyBuf(data) { return Buffer.from(data) }

function maskFor(data, w, h, def) {
  const m = Buffer.alloc(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!inRect(x, y, def.rect)) continue
      let blocked = false
      for (const ex of def.exclude || []) if (inRect(x, y, ex)) { blocked = true; break }
      if (blocked) continue
      m[i] = data[i * 4 + 3]
    }
  }
  return m
}

/** alpha bleed：把部件边缘 2px 的透明像素染成邻近不透明像素颜色，避免旋转白边 */
function bleed(px, w, h, radius = 2) {
  const out = copyBuf(px)
  for (let pass = 0; pass < radius; pass++) {
    const snap = copyBuf(out)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        if (snap[i + 3] > 0) continue
        let r = 0, g = 0, b = 0, n = 0
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
            const j = (ny * w + nx) * 4
            if (snap[j + 3] > 24) { r += snap[j]; g += snap[j + 1]; b += snap[j + 2]; n++ }
          }
        }
        if (n) { out[i] = Math.round(r / n); out[i + 1] = Math.round(g / n); out[i + 2] = Math.round(b / n); out[i + 3] = 90 }
      }
    }
  }
  return out
}

async function writePart(name, id, px, w, h) {
  const bled = bleed(px, w, h)
  await sharp(bled, { raw: { width: w, height: h, channels: 4 } }).png().toFile(path.join(OUT, `${name}-${id}.png`))
}

async function writePatch(name, id, blurred, w, h, mask) {
  // 轮廓模糊补丁：用模糊后的原图内容，按部件精确 alpha 形状裁切
  const px = copyBuf(blurred)
  for (let i = 0; i < w * h; i++) {
    if (mask[i] === 0) { px[i * 4 + 3] = 0 }
    else { px[i * 4 + 3] = Math.min(255, mask[i]) }
  }
  const bled = bleed(px, w, h)
  await sharp(bled, { raw: { width: w, height: h, channels: 4 } }).png().toFile(path.join(OUT, `${name}-${id}-patch.png`))
}

;(async () => {
  for (const [name, rig] of Object.entries(RIG)) {
    const { data, w, h } = await load(name, rig.w, rig.h)
    const blurredData = await sharp(path.join(SRC, name + '.png')).ensureAlpha().blur(14).raw().toBuffer()
    const masks = {}
    for (const def of rig.parts) {
      if (def.from) continue
      masks[def.id] = maskFor(data, w, h, def)
    }
    for (const def of rig.parts) {
      const mask = def.from ? masks[def.from] : masks[def.id]
      const px = copyBuf(data)
      for (let i = 0; i < w * h; i++) {
        const keep = inRect(i % w, Math.floor(i / w), def.rect) ? mask[i] : 0
        if (!keep) px[i * 4 + 3] = 0
      }
      await writePart(name, def.id, px, w, h)
      if (!def.from) await writePatch(name, def.id, blurredData, w, h, mask)
    }
    // body = 完整原贴片
    fs.copyFileSync(path.join(SRC, name + '.png'), path.join(OUT, `${name}-body.png`))
    console.log(name, 'parts:', rig.parts.map(p => p.id).join(', '))
  }
  console.log('rig assets =>', OUT)
})().catch(e => { console.error(e); process.exit(1) })
