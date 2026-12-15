import { Vector3 } from 'three'
import { itemLabel, isRelated, type RPrim, type Scene } from './scene'
import type { Issue } from './trace'

const TOL = 0.4 // mm: overlaps below this are treated as contact

/** Separating-axis overlap test between two OBBs. Returns penetration depth (<=0: separated). */
export function obbOverlap(a: RPrim, b: RPrim): number {
  const ea = a.W.elements,
    eb = b.W.elements
  const A = [new Vector3(ea[0], ea[1], ea[2]), new Vector3(ea[4], ea[5], ea[6]), new Vector3(ea[8], ea[9], ea[10])]
  const Bx = [new Vector3(eb[0], eb[1], eb[2]), new Vector3(eb[4], eb[5], eb[6]), new Vector3(eb[8], eb[9], eb[10])]
  const ha = a.half,
    hb = b.half
  const ca = new Vector3(ea[12], ea[13], ea[14]),
    cb = new Vector3(eb[12], eb[13], eb[14])
  const T = cb.sub(ca)
  const axes: Vector3[] = [...A, ...Bx]
  for (const u of A) for (const v of Bx) {
    const c = u.clone().cross(v)
    if (c.lengthSq() > 1e-8) axes.push(c.normalize())
  }
  let minPen = Infinity
  for (const L of axes) {
    const ra = ha[0] * Math.abs(A[0].dot(L)) + ha[1] * Math.abs(A[1].dot(L)) + ha[2] * Math.abs(A[2].dot(L))
    const rb = hb[0] * Math.abs(Bx[0].dot(L)) + hb[1] * Math.abs(Bx[1].dot(L)) + hb[2] * Math.abs(Bx[2].dot(L))
    const pen = ra + rb - Math.abs(T.dot(L))
    if (pen <= 0) return pen
    minPen = Math.min(minPen, pen)
  }
  // round primitives: boxes over-estimate corners; reduce depth a bit
  const round = (a.prim.k !== 'box' ? 1 : 0) + (b.prim.k !== 'box' ? 1 : 0)
  return minPen - round * 0.15 * Math.min(ha[0], hb[0])
}

export function collisionIssues(scene: Scene): Issue[] {
  const prims: RPrim[] = []
  for (const id of scene.order) for (const p of scene.items.get(id)!.prims) if (!p.prim.nocol) prims.push(p)
  prims.sort((a, b) => a.aabbMin.x - b.aabbMin.x)
  const issues: Issue[] = []
  const seen = new Set<string>()
  const relCache = new Map<string, boolean>()
  for (let i = 0; i < prims.length; i++) {
    const a = prims[i]
    for (let j = i + 1; j < prims.length; j++) {
      const b = prims[j]
      if (b.aabbMin.x > a.aabbMax.x) break
      if (a.itemId === b.itemId) continue
      if (b.aabbMin.y > a.aabbMax.y || b.aabbMax.y < a.aabbMin.y || b.aabbMin.z > a.aabbMax.z || b.aabbMax.z < a.aabbMin.z) continue
      const key = a.itemId < b.itemId ? `${a.itemId}|${b.itemId}` : `${b.itemId}|${a.itemId}`
      if (seen.has(key)) continue
      let rel = relCache.get(key)
      if (rel === undefined) {
        rel = isRelated(scene, a.itemId, b.itemId)
        relCache.set(key, rel)
      }
      if (rel) continue
      const pen = obbOverlap(a, b)
      if (pen > TOL) {
        seen.add(key)
        const at = a.aabbMin.clone().max(b.aabbMin).add(a.aabbMax.clone().min(b.aabbMax)).multiplyScalar(0.5)
        issues.push({
          level: 'error',
          code: 'collide',
          msg: `干涉：${itemLabel(scene, a.itemId)} ↔ ${itemLabel(scene, b.itemId)} (重叠 ~${pen.toFixed(1)} mm)`,
          items: [a.itemId, b.itemId],
          at: [at.x, at.y, at.z],
        })
      }
    }
  }
  return issues
}

export function placementIssues(scene: Scene): Issue[] {
  const out: Issue[] = []
  const T = scene.project.table
  for (const id of scene.order) {
    const r = scene.items.get(id)!
    for (const n of r.notes) out.push({ level: 'warn', code: 'post', msg: `${itemLabel(scene, id)}：${n}`, items: [id] })
    if (r.def.kind === 'optic' && r.onSurface)
      out.push({ level: 'warn', code: 'loose', msg: `${itemLabel(scene, id)} 没有装在镜架里 (请拖到镜架上)`, items: [id] })
    if (!r.parent) {
      let minZ = Infinity,
        outside = false
      for (const p of r.prims) {
        if (p.prim.nocol) continue
        minZ = Math.min(minZ, p.aabbMin.z)
        if (p.aabbMin.x < -1 || p.aabbMin.y < -1 || p.aabbMax.x > T.L + 1 || p.aabbMax.y > T.W + 1) outside = true
      }
      if (minZ < -0.6) out.push({ level: 'error', code: 'sink', msg: `${itemLabel(scene, id)} 低于台面`, items: [id] })
      if (outside) out.push({ level: 'warn', code: 'edge', msg: `${itemLabel(scene, id)} 超出光学平台边缘`, items: [id] })
    }
    if (r.def.id === 'fiberIn' && !r.item.link) out.push({ level: 'info', code: 'fiber', msg: `${itemLabel(scene, id)} 未连接光纤输出端`, items: [id] })
  }
  return out
}

