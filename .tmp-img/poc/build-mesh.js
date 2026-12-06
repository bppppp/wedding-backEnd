/**
 * L3 网格蒙皮 PoC —— 素材生成
 *
 * 与 L2 剪纸方案的根本区别：
 *   L2：手臂是一张刚性 PNG，绕肘旋转 → 关节处皮肤断裂、露出底图
 *   L3：手臂被三角网格化，每个顶点带骨骼权重 → 旋转时皮肤连续拉伸弯曲
 *
 * 产出：
 *   mesh.json  { bones, vertices:[{x,y,u,v,weights}], indices }
 *   arm.png    手臂贴图（含 alpha bleed，避免网格边缘出黑边）
 *   under.png  手臂移开后露出的底色（肩部/裙身布料色延展）
 *   body.png   挖掉手臂后的身体
 */
const sharp = require('sharp')
const fs = require('fs')
const path = require('path')

const SRC = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast/bride.png'
const OUT = 'D:/weddingCode/wedding-backEnd/.tmp-img/poc'
fs.mkdirSync(OUT, { recursive: true })

// 手臂轮廓（原始像素坐标， bride.png 212x601）
// 依据 8x 网格读数：肩(133,230) 肘(150,295) 腕(162,338) 掌心(166,355)
const ARM_POLY = [
  [118, 214], [143, 212], [147, 232], [150, 252], [154, 270], [160, 288],
  [167, 300], [171, 312], [175, 324], [179, 336], [182, 346], [182, 356],
  [179, 366], [173, 372], [162, 373], [155, 368], [151, 358], [150, 346],
  [148, 334], [144, 322], [139, 310], [134, 298], [129, 286], [124, 272],
  [120, 258], [117, 244], [116, 228],
]

// 骨骼链（关节坐标）
const BONES = [
  { name: 'upper', head: [133, 230], tail: [150, 295] },  // 肩 → 肘
  { name: 'fore',  head: [150, 295], tail: [162, 338] },  // 肘 → 腕
  { name: 'hand',  head: [162, 338], tail: [168, 366] },  // 腕 → 指尖
]

const CELL = 5          // 网格单元边长（px）
const BLEND = 16        // 关节处权重过渡带宽（px，沿骨骼弧长）

function inPoly(x, y, pts) {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** 点到线段的最近点与参数 t∈[0,1] */
function projSeg(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const len2 = dx * dx + dy * dy
  let t = len2 ? ((px - a[0]) * dx + (py - a[1]) * dy) / len2 : 0
  t = Math.max(0, Math.min(1, t))
  const cx = a[0] + dx * t, cy = a[1] + dy * t
  return { t, d: Math.hypot(px - cx, py - cy), cx, cy }
}

/** alpha bleed：给透明像素填邻近颜色，防止网格放大插值时出黑边 */
function bleed(px, w, h, radius = 3) {
  const out = Buffer.from(px)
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

const smooth = (t) => t * t * (3 - 2 * t)

;(async () => {
  const { data, info } = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const W = info.width, H = info.height
  console.log('source', W, H)

  // ---------- 1. 手臂蒙版：多边形 ∩ 肤色（排除白纱/裙身） ----------
  const mask = Buffer.alloc(W * H)
  let skinCount = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!inPoly(x, y, ARM_POLY)) continue
    const i = (y * W + x) * 4
    if (data[i + 3] < 40) continue
    const r = data[i], g = data[i + 1], b = data[i + 2]
    // 肤色判据：偏暖、饱和度足够、非白色
    const warm = r - b
    const sat = (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(1, Math.max(r, g, b))
    const isSkin = warm > 26 && sat > 0.13 && r > 150
    if (isSkin) { mask[y * W + x] = data[i + 3]; skinCount++ }
  }
  console.log('skin px in poly:', skinCount)

  // 蒙版做一次轻微膨胀+羽化，覆盖手臂边缘的抗锯齿像素
  const dil = Buffer.from(mask)
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x
    if (mask[i] > 0) continue
    let m = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) m = Math.max(m, mask[i + dy * W + dx])
    if (m > 0) {
      // 只吸收"接近肤色"的边缘像素，避免把白纱吃进来
      const j = i * 4
      const r = data[j], g = data[j + 1], b = data[j + 2]
      const warm = r - b
      if (warm > 16) dil[i] = Math.max(1, Math.round(m * 0.85))
    }
  }

  // ---------- 2. 手臂贴图 / body（挖空）/ under（底色） ----------
  const arm = Buffer.from(data)
  const body = Buffer.from(data)
  for (let i = 0; i < W * H; i++) {
    arm[i * 4 + 3] = dil[i]
    if (dil[i] > 0) body[i * 4 + 3] = 0
  }
  await sharp(bleed(arm, W, H, 4), { raw: { width: W, height: H, channels: 4 } })
    .png().toFile(path.join(OUT, 'arm.png'))
  await sharp(bleed(body, W, H, 3), { raw: { width: W, height: H, channels: 4 } })
    .png().toFile(path.join(OUT, 'body.png'))

  // under：手臂原位区域用"肩部/裙身内侧色"延展填充
  const under = Buffer.alloc(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x
    if (dil[i] < 200) continue
    // 向上（肩部方向）找最近的不透明像素取色
    let c = null
    for (let s = 1; s < 60; s++) {
      const ny = y - s, nx = x - Math.round(s * 0.35)
      if (ny < 0 || nx < 0 || nx >= W) break
      const j = (ny * W + nx) * 4
      if (data[j + 3] > 210 && dil[ny * W + nx] === 0) { c = [data[j], data[j + 1], data[j + 2]]; break }
    }
    if (!c) c = [238, 214, 190]
    under[i * 4] = c[0]; under[i * 4 + 1] = c[1]; under[i * 4 + 2] = c[2]; under[i * 4 + 3] = 255
  }
  const soft = await sharp(under, { raw: { width: W, height: H, channels: 4 } }).blur(2).raw().toBuffer()
  for (let i = 0; i < W * H; i++) soft[i * 4 + 3] = under[i * 4 + 3]
  await sharp(bleed(soft, W, H, 3), { raw: { width: W, height: H, channels: 4 } })
    .png().toFile(path.join(OUT, 'under.png'))

  // ---------- 3. 三角网格 ----------
  const xs = ARM_POLY.map(p => p[0]), ys = ARM_POLY.map(p => p[1])
  const bx0 = Math.max(0, Math.min(...xs) - CELL), by0 = Math.max(0, Math.min(...ys) - CELL)
  const bx1 = Math.min(W, Math.max(...xs) + CELL), by1 = Math.min(H, Math.max(...ys) + CELL)
  const gw = Math.ceil((bx1 - bx0) / CELL) + 1, gh = Math.ceil((by1 - by0) / CELL) + 1

  // 顶点网格 → 只保留至少一个角落在蒙版内的单元
  const vid = new Int32Array(gw * gh).fill(-1)
  const verts = []
  const used = new Uint8Array(gw * gh)
  for (let gy = 0; gy < gh - 1; gy++) for (let gx = 0; gx < gw - 1; gx++) {
    let hit = false
    for (let dy = 0; dy <= CELL && !hit; dy += CELL) for (let dx = 0; dx <= CELL && !hit; dx += CELL) {
      const px = bx0 + gx * CELL + dx, py = by0 + gy * CELL + dy
      if (px >= W || py >= H) continue
      if (dil[py * W + px] > 8) hit = true
    }
    if (hit) { used[gy * gw + gx] = 1; used[gy * gw + gx + 1] = 1; used[(gy + 1) * gw + gx] = 1; used[(gy + 1) * gw + gx + 1] = 1 }
  }

  // 骨骼弧长参数化
  const chain = [BONES[0].head, ...BONES.map(b => b.tail)]
  const segLen = []
  for (let i = 0; i < chain.length - 1; i++) segLen.push(Math.hypot(chain[i + 1][0] - chain[i][0], chain[i + 1][1] - chain[i][1]))
  const cum = [0]
  for (const l of segLen) cum.push(cum[cum.length - 1] + l)

  function weightsAt(px, py) {
    // 找到最近的链段，取弧长参数 s
    let best = null
    for (let i = 0; i < chain.length - 1; i++) {
      const p = projSeg(px, py, chain[i], chain[i + 1])
      if (!best || p.d < best.d) best = { ...p, seg: i }
    }
    const s = cum[best.seg] + best.t * segLen[best.seg]
    // 关节处平滑过渡：bone i 覆盖 [cum[i], cum[i+1]]，在 cum[i+1] 附近 ±BLEND/2 过渡到 bone i+1
    const w = new Array(BONES.length).fill(0)
    let rem = 1
    for (let i = 0; i < BONES.length - 1; i++) {
      const j = cum[i + 1]
      if (s <= j - BLEND / 2) { w[i] = rem; rem = 0; break }
      if (s < j + BLEND / 2) {
        const k = smooth((s - (j - BLEND / 2)) / BLEND)
        w[i] = rem * (1 - k); rem = rem * k
      }
    }
    if (rem > 0) w[BONES.length - 1] += rem
    return w
  }

  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    if (!used[gy * gw + gx]) continue
    const px = Math.min(W - 1, bx0 + gx * CELL), py = Math.min(H - 1, by0 + gy * CELL)
    vid[gy * gw + gx] = verts.length
    verts.push({
      x: bx0 + gx * CELL, y: by0 + gy * CELL,
      u: (bx0 + gx * CELL) / W, v: (by0 + gy * CELL) / H,
      w: weightsAt(bx0 + gx * CELL, by0 + gy * CELL).map(v => Math.round(v * 1000) / 1000),
    })
  }

  const indices = []
  for (let gy = 0; gy < gh - 1; gy++) for (let gx = 0; gx < gw - 1; gx++) {
    if (!used[gy * gw + gx]) continue
    const a = vid[gy * gw + gx], b = vid[gy * gw + gx + 1]
    const c = vid[(gy + 1) * gw + gx], d = vid[(gy + 1) * gw + gx + 1]
    if (a < 0 || b < 0 || c < 0 || d < 0) continue
    indices.push(a, c, b, b, c, d)
  }

  // 校验权重和为 1
  let badW = 0
  for (const v of verts) { const s = v.w.reduce((a, b) => a + b, 0); if (Math.abs(s - 1) > 0.01) badW++ }

  const mesh = { width: W, height: H, cell: CELL, blend: BLEND, bones: BONES, vertices: verts, indices }
  fs.writeFileSync(path.join(OUT, 'mesh.json'), JSON.stringify(mesh))
  console.log(`mesh: ${verts.length} verts, ${indices.length / 3} tris, badWeights=${badW}`)

  // ---------- 4. 预览：蒙版轮廓 + 骨骼 + 权重着色 ----------
  const S = 4
  const PW = W * S, PH = H * S
  const { data: big } = await sharp(SRC).ensureAlpha().resize(PW, PH, { kernel: 'nearest' })
    .raw().toBuffer({ resolveWithObject: true })
  const bg = Buffer.alloc(PW * PH * 4)
  for (let i = 0; i < PW * PH; i++) { bg[i*4]=247; bg[i*4+1]=241; bg[i*4+2]=231; bg[i*4+3]=255 }
  for (let i = 0; i < PW * PH; i++) {
    const a = big[i*4+3] / 255
    for (let c = 0; c < 3; c++) bg[i*4+c] = Math.round(bg[i*4+c]*(1-a) + big[i*4+c]*a)
  }
  // 权重着色叠加
  const COL = [[230, 60, 60], [60, 160, 60], [70, 110, 230]]
  for (let i = 0; i < W * H; i++) {
    if (dil[i] < 40) continue
    const w = weightsAt(i % W, Math.floor(i / W))
    let r = 0, g = 0, b = 0
    for (let k = 0; k < w.length; k++) { r += COL[k][0] * w[k]; g += COL[k][1] * w[k]; b += COL[k][2] * w[k] }
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const j = ((Math.floor(i / W) * S + sy) * PW + (i % W) * S + sx) * 4
      bg[j] = Math.round(bg[j] * 0.45 + r * 0.55)
      bg[j + 1] = Math.round(bg[j + 1] * 0.45 + g * 0.55)
      bg[j + 2] = Math.round(bg[j + 2] * 0.45 + b * 0.55)
    }
  }
  const svg = []
  for (const v of verts) svg.push(`<circle cx="${v.x*S}" cy="${v.y*S}" r="${S*0.6}" fill="#000" opacity="0.55"/>`)
  for (const b of BONES) {
    svg.push(`<line x1="${b.head[0]*S}" y1="${b.head[1]*S}" x2="${b.tail[0]*S}" y2="${b.tail[1]*S}" stroke="#fff" stroke-width="5"/>`)
    svg.push(`<line x1="${b.head[0]*S}" y1="${b.head[1]*S}" x2="${b.tail[0]*S}" y2="${b.tail[1]*S}" stroke="${['#d00','#0a0','#06c'][BONES.indexOf(b)]}" stroke-width="2.6"/>`)
    svg.push(`<circle cx="${b.head[0]*S}" cy="${b.head[1]*S}" r="${S*2.4}" fill="#fff" stroke="#000" stroke-width="1.5"/>`)
  }
  svg.push(`<text x="8" y="24" font-size="20" font-weight="bold" fill="#222">L3 网格蒙皮 · 骨骼权重 (红=上臂 绿=前臂 蓝=手)</text>`)
  await sharp(bg, { raw: { width: PW, height: PH, channels: 4 } })
    .extract({ left: 0, top: 190 * S, width: PW, height: 200 * S })
    .composite([{ input: Buffer.from(`<svg width="${PW}" height="${200 * S}">${svg.join('')}</svg>`) }])
    .png().toFile(path.join(OUT, 'weights.png'))
  console.log('preview -> weights.png')
})().catch(e => { console.error(e); process.exit(1) })
