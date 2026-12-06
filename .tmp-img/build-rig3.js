/**
 * v3 骨骼素材：彻底消灭虚影的架构级修复
 *
 * 旧方案 body = 完整贴片（含静态手臂/头/尾），部件叠在上面 + 取色补丁去盖静态部件
 *   -> 部件一转走就露出 body 里的静态副本；补丁颜色不真实、淡入淡出时半透明；头/尾无补丁
 *   -> 必然出现"两条手臂 / 两个头"和色块虚影，待机时也在持续重影
 *
 * 新方案 body 与部件 alpha 互补（互斥、无重叠）：
 *   part : 可动区域内 alpha = 原图 alpha，其余为 0
 *   body : 可动区域内 alpha = 0，其余为原图 alpha
 *   => 静止时 body + 所有部件原位叠加，逐像素严格 = 原图（1:1）
 *   => 部件转走后，原位露出的是真实底图（角色抬起手臂后本来就该看到背景），不再有任何补丁/重影
 *
 * keep 带：靠近关节的一侧留 10~14px 不挖，作为"上臂末端 / 颈部 / 尾根"永远不动，
 *          部件从该边界长出并绕它旋转，杜绝关节处断裂露缝。
 * 不再生成任何 *-patch.png。
 */
const sharp = require('sharp')
const fs = require('fs')
const path = require('path')

const SRC = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'
const OUT = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/rig'

// 只清理本脚本产出的 png，保留手工资源 thumb-hand.png / thumb-hand.svg
for (const f of fs.readdirSync(OUT)) {
  if (f.endsWith('.png') && f !== 'thumb-hand.png') fs.unlinkSync(path.join(OUT, f))
}

const RIG = {
  groom: { w: 184, h: 579, parts: [
    { id: 'fore', type: 'rect', rect: [138, 270, 184, 372], keep: { side: 'top', px: 10 } },
  ] },
  bride: { w: 212, h: 601, parts: [
    { id: 'fore', type: 'rect', rect: [150, 296, 190, 382], keep: { side: 'top', px: 10 } },
  ] },
  cat: { w: 184, h: 312, parts: [
    { id: 'head', type: 'rect', rect: [48, 48, 174, 166], keep: { side: 'bottom', px: 14 } },
    { id: 'tail', type: 'rect', rect: [0, 230, 102, 292], keep: { side: 'right', px: 14 } },
    { id: 'paw',  type: 'poly',
      poly: [[112, 158], [150, 158], [156, 250], [158, 288], [116, 288], [110, 240], [110, 190]],
      keep: { side: 'top', px: 14 } },
  ] },
  dog: { w: 212, h: 328, parts: [
    { id: 'head', type: 'rect', rect: [0, 18, 154, 154], keep: { side: 'bottom', px: 14 } },
    { id: 'tail', type: 'rect', rect: [170, 238, 212, 304], keep: { side: 'left', px: 14 } },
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

function shapeAt(def, x, y) {
  return def.type === 'rect' ? inRect(x, y, def.rect) : inPoly(x, y, def.poly)
}

function bounds(def) {
  if (def.type === 'rect') return def.rect
  const xs = def.poly.map(p => p[0]), ys = def.poly.map(p => p[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

/** keep 带：关节侧不挖，body 保留；部件在 keep 带内 alpha=0，二者严格互补 */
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

/** RGB alpha-bleed：只给透明像素填邻域颜色，不改 alpha，避免缩放/旋转插值出黑边 */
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

;(async () => {
  for (const [name, rig] of Object.entries(RIG)) {
    const { w, h } = rig
    const origPath = path.join(SRC, name + '.png')
    const { data } = await sharp(origPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const base = Buffer.from(data)
    const masks = []

    for (const def of rig.parts) {
      const mask = Buffer.alloc(w * h)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x
        mask[i] = shapeAt(def, x, y) && !inKeep(def, x, y) ? data[i * 4 + 3] : 0
      }
      masks.push(mask)

      const part = Buffer.from(data)
      for (let i = 0; i < w * h; i++) part[i * 4 + 3] = mask[i]
      await sharp(bleed(part, w, h), { raw: { width: w, height: h, channels: 4 } })
        .png().toFile(path.join(OUT, `${name}-${def.id}.png`))
    }

    // body 挖掉所有可动区域（keep 带保留）
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x
      for (const m of masks) if (m[i] > 0) { base[i * 4 + 3] = 0; break }
    }
    await sharp(bleed(base, w, h), { raw: { width: w, height: h, channels: 4 } })
      .png().toFile(path.join(OUT, `${name}-body.png`))
    console.log(name, '=>', rig.parts.map(p => p.id).join(', '))
  }

  // 1:1 还原校验：合成到米白底后逐像素比对（严格口径）
  const cream = [247, 241, 231]
  async function flatten(buf, w, h) {
    const out = Buffer.alloc(w * h * 3)
    for (let i = 0; i < w * h; i++) {
      const a = buf[i * 4 + 3] / 255
      for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(cream[c] * (1 - a) + buf[i * 4 + c] * a)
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
    for (let i = 0; i < w * h * 3; i++) { const d = Math.abs(A[i] - B[i]); if (d > 6) diff++; max = Math.max(max, d) }
    console.log(`1:1 visual ${name}: diff=${diff}/${w * h * 3} (${(diff / (w * h * 3) * 100).toFixed(3)}%) maxDelta=${max}`)
  }
})().catch(e => { console.error(e); process.exit(1) })
