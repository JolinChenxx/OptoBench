import { Euler, Matrix4, Vector3 } from 'three'
import { getPart, PART_MAP, paramDefs } from './catalog/parts'
import { postStack, type PostStack } from './catalog/geo'
import { baseCandidates, mountGuide, surfaceGrid, type BaseCand, type MountGuide } from './mounting'
import { obbOverlap } from './checks'
import type { Frame, Item, OpticDef, Params, PartDef, Prim, Project, SlotDef, SourceDef, SurfaceDef, V3 } from './types'

export const DEG = Math.PI / 180

export function frameMatrix(f: Frame): Matrix4 {
  const m = new Matrix4()
  if (f.r) m.makeRotationFromEuler(new Euler(f.r[0] * DEG, f.r[1] * DEG, f.r[2] * DEG, 'ZYX'))
  m.setPosition(f.p[0], f.p[1], f.p[2])
  return m
}

const AXIS_X = new Matrix4().makeRotationY(Math.PI / 2)
const AXIS_Y = new Matrix4().makeRotationX(-Math.PI / 2)

/** Matrix that maps the primitive's canonical frame (cyl along z, centred) into its parent frame. */
export function primMatrix(p: Prim): Matrix4 {
  const m = new Matrix4()
  if (p.rot) m.makeRotationFromEuler(new Euler(p.rot[0] * DEG, p.rot[1] * DEG, p.rot[2] * DEG, 'ZYX'))
  m.setPosition(p.pos[0], p.pos[1], p.pos[2])
  if (p.k !== 'box') {
    if (p.axis === 'x') m.multiply(AXIS_X)
    else if (p.axis === 'y') m.multiply(AXIS_Y)
  }
  return m
}

export function primHalf(p: Prim): V3 {
  if (p.k === 'box') return [p.size![0] / 2, p.size![1] / 2, p.size![2] / 2]
  return [p.r!, p.r!, p.h! / 2]
}

export interface RPrim {
  prim: Prim
  W: Matrix4
  Winv: Matrix4
  half: V3
  itemId: string
  aabbMin: Vector3
  aabbMax: Vector3
}

export interface ROptic {
  def: OpticDef
  itemId: string
  idx: number
  F: Matrix4 // optic frame (world)
  Finv: Matrix4
  c: Vector3
  n: Vector3
  up: Vector3
}

export interface RSurface {
  def: SurfaceDef
  M: Matrix4
}
export interface RSlot {
  def: SlotDef
  M: Matrix4
  occupant?: string
}

export interface RItem {
  item: Item
  def: PartDef
  params: Params
  M: Matrix4 // item frame
  O: Matrix4 // functional (optic) frame
  parent?: string
  depth: number
  children: string[]
  prims: RPrim[]
  optics: ROptic[]
  source?: { def: SourceDef; c: Vector3; dir: Vector3; up: Vector3 }
  emitter?: { c: Vector3; dir: Vector3; up: Vector3; f: number }
  surfaces: RSurface[]
  slots: RSlot[]
  post?: PostStack
  /** how this part is fixed to the hole grid of its surface */
  mount?: MountGuide
  onSurface: boolean
  surfaceZ: number // world z of the surface it sits on
  notes: string[]
}

export interface Scene {
  project: Project
  items: Map<string, RItem>
  order: string[]
  tableSurface: RSurface
}

export function tableSurface(project: Project): RSurface {
  const t = project.table
  return {
    def: { id: 'top', label: '光学平台', frame: { p: [0, 0, 0] }, size: [t.L, t.W], holes: { pitch: t.pitch, offset: [t.offset, t.offset] } },
    M: new Matrix4(),
  }
}

export function mergedParams(def: PartDef, p: Params): Params {
  const out: Params = {}
  for (const d of paramDefs(def)) out[d.key] = p[d.key] ?? d.def
  for (const k of Object.keys(p)) if (!(k in out)) out[k] = p[k]
  return out
}

export function resolveScene(project: Project): Scene {
  const items = new Map<string, RItem>()
  const byId = new Map(project.items.map((i) => [i.id, i]))
  const kids = new Map<string, string[]>()
  const roots: string[] = []
  for (const it of project.items) {
    if (!PART_MAP[it.part]) continue
    if (it.parent && byId.has(it.parent)) {
      if (!kids.has(it.parent)) kids.set(it.parent, [])
      kids.get(it.parent)!.push(it.id)
    } else roots.push(it.id)
  }
  const table = tableSurface(project)
  const order: string[] = []
  const baseCtx = new Map<string, { surf: SurfaceDef; isTable: boolean; h: number; drop: number; style: string; n: number }>()

  const visit = (id: string, parent: RItem | undefined, depth: number) => {
    const it = byId.get(id)!
    const def = getPart(it.part)
    const params = mergedParams(def, it.p)
    const notes: string[] = []
    let M: Matrix4
    let onSurface = true
    let surfaceZ = 0
    let surfDef: SurfaceDef | undefined
    if (!parent) {
      M = new Matrix4().makeRotationZ(it.yaw * DEG).setPosition(it.x, it.y, it.z ?? 0)
      surfDef = table.def
    } else {
      const surf = parent.surfaces.find((s) => s.def.id === it.attach)
      const slot = parent.slots.find((s) => s.def.id === it.attach)
      if (slot) {
        M = slot.M.clone()
        onSurface = false
        slot.occupant = id
      } else {
        const s = surf ?? parent.surfaces[0]
        if (!s) {
          M = parent.M.clone()
          notes.push('父对象没有可安装面')
        } else {
          M = s.M.clone().multiply(new Matrix4().makeRotationZ(it.yaw * DEG).setPosition(it.x, it.y, it.z ?? 0))
          surfDef = s.def
          surfaceZ = new Vector3().setFromMatrixPosition(s.M).z
        }
      }
    }
    if (it.tilt) M.multiply(new Matrix4().makeRotationFromEuler(new Euler(it.tilt[0] * DEG, it.tilt[1] * DEG, 0, 'ZYX')))

    let O = M.clone()
    const prims: { prim: Prim; frame: Matrix4 }[] = []
    let post: PostStack | undefined
    const style = def.kind === 'head' ? String(params.post ?? 'post') : undefined
    const mount = onSurface && surfDef ? mountGuide(surfDef, !parent, it.x, it.y, style) : undefined
    if (def.kind === 'head') {
      if (onSurface) {
        const h = Number(params.h)
        const drop = def.drop ? def.drop(params) : 20
        const ax = def.axisX ? def.axisX(params) : 0
        // the base slot / fork is turned towards its screw hole (item-local angle)
        const bang = mount?.ang !== undefined ? mount.ang - it.yaw : undefined
        post = postStack(h, drop, style, bang, mount?.ang !== undefined ? mount.d : 0)
        if (mount && surfDef && (style === 'post' || style === 'pedestal')) baseCtx.set(id, { surf: surfDef, isTable: !parent, h, drop, style, n: post.prims.length })
        if (!post.ok && post.msg) notes.push(post.msg)
        for (const pr of post.prims) prims.push({ prim: pr, frame: M })
        O = M.clone().multiply(new Matrix4().makeTranslation(ax, 0, h))
      }
      for (const pr of def.head?.(params) ?? []) prims.push({ prim: pr, frame: O })
    } else {
      for (const pr of def.build?.(params) ?? []) prims.push({ prim: pr, frame: M })
    }

    const r: RItem = {
      item: it,
      def,
      params,
      M,
      O,
      parent: parent?.item.id,
      depth,
      children: kids.get(id) ?? [],
      prims: prims.map(({ prim, frame }) => makeRPrim(prim, frame, id)),
      optics: [],
      surfaces: (def.surfaces?.(params) ?? []).map((s) => ({ def: s, M: O.clone().multiply(frameMatrix(s.frame)) })),
      slots: (def.slots?.(params) ?? []).map((s) => ({ def: s, M: O.clone().multiply(frameMatrix(s.frame)) })),
      onSurface,
      surfaceZ,
      notes,
      post,
      mount,
    }
    const ods = def.optics?.(params) ?? []
    ods.forEach((od, idx) => r.optics.push(makeROptic(od, O, id, idx)))
    const src = def.source?.(params)
    if (src) {
      r.source = {
        def: src,
        c: new Vector3(...src.c).applyMatrix4(O),
        dir: new Vector3(...src.dir).transformDirection(O),
        up: new Vector3(...src.up).transformDirection(O),
      }
    }
    const em = def.emitter?.(params)
    if (em) {
      r.emitter = {
        c: new Vector3(...em.c).applyMatrix4(O),
        dir: new Vector3(...em.dir).transformDirection(O),
        up: new Vector3(...em.up).transformDirection(O),
        f: em.f,
      }
    }
    items.set(id, r)
    order.push(id)
    for (const k of r.children) visit(k, r, depth + 1)
  }
  for (const id of roots) visit(id, undefined, 0)
  const scene: Scene = { project, items, order, tableSurface: table }
  turnBases(scene, baseCtx)
  return scene
}

/**
 * In the lab a slotted base can be turned to any hole within reach of its slot.
 * Pick, for every post-mounted part, a screw hole whose base footprint is free.
 */
function turnBases(scene: Scene, ctx: Map<string, { surf: SurfaceDef; isTable: boolean; h: number; drop: number; style: string; n: number }>) {
  // bases of other post-mounted parts can themselves still turn: treat them as soft obstacles
  // ...but the 25 × 25 mm core right under each post can never move
  const cores = new Map<string, RPrim>()
  for (const id of ctx.keys()) cores.set(id, makeRPrim({ k: 'box', size: [25, 25, 10], pos: [0, 0, 5], mat: 'anod' }, scene.items.get(id)!.M, id))
  const blocked = (p: RPrim, self: string, soft: boolean) => {
    for (const [cid, q] of cores) {
      if (cid === self || q.aabbMin.x > p.aabbMax.x || q.aabbMax.x < p.aabbMin.x || q.aabbMin.y > p.aabbMax.y || q.aabbMax.y < p.aabbMin.y || q.aabbMin.z > p.aabbMax.z || q.aabbMax.z < p.aabbMin.z) continue
      if (obbOverlap(p, q) > 0.4 && !isRelated(scene, self, cid)) return true
    }
    for (const o of scene.items.values()) {
      if (o.item.id === self) continue
      const ob = ctx.has(o.item.id) ? o.prims[0] : undefined
      let rel: boolean | undefined
      for (const q of o.prims) {
        if (q.prim.nocol || (!soft && q === ob)) continue
        if (q.aabbMin.x > p.aabbMax.x || q.aabbMax.x < p.aabbMin.x || q.aabbMin.y > p.aabbMax.y || q.aabbMax.y < p.aabbMin.y || q.aabbMin.z > p.aabbMax.z || q.aabbMax.z < p.aabbMin.z) continue
        if (rel === undefined) rel = isRelated(scene, self, o.item.id)
        if (rel) break
        if (obbOverlap(p, q) > 0.4) return true
      }
    }
    return false
  }
  const r1 = (v: number) => Math.round(v * 10) / 10
  for (let pass = 0; pass < 3; pass++)
    for (const [id, c] of ctx) {
      const r = scene.items.get(id)!
      const m = r.mount
      if (!m || !m.hole || !r.post) continue
      if (!blocked(r.prims[0], id, true)) continue
      const g = surfaceGrid(c.surf, c.isTable)!
      const yaw = r.item.yaw
      let pick: { k: BaseCand; post: PostStack; prims: RPrim[] } | undefined
      let fallback: typeof pick
      for (const k of baseCandidates(g, m.x, m.y, c.style)) {
        const post = postStack(c.h, c.drop, c.style, k.ang - yaw, k.d)
        const prims = post.prims.map((pr) => makeRPrim(pr, r.M, id))
        if (blocked(prims[0], id, false)) continue
        fallback ??= { k, post, prims }
        if (!blocked(prims[0], id, true)) {
          pick = { k, post, prims }
          break
        }
      }
      // nothing fully free: take the first orientation that only touches other (turnable) bases
      pick ??= pass < 2 ? fallback : undefined
      if (!pick) continue
      const { k, post, prims } = pick
      r.prims.splice(0, c.n, ...prims)
      r.post = post
      r.mount = { ...m, hole: k.hole, dx: r1(m.x - k.hole.x), dy: r1(m.y - k.hole.y), d: k.d, ang: k.ang }
    }
}

function makeRPrim(prim: Prim, frame: Matrix4, itemId: string): RPrim {
  const W = frame.clone().multiply(primMatrix(prim))
  const half = primHalf(prim)
  // world AABB of OBB
  const c = new Vector3().setFromMatrixPosition(W)
  const e = W.elements
  const ext = new Vector3(
    Math.abs(e[0]) * half[0] + Math.abs(e[4]) * half[1] + Math.abs(e[8]) * half[2],
    Math.abs(e[1]) * half[0] + Math.abs(e[5]) * half[1] + Math.abs(e[9]) * half[2],
    Math.abs(e[2]) * half[0] + Math.abs(e[6]) * half[1] + Math.abs(e[10]) * half[2],
  )
  return { prim, W, Winv: W.clone().invert(), half, itemId, aabbMin: c.clone().sub(ext), aabbMax: c.clone().add(ext) }
}

function makeROptic(def: OpticDef, O: Matrix4, itemId: string, idx: number): ROptic {
  const F = O.clone().multiply(new Matrix4().makeTranslation(def.c[0], def.c[1], def.c[2]))
  return {
    def,
    itemId,
    idx,
    F,
    Finv: F.clone().invert(),
    c: new Vector3(...def.c).applyMatrix4(O),
    n: new Vector3(...def.n).transformDirection(O),
    up: new Vector3(...(def.up ?? [0, 0, 1])).transformDirection(O),
  }
}

export function ancestors(scene: Scene, id: string): string[] {
  const out: string[] = []
  let cur = scene.items.get(id)?.parent
  while (cur) {
    out.push(cur)
    cur = scene.items.get(cur)?.parent
  }
  return out
}

export function isRelated(scene: Scene, a: string, b: string): boolean {
  if (a === b) return true
  return ancestors(scene, a).includes(b) || ancestors(scene, b).includes(a)
}

/** The functional chain of an optic: the optic item and the mounts holding it, up to the first surface-mounted item. */
export function mountChain(scene: Scene, id: string): string[] {
  const out = [id]
  let cur = scene.items.get(id)
  while (cur && !cur.onSurface && cur.parent) {
    out.push(cur.parent)
    cur = scene.items.get(cur.parent)
  }
  return out
}

export function itemLabel(scene: Scene, id: string): string {
  const r = scene.items.get(id)
  if (!r) return id
  return r.item.label ? `${r.item.label} · ${r.def.name}` : r.def.name
}
