/**
 * 修正背景素材里错位的「婚礼见！」气泡与放射线
 *
 * bg-clean.webp 是 AI 重绘版背景：气泡比设计稿偏右偏下、被画面右边缘裁掉半截，
 * 放射线位置也跟着错。做法：把设计稿同一区域（水面 + 气泡 + 放射线 + 拱门纸边）
 * 整体羽化合成回素材，狗的像素按立绘 alpha 避开（运行时狗会画在背景之上）。
 */
const sharp = require('sharp')
const fs = require('fs')

const BG = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/bg-clean.webp'
const DESIGN = 'D:/weddingCode/第三版-完整稿/01-迎宾剧场.png'
const DOG = 'D:/weddingCode/wedding-backEnd/wedding/public/cover/cast/dog.png'
const BACKUP = 'D:/weddingCode/wedding-backEnd/.tmp-img/bg-clean.backup.webp'

// 设计稿里气泡 / 放射线 / 拱门纸边所在的矩形（设计稿像素）
// 左边界避开新娘礼服（设计稿里新娘占 x 389-601）
const RECT = { x0: 610, y0: 912, x1: 852, y1: 1150 }
const FEATHER = 16

;(async () => {
  if (!fs.existsSync(BACKUP)) fs.copyFileSync(BG, BACKUP)
  const bgImg = await sharp(fs.readFileSync(BACKUP)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const w = bgImg.info.width, h = bgImg.info.height
  const bg = Buffer.from(bgImg.data)
  const bgOrig = Buffer.from(bgImg.data)
  const { data: dz } = await sharp(DESIGN).ensureAlpha().raw().toBuffer({ resolveWithObject: true })

  // 狗在设计稿里的位置（与运行时 BOXES.dog 一致）
  const dogBox = { x: Math.round(0.67949 * w), y: Math.round(0.55687 * h) }
  const { data: dog, info: dogInfo } = await sharp(DOG).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const isDog = (x, y) => {
    const dx = x - dogBox.x, dy = y - dogBox.y
    if (dx < 0 || dy < 0 || dx >= dogInfo.width || dy >= dogInfo.height) return false
    return dog[(dy * dogInfo.width + dx) * 4 + 3] > 16
  }

  let comp = 0, dogFill = 0
  for (let y = RECT.y0; y < RECT.y1; y++) for (let x = RECT.x0; x < RECT.x1; x++) {
    const e = Math.min(x - RECT.x0, RECT.x1 - 1 - x, y - RECT.y0, RECT.y1 - 1 - y)
    const t = Math.min(1, e / FEATHER)
    if (t <= 0) continue
    const i = (y * w + x) * 4
    let sx = x, sy = y
    if (isDog(x, y)) {
      // 狗的位置不能直接抄设计稿（那里是狗本身）。改把素材自己左侧那块干净水面
      // （x 455-615、y 1000-1060）双线性拉伸铺满狗的轮廓 —— 平滑无条纹，运行时又被狗盖住
      const fx = Math.min(1, Math.max(0, (x - 579) / 212))
      const fy = Math.min(1, Math.max(0, (y - 1028) / 122))
      sx = 455 + fx * 160
      sy = 1000 + fy * 60
      dogFill++
    }
    const x0 = Math.floor(sx), y0 = Math.floor(sy)
    const ax = sx - x0, ay = sy - y0
    const src = isDog(x, y) ? bgOrig : dz
    const s00 = (y0 * w + x0) * 4, s10 = (y0 * w + x0 + 1) * 4
    const s01 = ((y0 + 1) * w + x0) * 4, s11 = ((y0 + 1) * w + x0 + 1) * 4
    for (let c = 0; c < 3; c++) {
      const v = src[s00 + c] * (1 - ax) * (1 - ay) + src[s10 + c] * ax * (1 - ay)
        + src[s01 + c] * (1 - ax) * ay + src[s11 + c] * ax * ay
      bg[i + c] = Math.round(bg[i + c] * (1 - t) + v * t)
    }
    bg[i + 3] = 255
    comp++
  }
  console.log('合成像素', comp, '其中狗位改填水面', dogFill)

  const buf = await sharp(bg, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 92 }).toBuffer()
  fs.writeFileSync(BG, buf)
  console.log('已写入', BG)
})().catch((e) => { console.error(e); process.exit(1) })
