import * as THREE from 'three'

export type CharacterKind = 'groom' | 'bride'

/** 角色的可动骨架引用：所有动画只操作这些 Group，不重建几何体 */
export interface CharacterRig {
  kind: CharacterKind
  root: THREE.Group
  body: THREE.Group
  head: THREE.Group
  eyes: THREE.Group
  eyeL: THREE.Group
  eyeR: THREE.Group
  pupilL: THREE.Group
  pupilR: THREE.Group
  armWave: THREE.Group
  armRest: THREE.Group
}

const C = {
  skinGroom: 0xf2d2bb,
  skinBride: 0xf8ddca,
  hair: 0x3b2822,
  hairSoft: 0x50362b,
  suit: 0x2d3d37,
  suitDark: 0x22302b,
  gold: 0xc9a06b,
  dress: 0xf7efe3,
  dressShade: 0xe9dac8,
  blush: 0xdf8f88,
  eye: 0x2a201c,
  white: 0xfffaf4,
  leaf: 0x5c7a58,
  pink: 0xe7b0ad,
}

function std(color: number, roughness = 0.62, metalness = 0.03): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

function add(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: [number, number, number],
  scale?: [number, number, number],
): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material)
  m.position.set(...position)
  if (scale) m.scale.set(...scale)
  parent.add(m)
  return m
}

const sphere = (r: number, w = 24, h = 16) => new THREE.SphereGeometry(r, w, h)

/** 眼睛：眼白 + 可位移的瞳孔组（视线跟随）+ 可压缩的整组（眨眼） */
function makeEye(parent: THREE.Group, x: number, skin: THREE.Material) {
  const group = new THREE.Group()
  group.position.set(x, 0.03, 0.445)
  parent.add(group)

  add(group, sphere(0.074, 20, 14), std(C.white, 0.35), [0, 0, 0], [1, 1.16, 0.55])

  const pupil = new THREE.Group()
  pupil.position.set(0, 0, 0.048)
  group.add(pupil)
  add(pupil, sphere(0.056, 16, 12), std(C.eye, 0.28), [0, 0, 0], [1, 1.08, 0.62])
  add(
    pupil,
    sphere(0.017, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    [-0.017, 0.022, 0.043],
  )
  // 上眼睑（闭眼时随 group.scale.y 一起压扁，避免眼白露馅）
  add(group, sphere(0.086, 16, 10), skin, [0, 0.066, -0.012], [1.02, 0.42, 0.6])
  return { group, pupil }
}

function makeHead(parent: THREE.Group, kind: CharacterKind): CharacterRig['head'] {
  const skinMat = std(kind === 'groom' ? C.skinGroom : C.skinBride, 0.72)
  const hairMat = std(C.hair, 0.66)
  const browMat = std(C.hairSoft, 0.7)
  const head = new THREE.Group()
  head.position.set(0, 1.92, 0)
  parent.add(head)

  add(head, sphere(0.5, 32, 24), skinMat, [0, 0, 0], [1, 1.05, 0.94])
  // 耳
  for (const s of [-1, 1]) {
    add(head, sphere(0.09, 14, 10), skinMat, [s * 0.49, -0.03, 0], [0.7, 1, 0.65])
  }

  const eyes = new THREE.Group()
  head.add(eyes)
  const left = makeEye(eyes, -0.175, skinMat)
  const right = makeEye(eyes, 0.175, skinMat)

  // 眉毛
  for (const s of [-1, 1]) {
    const brow = add(head, sphere(0.1, 14, 8), browMat, [s * 0.18, 0.175, 0.435], [1, 0.13, 0.36])
    brow.rotation.z = s * 0.06
  }
  // 鼻 / 微笑嘴
  add(head, sphere(0.045, 12, 10), skinMat, [0, -0.055, 0.49], [1, 0.8, 0.7])
  const mouth = add(
    head,
    new THREE.TorusGeometry(0.075, 0.014, 6, 18, Math.PI),
    std(0x9c5f55, 0.7),
    [0, -0.175, 0.475],
  )
  mouth.rotation.z = Math.PI
  // 腮红
  const blushMat = new THREE.MeshBasicMaterial({
    color: C.blush,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  })
  for (const s of [-1, 1]) {
    const b = add(head, new THREE.CircleGeometry(0.082, 16), blushMat, [s * 0.3, -0.09, 0.405])
    b.rotation.y = s * 0.35
  }

  if (kind === 'groom') {
    // 发顶壳：下边缘落在额头上方（y≈0.22）形成自然发际线，不会再横穿脸中部
    add(
      head,
      new THREE.SphereGeometry(0.518, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.375),
      hairMat,
      [0, 0.02, -0.02],
      [1, 1.04, 0.94],
    )
    for (const [x, y, rot] of [
      [-0.21, 0.33, -0.34],
      [0.1, 0.36, 0.24],
    ] as const) {
      const fringe = add(head, sphere(0.17, 16, 12), hairMat, [x, y, 0.3], [1.1, 0.42, 0.6])
      fringe.rotation.z = rot
    }
    for (const s of [-1, 1]) {
      add(head, sphere(0.1, 12, 10), hairMat, [s * 0.47, 0.15, 0.02], [0.55, 1, 0.7])
    }
  } else {
    // 后脑与长发；发顶壳同样把发际线控制在额头上方
    add(
      head,
      new THREE.SphereGeometry(0.518, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.375),
      hairMat,
      [0, 0.02, -0.02],
      [1, 1.04, 0.94],
    )
    add(head, sphere(0.52, 28, 20), hairMat, [0, -0.14, -0.17], [1.02, 1.14, 0.76])
    for (const s of [-1, 1]) {
      add(
        head,
        new THREE.CapsuleGeometry(0.12, 0.62, 4, 12),
        hairMat,
        [s * 0.45, -0.24, 0.015],
        [1, 1, 0.85],
      )
    }
    // 盘发 + 围绕发髻的珍珠花冠（不落到额前，避免像额头上长痘）
    add(head, sphere(0.16, 16, 12), std(C.hairSoft, 0.6), [0, 0.48, -0.2])
    const pearl = std(0xfff6e8, 0.25, 0.25)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      add(head, sphere(0.04, 10, 8), pearl, [Math.cos(a) * 0.19, 0.5, Math.sin(a) * 0.19 - 0.2])
    }
  }

  // 把瞳孔/眨眼引用挂到 head 上，供舞台层读取
  head.userData.eyes = eyes
  head.userData.eyeL = left.group
  head.userData.eyeR = right.group
  head.userData.pupilL = left.pupil
  head.userData.pupilR = right.pupil
  return head
}

function makeArm(
  parent: THREE.Group,
  side: 'L' | 'R',
  cloth: THREE.Material,
  skin: THREE.Material,
): THREE.Group {
  const g = new THREE.Group()
  g.position.set(side === 'L' ? -0.35 : 0.35, 1.32, 0)
  g.rotation.z = side === 'L' ? 0.3 : -0.3
  parent.add(g)
  add(g, new THREE.CapsuleGeometry(0.092, 0.42, 4, 12), cloth, [0, -0.26, 0])
  add(g, new THREE.CylinderGeometry(0.105, 0.105, 0.08, 12), cloth, [0, -0.47, 0])
  add(g, sphere(0.108, 14, 12), skin, [0, -0.56, 0])
  return g
}

function makeBouquet(parent: THREE.Group) {
  const b = new THREE.Group()
  b.position.set(-0.44, 0.8, 0.22)
  parent.add(b)
  const colors = [0xf3d3cf, 0xffffff, 0xe7b0ad, 0xf6e6cf, 0xffffff]
  colors.forEach((c, i) => {
    const a = (i / colors.length) * Math.PI * 2
    add(b, sphere(0.105, 14, 10), std(c, 0.75), [Math.cos(a) * 0.13, Math.sin(a) * 0.1, 0], [1, 1, 0.8])
  })
  add(b, sphere(0.1, 14, 10), std(0xfff3e2, 0.7), [0, 0, 0.06])
  for (let i = 0; i < 4; i++) {
    const leaf = add(b, sphere(0.075, 12, 8), std(C.leaf, 0.8), [(i - 1.5) * 0.08, -0.14, -0.02], [1, 0.5, 0.6])
    leaf.rotation.z = (i - 1.5) * 0.25
  }
}

function makeBody(parent: THREE.Group, kind: CharacterKind) {
  const clothMat = std(kind === 'groom' ? C.suit : C.dress, kind === 'groom' ? 0.68 : 0.82)
  const skinMat = std(kind === 'groom' ? C.skinGroom : C.skinBride, 0.72)
  const goldMat = std(C.gold, 0.35, 0.45)

  if (kind === 'groom') {
    add(parent, new THREE.CylinderGeometry(0.3, 0.36, 0.82, 24), clothMat, [0, 0.98, 0])
    for (const s of [-1, 1]) {
      add(parent, sphere(0.16, 14, 12), clothMat, [s * 0.31, 1.33, 0])
      add(parent, new THREE.CapsuleGeometry(0.12, 0.3, 4, 12), std(C.suitDark, 0.75), [s * 0.16, 0.42, 0])
      add(parent, sphere(0.14, 14, 10), std(0x23201e, 0.5), [s * 0.16, 0.12, 0.07], [1, 0.5, 1.35])
    }
    // 衬衫领口 + 翻领 + 领结 + 纽扣
    add(parent, new THREE.BoxGeometry(0.15, 0.34, 0.05), std(C.white, 0.8), [0, 1.22, 0.3])
    for (const s of [-1, 1]) {
      const lapel = add(parent, new THREE.BoxGeometry(0.1, 0.24, 0.045), std(C.white, 0.8), [s * 0.085, 1.31, 0.32])
      lapel.rotation.z = s * 0.5
    }
    for (const s of [-1, 1]) {
      add(parent, sphere(0.075, 12, 10), goldMat, [s * 0.075, 1.35, 0.35], [1, 0.62, 0.45])
    }
    add(parent, sphere(0.038, 10, 8), goldMat, [0, 1.35, 0.36])
    for (const y of [1.05, 0.88]) add(parent, sphere(0.026, 8, 8), goldMat, [0, y, 0.35])
  } else {
    add(parent, new THREE.CylinderGeometry(0.25, 0.29, 0.58, 24), clothMat, [0, 1.12, 0])
    for (const s of [-1, 1]) add(parent, sphere(0.13, 14, 12), clothMat, [s * 0.26, 1.39, 0])
    // LatheGeometry 要求轮廓点按 y 递增排列，否则法线朝内、只渲染出裙子内壁
    const profile = [
      new THREE.Vector2(0.64, -0.79),
      new THREE.Vector2(0.66, -0.76),
      new THREE.Vector2(0.62, -0.6),
      new THREE.Vector2(0.51, -0.38),
      new THREE.Vector2(0.39, -0.15),
      new THREE.Vector2(0.29, 0),
    ]
    const skirtMat = std(C.dress, 0.86)
    skirtMat.side = THREE.DoubleSide
    add(parent, new THREE.LatheGeometry(profile, 32), skirtMat, [0, 0.86, 0])
    add(parent, new THREE.TorusGeometry(0.29, 0.024, 8, 24), goldMat, [0, 0.87, 0]).rotation.x =
      Math.PI / 2
    makeBouquet(parent)
  }

  const armL = makeArm(parent, 'L', clothMat, skinMat)
  const armR = makeArm(parent, 'R', clothMat, skinMat)
  return { armWave: armR, armRest: armL }
}

/** 生成一个完整角色；所有子网格打上 character 标记，供射线拾取回溯 */
export function createCharacter(kind: CharacterKind): CharacterRig {
  const root = new THREE.Group()
  root.position.x = kind === 'groom' ? -0.8 : 0.8

  const body = new THREE.Group()
  root.add(body)

  const head = makeHead(body, kind)
  const { armWave, armRest } = makeBody(body, kind)

  root.traverse((obj) => {
    obj.userData.character = kind
  })

  return {
    kind,
    root,
    body,
    head,
    eyes: head.userData.eyes as THREE.Group,
    eyeL: head.userData.eyeL as THREE.Group,
    eyeR: head.userData.eyeR as THREE.Group,
    pupilL: head.userData.pupilL as THREE.Group,
    pupilR: head.userData.pupilR as THREE.Group,
    armWave,
    armRest,
  }
}
