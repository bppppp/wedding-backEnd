/**
 * L3 蒙皮资产管线
 *
 * 与 L2 的根本区别：
 *   L2  部件是一张刚性 PNG，绕关节整体旋转 → 关节处皮肤断裂、露出底图
 *   L3  部件被三角网格化，每个顶点带骨骼权重 → 关节处皮肤连续弯曲
 *
 * 骨骼链首端是「锚定骨」（等价于角色根骨）：权重在锚定带内从 1 平滑降到 0，
 * 部件根部始终粘在身体上，不出现肩部硬边，也不会脱离身体。
 *
 * 产出（wedding/public/cover/skin/）：
 *   {name}-body.png     挖空所有可动部件后的身体
 *   {name}-under.png    部件移开后露出的底色（由身体像素多轮膨胀填充，连续无接缝）
 *   {name}-{part}.png   部件贴图（alpha bleed，网格边缘不出黑边）
 *   {name}-{part}.json  网格：{ bones, vertices:[{x,y,u,v,w}], indices }
 *   {name}.json         角色清单
 */
const sharp = require('sharp')
const fs = require('fs')
const path = require('path')
const { buildMask, erode, dilate } = require('./masklib')

const SRC = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'
const OUT = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/skin'
const DBG = 'D:/weddingCode/wedding-backEnd/.tmp-img/skin-dbg'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(DBG, { recursive: true })

const CAST = JSON.parse(fs.readFileSync(path.join(__dirname, 'parts.json'), 'utf8'))

function projSeg(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const len2 = dx * dx + dy * dy
  let t = len2 ? ((px - a[0]) * dx + (py - a[1]) * dy) / len2 : 0
  t = Math.max(0, Math.min(1, t))
  const cx = a[0] + dx * t, cy = a[1] + dy * t
  return { t, d: Math.hypot(px - cx, py - cy) }
}
const smooth = (t) => t * t * (3 - 2 * t)

/** 只给透明像素填邻域颜色，不改 alpha —— 避免插值出黑边 */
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

;(async () => {
  for (const f of fs.readdirSync(OUT)) if (f.endsWith('.png') || f.endsWith('.json')) fs.unlinkSync(path.join(OUT, f))

  for (const [name, cast] of Object.entries(CAST)) {
    const { w, h } = cast
    const { data } = await sharp(path.join(SRC, name + '.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const base = Buffer.from(data)
    const under = Buffer.alloc(w * h * 4)
    const masks = []
    const manifest = { name, width: w, height: h, parts: [] }

    for (const def of cast.parts) {
      const { mask, bounds } = buildMask(def, data, w, h)
      masks.push(mask)
      const [bx0, by0, bx1, by1] = bounds

      // ---- 骨骼链
      const chain = def.chain
      const segLen = []
      for (let i = 0; i < chain.length - 1; i++) segLen.push(Math.hypot(chain[i + 1][0] - chain[i][0], chain[i + 1][1] - chain[i][1]))
      const cum = [0]
      for (const l of segLen) cum.push(cum[cum.length - 1] + l)
      const nBones = chain.length - 1

      /** w[0] = 锚定骨；w[1..nBones] = 链上骨骼 */
      function weightsAt(px, py) {
        let best = null
        for (let i = 0; i < nBones; i++) {
          const p = projSeg(px, py, chain[i], chain[i + 1])
          if (!best || p.d < best.d) best = { ...p, seg: i }
        }
        const s = cum[best.seg] + best.t * segLen[best.seg]
        const wt = new Array(nBones + 1).fill(0)
        const k0 = smooth(Math.min(1, Math.max(0, s / def.anchor)))
        wt[0] = 1 - k0
        let rem = k0
        for (let i = 0; i < nBones - 1; i++) {
          const j = cum[i + 1]
          if (s <= j - def.blend / 2) { wt[i + 1] = rem; rem = 0; break }
          if (s < j + def.blend / 2) {
            const k = smooth((s - (j - def.blend / 2)) / def.blend)
            wt[i + 1] = rem * (1 - k); rem = rem * k
          }
        }
        if (rem > 0) wt[nBones] += rem
        return wt
      }

      // ---- 网格
      const CELL = def.cell
      const gx0 = Math.max(0, bx0 - CELL), gy0 = Math.max(0, by0 - CELL)
      const gx1 = Math.min(w, bx1 + CELL), gy1 = Math.min(h, by1 + CELL)
      const gw = Math.ceil((gx1 - gx0) / CELL) + 1, gh = Math.ceil((gy1 - gy0) / CELL) + 1
      const used = new Uint8Array(gw * gh)
      for (let gy = 0; gy < gh - 1; gy++) for (let gx = 0; gx < gw - 1; gx++) {
        let hit = false
        for (let dy = 0; dy <= CELL && !hit; dy += CELL) for (let dx = 0; dx <= CELL && !hit; dx += CELL) {
          const px = gx0 + gx * CELL + dx, py = gy0 + gy * CELL + dy
          if (px >= w || py >= h) continue
          if (mask[py * w + px] > 8) hit = true
        }
        if (hit) { used[gy * gw + gx] = 1; used[gy * gw + gx + 1] = 1; used[(gy + 1) * gw + gx] = 1; used[(gy + 1) * gw + gx + 1] = 1 }
      }
      const vid = new Int32Array(gw * gh).fill(-1)
      const verts = []
      for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
        if (!used[gy * gw + gx]) continue
        const px = gx0 + gx * CELL, py = gy0 + gy * CELL
        vid[gy * gw + gx] = verts.length
        verts.push({ x: px, y: py, u: +(px / w).toFixed(5), v: +(py / h).toFixed(5), w: weightsAt(px, py).map(v => Math.round(v * 1000) / 1000) })
      }
      const indices = []
      for (let gy = 0; gy < gh - 1; gy++) for (let gx = 0; gx < gw - 1; gx++) {
        if (!used[gy * gw + gx]) continue
        const a = vid[gy * gw + gx], b = vid[gy * gw + gx + 1], c = vid[(gy + 1) * gw + gx], d = vid[(gy + 1) * gw + gx + 1]
        if (a < 0 || b < 0 || c < 0 || d < 0) continue
        indices.push(a, c, b, b, c, d)
      }
      let badW = 0
      for (const v of verts) { const s = v.w.reduce((a, b) => a + b, 0); if (Math.abs(s - 1) > 0.01) badW++ }

      const mesh = {
        part: def.id, width: w, height: h, cell: CELL, anchor: def.anchor, blend: def.blend,
        chain, bones: chain.map((p, i) => ({ name: i === 0 ? 'anchor' : `b${i - 1}`, pivot: p })),
        vertices: verts, indices,
      }
      fs.writeFileSync(path.join(OUT, `${name}-${def.id}.json`), JSON.stringify(mesh))
      manifest.parts.push({
        id: def.id, tex: `${name}-${def.id}.png`, mesh: `${name}-${def.id}.json`,
        bones: nBones, vertices: verts.length, triangles: indices.length / 3, chain,
      })

      // ---- 部件贴图
      const part = Buffer.from(data)
      for (let i = 0; i < w * h; i++) part[i * 4 + 3] = mask[i]
      await sharp(bleed(part, w, h, 4), { raw: { width: w, height: h, channels: 4 } })
        .png().toFile(path.join(OUT, `${name}-${def.id}.png`))

      console.log(`${name}/${def.id}: ${verts.length} verts, ${indices.length / 3} tris, bones=${nBones}, badW=${badW}`)

      // ---- 调试预览：权重着色 + 骨骼 + 顶点
      const S = 4, PW = w * S, PH = h * S
      const big = await sharp(path.join(SRC, name + '.png')).ensureAlpha().resize(PW, PH, { kernel: 'nearest' }).raw().toBuffer()
      const bg = Buffer.alloc(PW * PH * 4)
      for (let i = 0; i < PW * PH; i++) { bg[i * 4] = 247; bg[i * 4 + 1] = 241; bg[i * 4 + 2] = 231; bg[i * 4 + 3] = 255 }
      const COL = [[150, 150, 150], [230, 60, 60], [60, 160, 60], [70, 110, 230], [200, 120, 220], [240, 170, 40]]
      for (let i = 0; i < w * h; i++) {
        if (mask[i] < 40) continue
        const wt = weightsAt(i % w, (i / w) | 0)
        let r = 0, g = 0, b = 0
        for (let k = 0; k < wt.length; k++) { r += COL[k % COL.length][0] * wt[k]; g += COL[k % COL.length][1] * wt[k]; b += COL[k % COL.length][2] * wt[k] }
        const a = big[i * 4 + 3] / 255
        const src = [r, g, b]
        for (let c = 0; c < 3; c++) {
          const base2 = Math.round(bg[((Math.floor(i / w) * S) * PW + (i % w) * S) * 4 + c] * (1 - a) + big[i * 4 + c] * a)
          const mixed = Math.round(base2 * 0.4 + src[c] * 0.6)
          for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
            const j = ((Math.floor(i / w) * S + sy) * PW + (i % w) * S + sx) * 4
            bg[j + c] = mixed
          }
        }
      }
      const svg = []
      for (const v of verts) svg.push(`<circle cx="${v.x * S}" cy="${v.y * S}" r="${S * 0.5}" fill="#000" opacity="0.4"/>`)
      for (let i = 0; i < chain.length - 1; i++) {
        svg.push(`<line x1="${chain[i][0] * S}" y1="${chain[i][1] * S}" x2="${chain[i + 1][0] * S}" y2="${chain[i + 1][1] * S}" stroke="#fff" stroke-width="5"/>`)
        svg.push(`<line x1="${chain[i][0] * S}" y1="${chain[i][1] * S}" x2="${chain[i + 1][0] * S}" y2="${chain[i + 1][1] * S}" stroke="${['#d00', '#0a0', '#06c', '#a0c', '#c80'][i % 5]}" stroke-width="2.6"/>`)
      }
      for (const p of chain) svg.push(`<circle cx="${p[0] * S}" cy="${p[1] * S}" r="${S * 2.2}" fill="#fff" stroke="#000" stroke-width="1.5"/>`)
      const ex = [Math.max(0, bx0 - 8), Math.max(0, by0 - 8), Math.min(w, bx1 + 8) - Math.max(0, bx0 - 8), Math.min(h, by1 + 8) - Math.max(0, by0 - 8)]
      await sharp(bg, { raw: { width: PW, height: PH, channels: 4 } })
        .extract({ left: ex[0] * S, top: ex[1] * S, width: ex[2] * S, height: ex[3] * S })
        .composite([{ input: Buffer.from(`<svg width="${ex[2] * S}" height="${ex[3] * S}"><g transform="translate(${-ex[0] * S},${-ex[1] * S})">${svg.join('')}</g></svg>`) }])
        .png().toFile(path.join(DBG, `${name}-${def.id}.png`))
    }

    // ---- under：从身体像素多轮膨胀填充到部件区
    const filled = Buffer.alloc(w * h)
    const acc = Buffer.alloc(w * h * 3)
    const anyMask = (i) => masks.some(m => m[i] > 0)
    for (let i = 0; i < w * h; i++) {
      if (data[i * 4 + 3] > 210 && !anyMask(i)) {
        filled[i] = 1; acc[i * 3] = data[i * 4]; acc[i * 3 + 1] = data[i * 4 + 1]; acc[i * 3 + 2] = data[i * 4 + 2]
      }
    }
    for (let pass = 0; pass < 160; pass++) {
      const snap = Buffer.from(filled), snapAcc = Buffer.from(acc)
      let changed = 0
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x
        if (snap[i]) continue
        let r = 0, g = 0, b = 0, n = 0
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
          const j = ny * w + nx
          if (snap[j]) { r += snapAcc[j * 3]; g += snapAcc[j * 3 + 1]; b += snapAcc[j * 3 + 2]; n++ }
        }
        if (n) { acc[i * 3] = r / n; acc[i * 3 + 1] = g / n; acc[i * 3 + 2] = b / n; filled[i] = 1; changed++ }
      }
      if (!changed) break
    }
    // under 的覆盖范围：整个部件掩码（含抗锯齿边缘带），否则部件移开后边缘会露出一圈背景。
    // 但只覆盖角色轮廓「内部」的像素 —— 部件贴在裙身/身体上的那一侧要露出布料；
    // 部件本身构成角色外轮廓的那一侧必须保持透明，否则静止时手臂外缘会多出一圈浅色描边。
    //
    // underBody：部件（头、手、尾巴）有一部分是悬在身体之外的，移开后那里应该露出背景而不是身体。
    // 这时用「去掉该部件后的轮廓」向外膨胀 N 像素，只允许 under 覆盖紧贴身体的那一圈。
    // （不能用闭运算：凹口比 2N 宽时闭运算会把膨胀全部抵消掉。）
    const sil = Buffer.alloc(w * h)
    for (let i = 0; i < w * h; i++) sil[i] = data[i * 4 + 3] > 8 ? 1 : 0
    const inner = erode(sil, w, h, 4)
    const allowed = Buffer.alloc(w * h)
    for (const [k, def] of cast.parts.entries()) {
      const m = masks[k]
      let ok = inner
      if (def.underBody) {
        // 基准轮廓必须先剔除部件自身（含抗锯齿边缘），否则膨胀会沿着部件边缘铺一圈 under
        const self = dilate(Buffer.from(m, (v) => (v > 0 ? 1 : 0)), w, h, 2)
        const base = Buffer.alloc(w * h)
        for (let i = 0; i < w * h; i++) base[i] = sil[i] && !self[i] ? 1 : 0
        ok = dilate(base, w, h, def.underBody)
      }
      for (let i = 0; i < w * h; i++) if (m[i] > 0 && ok[i]) allowed[i] = 1
    }
    let underPx = 0
    for (let i = 0; i < w * h; i++) {
      if (!allowed[i] || !filled[i]) continue
      under[i * 4] = Math.round(acc[i * 3]); under[i * 4 + 1] = Math.round(acc[i * 3 + 1])
      under[i * 4 + 2] = Math.round(acc[i * 3 + 2]); under[i * 4 + 3] = 255
      underPx++
    }

    // ---- body 挖空
    for (let i = 0; i < w * h; i++) {
      for (const m of masks) if (m[i] > 0) { base[i * 4 + 3] = 0; break }
    }
    await sharp(bleed(base, w, h, 3), { raw: { width: w, height: h, channels: 4 } })
      .png().toFile(path.join(OUT, `${name}-body.png`))

    const soft = await sharp(under, { raw: { width: w, height: h, channels: 4 } }).blur(1.8).raw().toBuffer()
    for (let i = 0; i < w * h; i++) soft[i * 4 + 3] = under[i * 4 + 3]
    await sharp(bleed(soft, w, h, 3), { raw: { width: w, height: h, channels: 4 } })
      .png().toFile(path.join(OUT, `${name}-under.png`))

    fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(manifest, null, 2))

    // ---- 1:1 校验
    const cream = [247, 241, 231]
    const flat = (buf) => {
      const o = Buffer.alloc(w * h * 3)
      for (let i = 0; i < w * h; i++) {
        const a = buf[i * 4 + 3] / 255
        for (let c = 0; c < 3; c++) o[i * 3 + c] = Math.round(cream[c] * (1 - a) + buf[i * 4 + c] * a)
      }
      return o
    }
    const layers = [{ input: path.join(OUT, `${name}-under.png`), left: 0, top: 0 }, { input: path.join(OUT, `${name}-body.png`), left: 0, top: 0 }]
      .concat(cast.parts.map(p => ({ input: path.join(OUT, `${name}-${p.id}.png`), left: 0, top: 0 })))
    const merged = await sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(layers).ensureAlpha().raw().toBuffer()
    const A = flat(data), B = flat(merged)
    let diff = 0, max = 0
    for (let i = 0; i < w * h * 3; i++) { const d = Math.abs(A[i] - B[i]); if (d > 6) diff++; max = Math.max(max, d) }
    console.log(`  ${name}: underPx=${underPx}  1:1 diff=${diff}/${w * h * 3} (${(diff / (w * h * 3) * 100).toFixed(3)}%) maxDelta=${max}`)
  }
})().catch(e => { console.error(e); process.exit(1) })
