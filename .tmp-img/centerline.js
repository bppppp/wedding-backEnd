/**
 * 读部件中心线：对给定角色的给定部件掩码，沿主轴分 N 段输出每段的中心与宽度，
 * 用来手工确定关节坐标。
 * node centerline.js <name> <part> [N]
 */
const sharp = require('sharp')
const fs = require('fs')
const path = require('path')

const SRC = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'
const [name, part, ns = '14'] = process.argv.slice(2)
const N = +ns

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

// 与 build-skin.js 一致的 poly 定义（只取 poly + crit，不做连通域）
const DEF = {
  'bride/arm': { crit: 'skin', poly: [[104, 200], [150, 196], [156, 232], [160, 262], [166, 290], [174, 312], [182, 332], [190, 348], [190, 368], [184, 378], [170, 382], [158, 376], [150, 360], [146, 340], [140, 318], [132, 296], [124, 272], [116, 248], [108, 226], [102, 212]] },
  'groom/arm': { crit: null, poly: [[144, 184], [166, 184], [172, 214], [176, 250], [180, 286], [183, 318], [184, 344], [180, 362], [170, 372], [158, 370], [151, 356], [150, 336], [149, 312], [148, 282], [146, 250], [144, 218], [142, 198]] },
  'cat/paw': { crit: null, poly: [[108, 158], [152, 158], [158, 250], [160, 292], [114, 292], [108, 240], [106, 190]] },
  'cat/tail': { crit: null, poly: [[0, 226], [104, 226], [106, 296], [0, 296]] },
  'dog/tail': { crit: null, poly: [[166, 234], [212, 234], [212, 308], [166, 308]] },
  'dog/head': { crit: null, poly: [[0, 14], [158, 14], [160, 158], [0, 158]] },
  'cat/head': { crit: null, poly: [[46, 42], [176, 42], [178, 170], [46, 170]] },
}

;(async () => {
  const def = DEF[`${name}/${part}`]
  if (!def) { console.error('no def'); process.exit(1) }
  const { data, info } = await sharp(path.join(SRC, name + '.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const W = info.width, H = info.height
  const px = []
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!inPoly(x, y, def.poly)) continue
    const i = (y * W + x) * 4
    if (data[i + 3] < 40) continue
    if (def.crit === 'skin' && !isSkin(data[i], data[i + 1], data[i + 2])) continue
    px.push([x, y])
  }
  let mx = 0, my = 0
  for (const p of px) { mx += p[0]; my += p[1] }
  mx /= px.length; my /= px.length
  let sxx = 0, syy = 0, sxy = 0
  for (const p of px) { const dx = p[0] - mx, dy = p[1] - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy)
  const ax = Math.cos(ang), ay = Math.sin(ang)
  let tmin = Infinity, tmax = -Infinity
  for (const p of px) { const t = (p[0] - mx) * ax + (p[1] - my) * ay; tmin = Math.min(tmin, t); tmax = Math.max(tmax, t) }
  console.log(`${name}/${part}  px=${px.length}  centroid=(${mx.toFixed(1)},${my.toFixed(1)})  axisAngle=${(ang * 180 / Math.PI).toFixed(1)}deg  t=[${tmin.toFixed(1)},${tmax.toFixed(1)}]`)
  console.log(' seg   t      cx     cy    xmin  xmax  ymin  ymax   n')
  for (let k = 0; k < N; k++) {
    const a = tmin + (tmax - tmin) * k / N, b = tmin + (tmax - tmin) * (k + 1) / N
    const seg = px.filter(p => { const t = (p[0] - mx) * ax + (p[1] - my) * ay; return t >= a && t < b })
    if (!seg.length) { console.log(String(k).padStart(4), '  (empty)'); continue }
    let cx = 0, cy = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9
    for (const p of seg) { cx += p[0]; cy += p[1]; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]) }
    console.log(String(k).padStart(4), ((a + b) / 2).toFixed(1).padStart(7), (cx / seg.length).toFixed(1).padStart(7), (cy / seg.length).toFixed(1).padStart(7),
      String(x0).padStart(5), String(x1).padStart(5), String(y0).padStart(5), String(y1).padStart(5), String(seg.length).padStart(6))
  }
})()
