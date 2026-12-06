/** 角色装配：加载清单、网格，构造运行时 Actor */
import type { CastManifest, SkinActor, SkinMesh, SkinPart } from './types'

export interface LoadedCast {
  manifest: CastManifest
  meshes: Map<string, SkinMesh>
}

export async function loadCast(base: string, name: string): Promise<LoadedCast> {
  const manifest = (await (await fetch(`${base}cover/skin/${name}.json`)).json()) as CastManifest
  const meshes = new Map<string, SkinMesh>()
  await Promise.all(
    manifest.parts.map(async (p) => {
      const mesh = (await (await fetch(`${base}cover/skin/${p.mesh}`)).json()) as SkinMesh
      meshes.set(p.id, mesh)
    }),
  )
  return { manifest, meshes }
}

/** 角色在舞台上的位置，单位为舞台宽高的比例（与设计稿 390×844 一致） */
export interface StageBox {
  left: number
  top: number
  width: number
  height: number
}

export function createActor(cast: LoadedCast, box: StageBox, stageW: number, stageH: number): SkinActor {
  const parts: SkinPart[] = cast.manifest.parts.map((p) => {
    const mesh = cast.meshes.get(p.id)!
    return {
      id: p.id,
      mesh,
      angles: new Array<number>(mesh.chain.length - 1).fill(0),
      offset: [0, 0],
      positions: new Float32Array(mesh.vertices.length * 2),
      opacity: 1,
      dirty: true,
      vertexCount: mesh.vertices.length,
    }
  })
  return {
    name: cast.manifest.name,
    width: cast.manifest.width,
    height: cast.manifest.height,
    root: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
    parts,
    boxX: box.left * stageW,
    boxY: box.top * stageH,
    boxW: box.width * stageW,
    boxH: box.height * stageH,
    opacity: 1,
  }
}

export function findPart(actor: SkinActor, id: string): SkinPart {
  const p = actor.parts.find((x) => x.id === id)
  if (!p) throw new Error(`part not found: ${actor.name}/${id}`)
  return p
}

/** 角色像素空间里的静止姿态顶点（用于数值探针） */
export function restPositions(part: SkinPart): Float32Array {
  const out = new Float32Array(part.mesh.vertices.length * 2)
  for (let i = 0; i < part.mesh.vertices.length; i++) {
    out[i * 2] = part.mesh.vertices[i].x
    out[i * 2 + 1] = part.mesh.vertices[i].y
  }
  return out
}
