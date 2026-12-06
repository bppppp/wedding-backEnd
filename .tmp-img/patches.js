const sharp = require('sharp')
const path = require('path')
const fs = require('fs')

const src = 'D:/weddingCode/第三版-完整稿/01-迎宾剧场.png'
const out = 'D:/weddingCode/wedding-backEnd/.tmp-img/crops'
const s = 852 / 390

// 角色包围盒（390x844 逻辑坐标），生成同尺寸柔焦补丁，用来盖住底图里的静态角色
const boxes = {
  groom: [108, 360, 192, 625],
  bride: [178, 350, 275, 625],
  cat: [38, 475, 122, 618],
  dog: [265, 470, 362, 620],
}

;(async () => {
  for (const [name, [x1, y1, x2, y2]] of Object.entries(boxes)) {
    const left = Math.round(x1 * s)
    const top = Math.round(y1 * s)
    const width = Math.round((x2 - x1) * s)
    const height = Math.round((y2 - y1) * s)
    await sharp(src)
      .extract({ left, top, width, height })
      .blur(18)
      .png()
      .toFile(path.join(out, `patch-${name}.png`))
    console.log('patch', name, width, height)
  }
})()
