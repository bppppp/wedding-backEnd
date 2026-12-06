const sharp = require('sharp')
const path = require('path')
const fs = require('fs')

const SRC = 'D:/weddingCode/第三版-完整稿'
const TMP = 'D:/weddingCode/wedding-backEnd/.tmp-img'
const DEST = 'D:/weddingCode/wedding-backEnd/wedding/public/cover'
fs.mkdirSync(path.join(DEST, 'cast'), { recursive: true })
fs.mkdirSync(path.join(DEST, 'ref'), { recursive: true })

const matting = {
  cat: 'processed_image_1439661065-ProcessImageAsync-48e11742903f309a11c0bc02cee8d0b3t_1.png',
  groom: 'processed_image_1439661065-ProcessImageAsync-f5e0c656ba44d795b0aa0f96eeb4ef8ct_1.png',
  bride: 'processed_image_1439661065-ProcessImageAsync-bfc413b611712bbec18d5e4900672658t_1.png',
  dog: 'processed_image_1439661065-ProcessImageAsync-dc12ec924f218d47ff48adf12433a166t_1.png',
}
const refs = [
  'e415e08b74c640ba21bf90ad99bd7abe.jpg',
  'a83b04607facd260808a59cb29dbb5b0.jpg',
  '155323702f260ae79d1c9b4ae2dd142a.jpg',
  'fc04805322e50591ac1e330333dcb217.jpg',
]

// 保留最大连通前景，去掉抠图带进来的孤立邻景碎片
async function keepLargestForeground(input, output) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const w = info.width
  const h = info.height
  const n = w * h
  const fg = new Uint8Array(n)
  for (let i = 0; i < n; i++) fg[i] = data[i * 4 + 3] > 12 ? 1 : 0

  const visited = new Uint8Array(n)
  const queue = new Int32Array(n)
  let best = null
  let bestSize = 0
  for (let start = 0; start < n; start++) {
    if (!fg[start] || visited[start]) continue
    let head = 0
    let tail = 0
    queue[tail++] = start
    visited[start] = 1
    const cells = []
    while (head < tail) {
      const p = queue[head++]
      cells.push(p)
      const x = p % w
      const y = (p / w) | 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
          const q = ny * w + nx
          if (fg[q] && !visited[q]) {
            visited[q] = 1
            queue[tail++] = q
          }
        }
      }
    }
    if (cells.length > bestSize) {
      bestSize = cells.length
      best = cells
    }
  }
  const keep = new Uint8Array(n)
  if (best) for (const p of best) keep[p] = 1
  let removed = 0
  for (let i = 0; i < n; i++) {
    if (!keep[i] && data[i * 4 + 3] !== 0) {
      data[i * 4 + 3] = 0
      removed++
    }
  }
  await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toFile(output)
  console.log('clean', path.basename(output), `${w}x${h}`, 'removed px', removed)
}

;(async () => {
  // 背景：设计稿原图，转 webp 控制体积
  await sharp(path.join(SRC, '01-迎宾剧场.png'))
    .webp({ quality: 92 })
    .toFile(path.join(DEST, 'bg.webp'))
  console.log('bg.webp', (fs.statSync(path.join(DEST, 'bg.webp')).size / 1024).toFixed(0) + 'KB')

  // 4 个透明角色贴片
  for (const [name, f] of Object.entries(matting)) {
    await keepLargestForeground(path.join(TMP, f), path.join(DEST, 'cast', `${name}.png`))
  }

  // 柔焦补丁：角色做大动作时淡入，盖住底图静态角色
  const design = path.join(SRC, '01-迎宾剧场.png')
  const s = 852 / 390
  const boxes = {
    groom: [108, 360, 192, 625],
    bride: [178, 350, 275, 625],
    cat: [38, 475, 122, 618],
    dog: [265, 470, 362, 620],
  }
  for (const [name, [x1, y1, x2, y2]] of Object.entries(boxes)) {
    const left = Math.round(x1 * s)
    const top = Math.round(y1 * s)
    const width = Math.round((x2 - x1) * s)
    const height = Math.round((y2 - y1) * s)
    const crop = await sharp(design).extract({ left, top, width, height }).blur(26).png().toBuffer()
    const soft = await sharp(crop)
      .composite([{ input: Buffer.from(`<svg width="${width}" height="${height}"><rect width="100%" height="100%" fill="#F7F1E7" opacity="0.22"/></svg>`), blend: 'over' }])
      .png()
      .toBuffer()
    await sharp(soft).png().toFile(path.join(DEST, 'cast', `patch-${name}.png`))
    console.log('patch', name, `${width}x${height}`)
  }

  // 形象参考三视图（用户提供的 4 张原图，压缩归档）
  for (let i = 0; i < refs.length; i++) {
    await sharp(path.join(SRC, refs[i]))
      .resize({ width: 480 })
      .webp({ quality: 82 })
      .toFile(path.join(DEST, 'ref', `view-${i + 1}.webp`))
  }
  console.log('refs done')
})()
