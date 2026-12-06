const sharp = require('sharp')
const fs = require('fs')
const path = require('path')

const SRC = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'
const OUT = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/rig'
for (const f of fs.readdirSync(OUT)) if (f.endsWith('.png')) fs.unlinkSync(path.join(OUT, f))

/**
 * 每个角色保持 body 完整（静止 1:1 还原设计稿）。
 * fore = 前臂+手，绕肘关节独立旋转（真正的肢体动作）。
 * forePatch = 与 fore 精确轮廓一致的模糊补丁，动画时淡入盖住 body 上的静态前臂。
 * head/tail = 小幅二次运动部件，不做大幅位移，故不需要补丁。
 */
const RIG = {
  groom: { w: 184, h: 579, parts: [
    { id: 'fore', rect: [138, 270, 184, 372], patch: true },
  ] },
  bride: { w: 212, h: 601, parts: [
    { id: 'fore', rect: [150, 296, 190, 382], patch: true },
  ] },
  cat: { w: 184, h: 312, parts: [
    { id: 'head', rect: [48, 48, 174, 166], patch: false },
    { id: 'tail', rect: [0, 230, 102, 292], patch: false },
  ] },
  dog: { w: 212, h: 328, parts: [
    { id: 'head', rect: [0, 18, 154, 154], patch: false },
    { id: 'tail', rect: [170, 238, 212, 304], patch: false },
  ] },
}

function inRect(x, y, r) { return x >= r[0] && x < r[2] && y >= r[1] && y < r[3] }

function bleed(px, w, h, radius = 2) {
  let out = Buffer.from(px)
  for (let pass = 0; pass < radius; pass++) {
    const snap = Buffer.from(out)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      if (snap[i + 3] > 0) continue
      let r = 0, g = 0, b = 0, n = 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const j = (ny * w + nx) * 4
        if (snap[j + 3] > 24) { r += snap[j]; g += snap[j + 1]; b += snap[j + 2]; n++ }
      }
      if (n) { out[i] = Math.round(r / n); out[i+1] = Math.round(g / n); out[i+2] = Math.round(b / n); }
    }
  }
  return out
}

;(async () => {
  for (const [name, rig] of Object.entries(RIG)) {
    const { w, h } = rig
    const orig = path.join(SRC, name + '.png')
    const { data } = await sharp(orig).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const blurred = await sharp(orig).ensureAlpha().blur(12).raw().toBuffer()
    fs.copyFileSync(orig, path.join(OUT, `${name}-body.png`))

    for (const def of rig.parts) {
      const mask = Buffer.alloc(w * h)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        mask[y * w + x] = inRect(x, y, def.rect) ? data[(y * w + x) * 4 + 3] : 0
      }
      const part = Buffer.from(data)
      for (let i = 0; i < w * h; i++) if (!mask[i]) part[i * 4 + 3] = 0
      await sharp(bleed(part, w, h), { raw: { width: w, height: h, channels: 4 } })
        .png().toFile(path.join(OUT, `${name}-${def.id}.png`))

      if (def.patch) {
        // 补丁内容改为「躯干侧取色水平延伸」：与身体颜色连续，避免模糊手臂块 / 深色方块
        const [x0, y0, x1, y1] = def.rect
        const px = Buffer.from(data)
        for (let y = y0; y < y1; y++) {
          let sx = x0 - 1, r = 247, g = 241, b = 231
          while (sx > 0) {
            const si = (y * w + sx) * 4
            if (data[si + 3] > 210) { r = data[si]; g = data[si + 1]; b = data[si + 2]; break }
            sx--
          }
          for (let x = x0; x < x1; x++) {
            const i = y * w + x
            if (mask[i] > 0) { px[i*4] = r; px[i*4+1] = g; px[i*4+2] = b; px[i*4+3] = mask[i] }
            else px[i*4+3] = 0
          }
        }
        // 轻微羽化，消除硬边
        const soft = await sharp(px, { raw: { width: w, height: h, channels: 4 } }).blur(1.2).raw().toBuffer()
        await sharp(bleed(soft, w, h), { raw: { width: w, height: h, channels: 4 } })
          .png().toFile(path.join(OUT, `${name}-${def.id}-patch.png`))
      }
    }
    console.log(name, '=>', rig.parts.map(p => p.id + (p.patch ? '+patch' : '')).join(', '))
  }

  // 1:1 还原校验：合成到米白底后逐像素比对视觉结果（这是真正的验收口径）
  const cream = { r: 247, g: 241, b: 231 }
  async function flatten(buf, w, h) {
    const out = Buffer.alloc(w * h * 3)
    for (let i = 0; i < w * h; i++) {
      const a = buf[i*4+3] / 255
      for (let c = 0; c < 3; c++) out[i*3+c] = Math.round([cream.r,cream.g,cream.b][c] * (1-a) + buf[i*4+c] * a)
    }
    return out
  }
  for (const [name, rig] of Object.entries(RIG)) {
    const { w, h } = rig
    const layers = rig.parts.map(p => ({ input: path.join(OUT, `${name}-${p.id}.png`) }))
    const merged = await sharp(path.join(OUT, `${name}-body.png`)).composite(layers).ensureAlpha().raw().toBuffer()
    const orig = await sharp(path.join(SRC, name + '.png')).ensureAlpha().raw().toBuffer()
    const A = await flatten(orig, w, h), B = await flatten(merged, w, h)
    let diff = 0, max = 0
    for (let i = 0; i < w * h * 3; i++) { const d = Math.abs(A[i]-B[i]); if (d > 6) diff++; max = Math.max(max, d) }
    console.log(`1:1 visual ${name}: diffChannels=${diff}/${w*h*3} (${(diff/(w*h*3)*100).toFixed(3)}%) maxDelta=${max}`)
  }
})().catch(e => { console.error(e); process.exit(1) })
