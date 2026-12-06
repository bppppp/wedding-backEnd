/** L3 蒙皮资产与运行时类型 */

export type Vec2 = [number, number]

/** build-skin.js 产出的部件网格 */
export interface SkinMesh {
  part: string
  width: number
  height: number
  cell: number
  anchor: number
  blend: number
  /** 骨骼链关节坐标；chain[0] 是锚定点（部件根部） */
  chain: Vec2[]
  bones: { name: string; pivot: Vec2 }[]
  vertices: { x: number; y: number; u: number; v: number; w: number[] }[]
  indices: number[]
}

export interface CastManifest {
  name: string
  width: number
  height: number
  parts: {
    id: string
    tex: string
    mesh: string
    bones: number
    vertices: number
    triangles: number
    chain: Vec2[]
  }[]
}

/** 角色根变换（作用在整只角色上：呼吸、侧身、预备下沉） */
export interface RootPose {
  x: number
  y: number
  rotation: number
  scaleX: number
  scaleY: number
}

/** 刚性变换：p' = R(angle)·p + t */
export interface Rigid {
  cos: number
  sin: number
  tx: number
  ty: number
}

export type DrawItem =
  | { kind: 'quad'; actor: SkinActor; layer: 'under' | 'body' }
  | { kind: 'part'; actor: SkinActor; part: SkinPart }
  | { kind: 'sprite'; actor: SkinActor; sprite: SkinSprite }

export interface SkinActor {
  name: string
  width: number
  height: number
  root: RootPose
  parts: SkinPart[]
  /** 角色在舞台上的位置（舞台像素，原点为舞台左上角） */
  boxX: number
  boxY: number
  boxW: number
  boxH: number
  opacity: number
}

export interface SkinPart {
  id: string
  mesh: SkinMesh
  /** 每根链骨的局部旋转角（弧度）；索引 0 对应 chain[0]→chain[1] 这根骨 */
  angles: number[]
  /** 整条链的附加平移（角色像素）。只作用在链骨上，锚定骨不动 —— 颈部/肩部会被拉伸而不是脱开 */
  offset: [number, number]
  /** 蒙皮后的顶点坐标（角色像素空间），每帧重算 */
  positions: Float32Array
  /** 部件整体不透明度：用于姿态切换时让原手退场，避免与替换精灵产生重影 */
  opacity: number
  /** 网格顶点是否需要重算 */
  dirty: boolean
  vertexCount: number
}

export interface SkinSprite {
  tex: string
  /** 贴图像素尺寸 */
  w: number
  h: number
  /** 精灵在角色像素空间中的中心点与缩放、旋转 */
  x: number
  y: number
  scale: number
  rotation: number
  opacity: number
}
