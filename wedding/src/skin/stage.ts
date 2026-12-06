/**
 * L3 蒙皮舞台渲染器：单张 WebGL 画布绘制全部角色。
 *
 * 为什么用单画布而不是每个角色一张：
 *   「点狗 → 新娘摸狗头」要求新娘的手臂画在狗的上面，而 DOM 里狗在 bride 之后。
 *   单画布可以完全自控绘制顺序，跨角色的遮挡关系才正确。
 *
 * 顶点位置在 CPU 端做双四元数蒙皮（见 math.ts），画布只负责贴图。
 * 全部角色合计约 3000 顶点，CPU 蒙皮每帧开销可忽略。
 */
import { chainTransforms, mat3Apply, mat3Mul, mat3Pivot, mat3Scale, mat3Translate, skinDQS } from './math'
import type { DrawItem, Rigid, SkinActor, SkinPart, SkinSprite, SkinMesh } from './types'
import { mat3Identity, type Mat3 } from './math'

const VERT = `
attribute vec2 aPos;
attribute vec2 aUV;
uniform mat3 uM;
varying vec2 vUV;
void main() {
  vec3 p = uM * vec3(aPos, 1.0);
  gl_Position = vec4(p.xy, 0.0, 1.0);
  vUV = aUV;
}`

const FRAG = `
precision mediump float;
uniform sampler2D uTex;
uniform float uAlpha;
varying vec2 vUV;
void main() {
  vec4 c = texture2D(uTex, vUV);
  gl_FragColor = c * uAlpha;
}`

interface PartBuffers {
  pos: WebGLBuffer
  uv: WebGLBuffer
  idx: WebGLBuffer
  count: number
}

interface SpriteBuffers {
  pos: WebGLBuffer
  uv: WebGLBuffer
  idx: WebGLBuffer
}

export class SkinStage {
  readonly gl: WebGLRenderingContext
  private program: WebGLProgram
  private aPos: number
  private aUV: number
  private uM: WebGLUniformLocation
  private uTex: WebGLUniformLocation
  private uAlpha: WebGLUniformLocation
  private textures = new Map<string, WebGLTexture>()
  private partBuffers = new WeakMap<SkinPart, PartBuffers>()
  private spriteBuffers: SpriteBuffers
  private quadPos: WebGLBuffer
  private quadUV: WebGLBuffer
  private quadIdx: WebGLBuffer
  /** 舞台 CSS 尺寸 */
  stageW = 390
  stageH = 844
  /** 骨骼变换缓存，避免每帧分配 */
  private rigCache = new Map<SkinPart, Rigid[]>()
  private spriteVerts = new Float32Array(8)

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true })
    if (!gl) throw new Error('WebGL unavailable')
    this.gl = gl

    const vs = this.compile(gl.VERTEX_SHADER, VERT)
    const fs = this.compile(gl.FRAGMENT_SHADER, FRAG)
    const program = gl.createProgram()!
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'link failed')
    this.program = program
    gl.useProgram(program)
    this.aPos = gl.getAttribLocation(program, 'aPos')
    this.aUV = gl.getAttribLocation(program, 'aUV')
    this.uM = gl.getUniformLocation(program, 'uM')!
    this.uTex = gl.getUniformLocation(program, 'uTex')!
    this.uAlpha = gl.getUniformLocation(program, 'uAlpha')!

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)

    this.quadPos = gl.createBuffer()!
    this.quadUV = gl.createBuffer()!
    this.quadIdx = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadUV)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.quadIdx)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 2, 1, 3]), gl.STATIC_DRAW)

    this.spriteBuffers = {
      pos: gl.createBuffer()!,
      uv: gl.createBuffer()!,
      idx: gl.createBuffer()!,
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuffers.uv)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.spriteBuffers.idx)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 2, 1, 3]), gl.STATIC_DRAW)
  }

  private compile(type: number, src: string): WebGLShader {
    const gl = this.gl
    const sh = gl.createShader(type)!
    gl.shaderSource(sh, src)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'compile failed')
    return sh
  }

  /** 载入贴图（预乘 alpha） */
  async loadTexture(key: string, url: string): Promise<void> {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error(`texture load failed: ${url}`))
      img.src = url
    })
    const gl = this.gl
    const tex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    this.textures.set(key, tex)
  }

  hasTexture(key: string): boolean {
    return this.textures.has(key)
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    const canvas = this.gl.canvas as HTMLCanvasElement
    const w = Math.max(1, Math.round(cssW * dpr))
    const h = Math.max(1, Math.round(cssH * dpr))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    this.stageW = cssW
    this.stageH = cssH
    this.gl.viewport(0, 0, w, h)
  }

  /** 角色像素空间 → 裁剪空间 */
  private actorMatrix(actor: SkinActor): Mat3 {
    const sx = actor.boxW / actor.width
    const sy = actor.boxH / actor.height
    const root = actor.root
    // 根变换的枢轴取角色底部中心（脚底），呼吸/侧身都以脚为支点
    const pivotX = actor.width / 2
    const pivotY = actor.height
    let m = mat3Pivot(pivotX, pivotY, root.scaleX, root.scaleY, root.rotation, root.x, root.y)
    m = mat3Mul(mat3Translate(actor.boxX, actor.boxY), mat3Mul(mat3Scale(sx, sy), m))
    // 舞台像素 → 裁剪空间
    return mat3Mul([2 / this.stageW, 0, 0, -2 / this.stageH, -1, 1], m)
  }

  private bindQuad(): void {
    const gl = this.gl
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadUV)
    gl.enableVertexAttribArray(this.aUV)
    gl.vertexAttribPointer(this.aUV, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.quadIdx)
  }

  /** 上传仿射矩阵。WebGL 的 mat3 是列主序：[a, b, 0, c, d, 0, e, f, 1] */
  private setMatrix(m: Mat3): void {
    this.gl.uniformMatrix3fv(this.uM, false, [m[0], m[1], 0, m[2], m[3], 0, m[4], m[5], 1])
  }

  private drawQuad(actor: SkinActor, texKey: string, m: Mat3): void {
    const gl = this.gl
    const tex = this.textures.get(texKey)
    if (!tex) return
    this.setMatrix(m)
    gl.uniform1f(this.uAlpha, actor.opacity)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadPos)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, actor.width, 0, 0, actor.height, actor.width, actor.height]), gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(this.aPos)
    gl.vertexAttribPointer(this.aPos, 2, gl.FLOAT, false, 0, 0)
    this.bindQuad()
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0)
  }

  private ensurePartBuffers(part: SkinPart): PartBuffers {
    let b = this.partBuffers.get(part)
    if (b) return b
    const gl = this.gl
    const mesh = part.mesh
    const uv = new Float32Array(mesh.vertices.length * 2)
    for (let i = 0; i < mesh.vertices.length; i++) {
      uv[i * 2] = mesh.vertices[i].u
      uv[i * 2 + 1] = mesh.vertices[i].v
    }
    const idx = new Uint16Array(mesh.indices)
    b = { pos: gl.createBuffer()!, uv: gl.createBuffer()!, idx: gl.createBuffer()!, count: idx.length }
    gl.bindBuffer(gl.ARRAY_BUFFER, b.uv)
    gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.idx)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW)
    gl.bindBuffer(gl.ARRAY_BUFFER, b.pos)
    gl.bufferData(gl.ARRAY_BUFFER, part.positions, gl.DYNAMIC_DRAW)
    this.partBuffers.set(part, b)
    return b
  }

  private updatePart(part: SkinPart): void {
    let rig = this.rigCache.get(part)
    if (!rig) {
      rig = part.mesh.chain.map(() => ({ cos: 1, sin: 0, tx: 0, ty: 0 } as Rigid))
      this.rigCache.set(part, rig)
    }
    chainTransforms(part.mesh.chain, part.angles, rig)
    const [ox, oy] = part.offset
    if (ox !== 0 || oy !== 0) {
      for (let k = 1; k < rig.length; k++) {
        rig[k].tx += ox
        rig[k].ty += oy
      }
    }
    skinDQS(part.mesh, rig, part.positions)
    part.dirty = false
  }

  private drawPart(actor: SkinActor, part: SkinPart, m: Mat3): void {
    const gl = this.gl
    const tex = this.textures.get(`${actor.name}/${part.id}`)
    if (!tex) return
    const b = this.ensurePartBuffers(part)
    if (part.dirty) this.updatePart(part)
    this.setMatrix(m)
    gl.uniform1f(this.uAlpha, part.opacity * actor.opacity)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.bindBuffer(gl.ARRAY_BUFFER, b.pos)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, part.positions)
    gl.enableVertexAttribArray(this.aPos)
    gl.vertexAttribPointer(this.aPos, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, b.uv)
    gl.enableVertexAttribArray(this.aUV)
    gl.vertexAttribPointer(this.aUV, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.idx)
    gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_SHORT, 0)
  }

  private drawSprite(actor: SkinActor, sprite: SkinSprite, m: Mat3): void {
    if (sprite.opacity <= 0.001) return
    const gl = this.gl
    const tex = this.textures.get(sprite.tex)
    if (!tex) return
    const hw = (sprite.w / 2) * sprite.scale
    const hh = (sprite.h / 2) * sprite.scale
    const c = Math.cos(sprite.rotation)
    const s = Math.sin(sprite.rotation)
    const corners: [number, number][] = [[-hw, -hh], [hw, -hh], [-hw, hh], [hw, hh]]
    for (let i = 0; i < 4; i++) {
      const [x, y] = corners[i]
      this.spriteVerts[i * 2] = sprite.x + x * c - y * s
      this.spriteVerts[i * 2 + 1] = sprite.y + x * s + y * c
    }
    this.setMatrix(m)
    gl.uniform1f(this.uAlpha, sprite.opacity * actor.opacity)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuffers.pos)
    gl.bufferData(gl.ARRAY_BUFFER, this.spriteVerts, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(this.aPos)
    gl.vertexAttribPointer(this.aPos, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuffers.uv)
    gl.enableVertexAttribArray(this.aUV)
    gl.vertexAttribPointer(this.aUV, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.spriteBuffers.idx)
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0)
  }

  /** 按给定顺序绘制。顺序即遮挡关系：先画的在下层。 */
  render(items: DrawItem[]): void {
    const gl = this.gl
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(this.program)
    gl.activeTexture(gl.TEXTURE0)
    gl.uniform1i(this.uTex, 0)
    let cachedActor: SkinActor | null = null
    let cachedM: Mat3 = mat3Identity()
    for (const item of items) {
      if (item.actor !== cachedActor) {
        cachedActor = item.actor
        cachedM = this.actorMatrix(item.actor)
      }
      if (item.kind === 'quad') this.drawQuad(item.actor, `${item.actor.name}/${item.layer}`, cachedM)
      else if (item.kind === 'part') this.drawPart(item.actor, item.part, cachedM)
      else this.drawSprite(item.actor, item.sprite, cachedM)
    }
  }

  /** 读取某根骨当前的世界刚性变换（角色像素空间），用于把精灵挂到骨骼上 */
  boneTransform(part: SkinPart, index: number): Rigid {
    let rig = this.rigCache.get(part)
    if (!rig) {
      rig = part.mesh.chain.map(() => ({ cos: 1, sin: 0, tx: 0, ty: 0 } as Rigid))
      this.rigCache.set(part, rig)
    }
    chainTransforms(part.mesh.chain, part.angles, rig)
    const [ox, oy] = part.offset
    if (ox !== 0 || oy !== 0) {
      for (let k = 1; k < rig.length; k++) {
        rig[k].tx += ox
        rig[k].ty += oy
      }
    }
    return rig[index]
  }

  dispose(): void {
    const gl = this.gl
    for (const t of this.textures.values()) gl.deleteTexture(t)
    this.textures.clear()
    gl.deleteProgram(this.program)
  }
}

/** 把骨骼刚性变换作用到角色像素空间的点上 */
export function applyRigid(r: Rigid, x: number, y: number): [number, number] {
  return [r.cos * x - r.sin * y + r.tx, r.sin * x + r.cos * y + r.ty]
}

/** 仅用于调试：验证蒙皮后的顶点坐标 */
export function probeSkinned(mesh: SkinMesh, angles: number[]): Float32Array {
  const rig = mesh.chain.map(() => ({ cos: 1, sin: 0, tx: 0, ty: 0 } as Rigid))
  chainTransforms(mesh.chain, angles, rig)
  const out = new Float32Array(mesh.vertices.length * 2)
  skinDQS(mesh, rig, out)
  return out
}

export { mat3Apply }
