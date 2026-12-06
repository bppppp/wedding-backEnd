/**
 * v4 骨骼素材：在 v3「body/部件 alpha 严格互补」基础上，增加常驻 inpainting 底色。
 *
 * v3 的问题：部件转走后，挖空区露出的是 AI 擦除底图里的灌木/湖面 —— 角色身后
 * 本该是自己的布料、颈背或腹部，中间帧会出现"被挖掉一块"的破洞。
 *
 * v4 增加 under 层（每个角色一张，常驻、静态、无淡入淡出、无半透明）：
 *   - 只在部件的完全不透明核心区(alpha>250)填充，颜色从"身体内侧"延展取色，羽化过渡
 *   - DOM 中垫在 body 下面；静止时被部件完全覆盖 => 逐像素仍严格 1:1
 *   - 动作时部件移开 => 露出连续的布料 / 颈背 / 腹部色，而不是舞台风景
 *   - 不是旧方案的 patch：补丁是动画时淡入淡出盖静态手臂的独立层（半透明 + 颜色不连续 = 虚影）；
 *     under 永远在、永远不透明、形状与挖空区精确吻合，不产生任何重影
 */
const sharp = require('sharp')
const fs = require('fs')
const path = require('path')

const SRC = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'
const OUT = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/rig'
for (const f of fs.readdirSync(OUT)) {
  if (f.endsWith('.png') && f !== 'thumb-hand.png') fs.unlinkSync(path.join(OUT, f))
}

// fill = 取色延展方向（从身体内侧向挖空区填），keep = 关节侧不动残端
const RIG = {
  groom: { w: 184, h: 579, parts: [
    { id: 'fore', type: 'rect', rect: [138, 270, 184, 372], keep: { side: 'top', px: 10 }, fill: 'left' },
  ] },
  bride: { w: 212, h: 601, parts: [
    { id: 'fore', type: 'rect', rect: [150, 296, 190, 382], keep: { side: 'top', px: 10 }, fill: 'left' },
  ] },
  cat: { w: 184, h: 312, parts: [
    { id: 'head', type: 'rect', rect: [48, 48, 174, 166], keep: { side: 'bottom', px: 14 }, fill: 'bottom' },
    { id: 'tail', type: 'rect', rect: [0, 230, 102, 292], keep: { side: 'right', px: 14 }, fill: 'right' },
    { id: 'paw',  type: 'poly',
      poly: [[112, 158], [150, 158], [156, 250], [158, 288], [116, 288], [110, 240], [110, 190]],
      keep: { side: 'top', px: 14 }, fill: 'left' },
  ] },
  dog: { w: 212, h: 328, parts: [
    { id: 'head', type: 'rect', rect: [0, 18, 154, 154], keep: { side: 'bottom', px: 14 }, fill: 'bottom' },
    { id: 'tail', type: 'rect', rect: [170, 238, 212, 304], keep: { side: 'left', px: 14 }, fill: 'left' },
  ] },
}

function inRect(x, y, r) { return x >= r[0] && x < r[2] && y >= r[1] && y < r[3] }
function inPoly(x, y, pts) {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
const shapeAt = (def, x, y) => def.type === 'rect' ? inRect(x, y, def.rect) : inPoly(x, y, def.poly)
function bounds(def) {
  if (def.type === 'rect') return def.rect
  const xs = def.poly.map(p => p[0]), ys = def.poly.map(p => p[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}
function inKeep(def, x, y) {
  const [x0, y0, x1, y1] = bounds(def)
  const px = def.keep.px
  switch (def.keep.side) {
    case 'top': return y < y0 + px
    case 'bottom': return y > y1 - px
    case 'left': return x < x0 + px
    case 'right': return x > x1 - px
  }
  return false
}

/** RGB alpha-bleed：只给透明像素填邻域颜色，不改 alpha，避免插值出黑边 */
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
      if (n) { out[i] = Math.round(r / n); out[i + 1] = Math.round(g / n); out[i + 2] = Math.round(b / n) }
    }
  }
  return out
}

/** 从身体内侧找最近的不透明像素作为取色种子 */
function seedColor(data, w, h, x, y, dir) {
  let cx = x, cy = y
  for (let step = 1; step < Math.max(w, h); step++) {
    if (dir === 'left') cx = x - step
    else if (dir === 'right') cx = x + step
    else if (dir === 'bottom') cy = y + step
    else cy = y - step
    if (cx < 0 || cy < 0 || cx >= w || cy >= h) break
    const i = (cy * w + cx) * 4
    if (data[i + 3] > 210) return [data[i], data[i + 1], data[i + 2]]
  }
  return [226, 205, 178] // 兜底：暖米色
}

;(async () => {
  for (const [name, rig] of Object.entries(RIG)) {
    const { w, h } = rig
    const { data } = await sharp(path.join(SRC, name + '.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const base = Buffer.from(data)
    const under = Buffer.alloc(w * h * 4) // 全透明，只在挖空核心区填色
    const masks = []

    for (const def of rig.parts) {
      const mask = Buffer.alloc(w * h)
      const [x0, y0, x1, y1] = bounds(def)
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = y * w + x
        mask[i] = shapeAt(def, x, y) && !inKeep(def, x, y) ? data[i * 4 + 3] : 0
      }
      masks.push(mask)

      // 部件
      const part = Buffer.from(data)
      for (let i = 0; i < w * h; i++) part[i * 4 + 3] = mask[i]
      await sharp(bleed(part, w, h), { raw: { width: w, height: h, channels: 4 } })
        .png().toFile(path.join(OUT, `${name}-${def.id}.png`))

      // under 底色：仅在完全不透明核心区填充，保证静止时被部件完全覆盖（1:1 零差异）
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = y * w + x
        if (mask[i] <= 250) continue
        const c = seedColor(data, w, h, x, y, def.fill)
        under[i * 4] = c[0]; under[i * 4 + 1] = c[1]; under[i * 4 + 2] = c[2]; under[i * 4 + 3] = 255
      }
    }

    // body 严格挖空（与部件互补）
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x
      for (const m of masks) if (m[i] > 0) { base[i * 4 + 3] = 0; break }
    }
    await sharp(bleed(base, w, h), { raw: { width: w, height: h, channels: 4 } })
      .png().toFile(path.join(OUT, `${name}-body.png`))

    // under 的 RGB 做轻微羽化，让延展色与周围布料/毛色连续；alpha 保持硬边，避免半透明虚影
    const softRGB = await sharp(under, { raw: { width: w, height: h, channels: 4 } }).blur(1.6).raw().toBuffer()
    for (let i = 0; i < w * h; i++) softRGB[i * 4 + 3] = under[i * 4 + 3]
    await sharp(bleed(softRGB, w, h), { raw: { width: w, height: h, channels: 4 } })
      .png().toFile(path.join(OUT, `${name}-under.png`))
    console.log(name, '=>', rig.parts.map(p => p.id).join(', '), '+ under')
  }

  // 验收口径：under(底) + body(挖空) + 部件(原位) 合成后逐像素 = 原图
  const cream = [247, 241, 231]
  async function flatten(buf, n) {
    const out = Buffer.alloc(n * 3)
    for (let i = 0; i < n; i++) {
      const a = buf[i * 4 + 3] / 255
      for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(cream[c] * (1 - a) + buf[i * 4 + c] * a)
    }
    return out
  }
  for (const [name, rig] of Object.entries(RIG)) {
    const n = rig.w * rig.h
    const layers = [{ input: path.join(OUT, `${name}-under.png`), left: 0, top: 0 },
      { input: path.join(OUT, `${name}-body.png`), left: 0, top: 0 }]
      .concat(rig.parts.map(p => ({ input: path.join(OUT, `${name}-${p.id}.png`), left: 0, top: 0 })))
    const merged = await sharp({ create: { width: rig.w, height: rig.h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(layers).ensureAlpha().raw().toBuffer()
    const orig = await sharp(path.join(SRC, name + '.png')).ensureAlpha().raw().toBuffer()
    const A = await flatten(orig, n), B = await flatten(merged, n)
    let diff = 0, max = 0
    for (let i = 0; i < n * 3; i++) { const d = Math.abs(A[i] - B[i]); if (d > 6) diff++; max = Math.max(max, d) }
    console.log(`1:1 visual ${name}: diff=${diff}/${n * 3} (${(diff / (n * 3) * 100).toFixed(3)}%) maxDelta=${max}`)
  }
})().catch(e => { console.error(e); process.exit(1) })
