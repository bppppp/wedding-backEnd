/**
 * 掩码公共库：build-skin.js 与 overlay.js 共用，保证「校对看到的」与「实际产出的」完全一致。
 *
 * 流程：多边形 ∩ alpha ∩ 颜色判据 → 形态学闭运算（桥接判据造成的碎裂）
 *      → 最大连通域（丢掉孤立碎片）→ 填充内部孔洞 → 膨胀一圈吸收抗锯齿边缘
 */

function inPoly(x, y, pts) {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function isSkin(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
  const sat = (mx - mn) / Math.max(1, mx)
  return (r - b) > 26 && sat > 0.13 && r > 150
}
function isSkinEdge(r, g, b) { return (r - b) > 16 }

function dilate(m, w, h, r) {
  const out = Buffer.alloc(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (m[y * w + x]) { out[y * w + x] = 1; continue }
    let hit = 0
    for (let dy = -r; dy <= r && !hit; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
      if (m[ny * w + nx]) { hit = 1; break }
    }
    out[y * w + x] = hit
  }
  return out
}

function erode(m, w, h, r) {
  const out = Buffer.alloc(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!m[y * w + x]) continue
    let all = 1
    for (let dy = -r; dy <= r && all; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) { all = 0; break }
      if (!m[ny * w + nx]) { all = 0; break }
    }
    out[y * w + x] = all
  }
  return out
}

/** 最大连通域（8 邻接） */
function largestCC(mask, w, h) {
  const lab = new Int32Array(w * h).fill(-1)
  let best = -1, bestSize = 0, next = 0
  const stack = []
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || lab[s] >= 0) continue
    let size = 0
    stack.push(s); lab[s] = next
    while (stack.length) {
      const i = stack.pop(); size++
      const x = i % w, y = (i / w) | 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const j = ny * w + nx
        if (!mask[j] || lab[j] >= 0) continue
        lab[j] = next; stack.push(j)
      }
    }
    if (size > bestSize) { bestSize = size; best = next }
    next++
  }
  const out = Buffer.alloc(w * h)
  if (best < 0) return out
  for (let i = 0; i < w * h; i++) if (lab[i] === best) out[i] = 1
  return out
}

/** 填充内部孔洞：从图像边界洪泛「外部」，未被淹到且原图不透明的像素判为孔洞 */
function fillHoles(mask, data, w, h) {
  const outside = new Uint8Array(w * h)
  const stack = []
  const push = (i) => { if (!outside[i] && !mask[i]) { outside[i] = 1; stack.push(i) } }
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1) }
  while (stack.length) {
    const i = stack.pop()
    const x = i % w, y = (i / w) | 0
    if (x > 0) push(i - 1)
    if (x < w - 1) push(i + 1)
    if (y > 0) push(i - w)
    if (y < h - 1) push(i + w)
  }
  const out = Buffer.from(mask)
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] && !outside[i] && data[i * 4 + 3] >= 40) out[i] = 1
  }
  return out
}

/**
 * 生成部件掩码。返回 Uint8Array(w*h)，值为原图 alpha（0 表示不属于该部件）。
 */
function buildMask(def, data, w, h) {
  let bin = Buffer.alloc(w * h)
  const xs = def.poly.map(p => p[0]), ys = def.poly.map(p => p[1])
  const bx0 = Math.max(0, Math.min(...xs)), by0 = Math.max(0, Math.min(...ys))
  const bx1 = Math.min(w, Math.max(...xs)), by1 = Math.min(h, Math.max(...ys))
  for (let y = by0; y < by1; y++) for (let x = bx0; x < bx1; x++) {
    if (!inPoly(x, y, def.poly)) continue
    const i = y * w + x
    if (data[i * 4 + 3] < 40) continue
    if (def.crit === 'skin' && !isSkin(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])) continue
    bin[i] = 1
  }
  bin = erode(dilate(bin, w, h, 2), w, h, 2)
  bin = largestCC(bin, w, h)
  bin = fillHoles(bin, data, w, h)

  const mask = Buffer.alloc(w * h)
  for (let i = 0; i < w * h; i++) if (bin[i]) mask[i] = data[i * 4 + 3]

  // 膨胀一圈吸收抗锯齿边缘（肤色部件只吸收接近肤色的像素，避免吃进白纱）
  const out = Buffer.from(mask)
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x
    if (mask[i] > 0) continue
    let m = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) m = Math.max(m, mask[i + dy * w + dx])
    if (m === 0) continue
    const j = i * 4
    if (def.crit === 'skin' && !isSkinEdge(data[j], data[j + 1], data[j + 2])) continue
    out[i] = Math.max(1, Math.round(m * 0.85))
  }
  return { mask: out, bounds: [bx0, by0, bx1, by1] }
}

module.exports = { inPoly, isSkin, isSkinEdge, buildMask, largestCC, fillHoles, dilate, erode }
