/**
 * 读中心线：对指定角色的指定区域做颜色判据分割，逐行输出 [y, xmin, xmax, 中心x, 宽度]
 * 用法：node probe.js <name> <x0> <y0> <x1> <y1> <mode>
 *   mode: skin | any（any = 只要 alpha>40）
 */
const sharp = require('sharp')
const path = require('path')
const SRC = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast'

const [name, x0s, y0s, x1s, y1s, mode = 'skin'] = process.argv.slice(2)
const X0 = +x0s, Y0 = +y0s, X1 = +x1s, Y1 = +y1s

function isSkin(r, g, b) {
  const warm = r - b
  const sat = (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(1, Math.max(r, g, b))
  return warm > 26 && sat > 0.13 && r > 150
}

;(async () => {
  const { data, info } = await sharp(path.join(SRC, name + '.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const W = info.width, H = info.height
  const rows = []
  for (let y = Y0; y < Y1; y++) {
    let mn = Infinity, mx = -Infinity, sum = 0, n = 0
    for (let x = X0; x < X1; x++) {
      const i = (y * W + x) * 4
      if (data[i + 3] < 40) continue
      if (mode === 'skin' && !isSkin(data[i], data[i + 1], data[i + 2])) continue
      mn = Math.min(mn, x); mx = Math.max(mx, x); sum += x; n++
    }
    if (n) rows.push({ y, mn, mx, c: +(sum / n).toFixed(1), w: mx - mn + 1, n })
  }
  console.log(`${name} ${mode} region [${X0},${Y0}]-[${X1},${Y1}]  W=${W} H=${H}`)
  console.log('y    xmin xmax  cx     w   n')
  for (const r of rows) console.log(`${String(r.y).padStart(4)} ${String(r.mn).padStart(4)} ${String(r.mx).padStart(4)} ${String(r.c).padStart(6)} ${String(r.w).padStart(3)} ${String(r.n).padStart(4)}`)
})()
