/**
 * L3 蒙皮数学：2D 双四元数蒙皮（DQS）
 *
 * 为什么不用线性混合蒙皮（LBS）：
 *   LBS 把各骨骼矩阵按权重线性平均，两个旋转平均后会「缩水」——
 *   肘部弯 90° 时前臂会像橡皮管一样被拉细、关节处塌陷（Candy Wrapper 效应）。
 *   DQS 在对偶四元数空间做混合再归一化，刚性变换的混合仍是刚性变换，
 *   关节弯曲时肢体粗细保持不变。
 *
 * 2D 刚体变换 p' = R(Θ)p + T 的对偶四元数：
 *   实部 r = (w, z) = (cos(Θ/2), sin(Θ/2))
 *   对偶部 d = 0.5 · (0, Tx, Ty, 0) ⊗ r
 * 混合后归一化，再还原出旋转与平移。
 */
import type { Rigid, SkinMesh, Vec2 } from './types'

/**
 * 计算链上每根骨的世界刚性变换（角色像素空间）。
 * out[0] 是锚定骨，恒为单位变换；out[k] 对应绕 chain[k-1] 旋转 angles[k-1] 的骨骼。
 */
export function chainTransforms(chain: Vec2[], angles: number[], out: Rigid[]): void {
  out[0].cos = 1
  out[0].sin = 0
  out[0].tx = 0
  out[0].ty = 0
  for (let k = 1; k < chain.length; k++) {
    const th = angles[k - 1] ?? 0
    const c = Math.cos(th)
    const s = Math.sin(th)
    const prev = out[k - 1]
    const px = chain[k - 1][0]
    const py = chain[k - 1][1]
    // 局部变换：绕 pivot 旋转 => p -> R(th)·p + (pivot - R(th)·pivot)
    const lx = px - (c * px - s * py)
    const ly = py - (s * px + c * py)
    out[k].cos = prev.cos * c - prev.sin * s
    out[k].sin = prev.sin * c + prev.cos * s
    out[k].tx = prev.cos * lx - prev.sin * ly + prev.tx
    out[k].ty = prev.sin * lx + prev.cos * ly + prev.ty
  }
}

const _qw = new Float64Array(16)
const _qz = new Float64Array(16)
const _d1 = new Float64Array(16)
const _d2 = new Float64Array(16)

/**
 * 双四元数蒙皮：把 mesh.vertices 变换到 out（每顶点 2 个 float，角色像素空间）。
 * transforms.length 必须等于顶点权重数组长度。
 */
export function skinDQS(mesh: SkinMesh, transforms: Rigid[], out: Float32Array): void {
  const nb = transforms.length
  for (let k = 0; k < nb; k++) {
    const t = transforms[k]
    const half = Math.atan2(t.sin, t.cos) / 2
    const w = Math.cos(half)
    const z = Math.sin(half)
    _qw[k] = w
    _qz[k] = z
    _d1[k] = 0.5 * (t.tx * w + t.ty * z)
    _d2[k] = 0.5 * (-t.tx * z + t.ty * w)
  }
  const verts = mesh.vertices
  const n = verts.length
  for (let i = 0; i < n; i++) {
    const v = verts[i]
    const wts = v.w
    let rw = 0
    let rz = 0
    let rd1 = 0
    let rd2 = 0
    for (let k = 0; k < nb; k++) {
      const wk = wts[k]
      if (wk === 0) continue
      rw += wk * _qw[k]
      rz += wk * _qz[k]
      rd1 += wk * _d1[k]
      rd2 += wk * _d2[k]
    }
    const len = Math.hypot(rw, rz) || 1
    rw /= len
    rz /= len
    rd1 /= len
    rd2 /= len
    const c = rw * rw - rz * rz
    const s = 2 * rw * rz
    const tx = 2 * (rd1 * rw - rd2 * rz)
    const ty = 2 * (rd1 * rz + rd2 * rw)
    out[i * 2] = v.x * c - v.y * s + tx
    out[i * 2 + 1] = v.x * s + v.y * c + ty
  }
}

/** 3x3 仿射矩阵 [a, b, c, d, e, f]：x' = a·x + c·y + e，y' = b·x + d·y + f */
export type Mat3 = [number, number, number, number, number, number]

export function mat3Identity(): Mat3 {
  return [1, 0, 0, 1, 0, 0]
}

export function mat3Mul(m: Mat3, n: Mat3): Mat3 {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ]
}

export function mat3Translate(tx: number, ty: number): Mat3 {
  return [1, 0, 0, 1, tx, ty]
}

export function mat3Scale(sx: number, sy: number): Mat3 {
  return [sx, 0, 0, sy, 0, 0]
}

export function mat3Rotate(rad: number): Mat3 {
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return [c, s, -s, c, 0, 0]
}

/** 绕 (px, py) 缩放再旋转，再平移 (tx, ty) */
export function mat3Pivot(px: number, py: number, sx: number, sy: number, rad: number, tx: number, ty: number): Mat3 {
  let m = mat3Translate(tx, ty)
  m = mat3Mul(m, mat3Translate(px, py))
  m = mat3Mul(m, mat3Rotate(rad))
  m = mat3Mul(m, mat3Scale(sx, sy))
  m = mat3Mul(m, mat3Translate(-px, -py))
  return m
}

export function mat3Apply(m: Mat3, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
}
