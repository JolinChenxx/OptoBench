import { Vector3 } from 'three'
import type { OpticType, SinkKind } from './types'
import { itemLabel, mountChain, type RPrim, type ROptic, type Scene } from './scene'

// ---------------------------------------------------------------------------
// complex Gaussian beam parameter (embedded beam, mm)
// ---------------------------------------------------------------------------
export interface Cx {
  re: number
  im: number
}
const cinv = (a: Cx): Cx => {
  const d = a.re * a.re + a.im * a.im
  return { re: a.re / d, im: -a.im / d }
}
export const qProp = (q: Cx, d: number): Cx => ({ re: q.re + d, im: q.im })
export const qLens = (q: Cx, f: number): Cx => {
  const iq = cinv(q)
  return cinv({ re: iq.re - 1 / f, im: iq.im })
}
/** real beam radius (1/e^2, mm) */
export const qW = (q: Cx, lambdaNm: number, m2: number) => {
  const lam = lambdaNm * 1e-6
  const iq = cinv(q)
  return Math.sqrt(m2) * Math.sqrt(-lam / (Math.PI * iq.im))
}
export const qW0 = (q: Cx, lambdaNm: number, m2: number) => Math.sqrt(m2) * Math.sqrt((lambdaNm * 1e-6 * q.im) / Math.PI)
export const qFromWaist = (w0: number, lambdaNm: number, m2: number, z = 0): Cx => {
  const we = w0 / Math.sqrt(m2)
  return { re: z, im: (Math.PI * we * we) / (lambdaNm * 1e-6) }
}

export const C_MM_PER_S = 299792458e3

export interface BeamSeg {
  a: Vector3
  b: Vector3
  dir: Vector3
  len: number
  lambda: number
  P: number
  m2: number
  q0: Cx
  srcId: string
  srcLabel: string
  opl0: number
  end: 'optic' | 'blocked' | 'escape' | 'sink' | 'filtered' | 'weak'
  endItem?: string
  gen: number
  coherent: boolean
  t0: number
  tau: number
  rep: number
}

export interface HitRec {
  itemId: string
  opticIdx: number
  t: OpticType
  kind?: SinkKind
  p: Vector3
  dir: Vector3
  off: [number, number] // in-plane offset from optic centre (side, up) mm
  offR: number
  w: number // mm real 1/e^2 radius at hit
  w0: number // waist radius of the incoming beam
  zw: number // position relative to waist (mm, + = after waist)
  P: number
  lambda: number
  m2: number
  opl: number
  time: number // s arrival
  tau: number
  rep: number
  srcId: string
  srcLabel: string
  apR?: number
  inAngle: number
  coherent: boolean
  graze?: boolean // beam passes the sample point without hitting it (probe)
}

export interface Issue {
  level: 'error' | 'warn' | 'info'
  code: string
  msg: string
  items: string[]
  at?: [number, number, number]
}

export interface TraceResult {
  segs: BeamSeg[]
  hits: HitRec[]
  issues: Issue[]
}

export interface Ray {
  o: Vector3
  d: Vector3
  lambda: number
  P: number
  m2: number
  q: Cx
  pol: Vector3 | null
  opl: number
  t0: number
  tau: number
  rep: number
  srcId: string
  srcLabel: string
  srcP: number
  gen: number
  from?: { item: string; idx: number }
  coherent: boolean
}

const EPS = 1e-6
const MAX_LEN = 8000

// ---------------------------------------------------------------------------
// ray / primitive intersection in the primitive's canonical frame
// ---------------------------------------------------------------------------
function rayBox(o: Vector3, d: Vector3, h: [number, number, number]): number {
  let tmin = -Infinity,
    tmax = Infinity
  const oo = [o.x, o.y, o.z],
    dd = [d.x, d.y, d.z]
  for (let i = 0; i < 3; i++) {
    if (Math.abs(dd[i]) < 1e-12) {
      if (oo[i] < -h[i] || oo[i] > h[i]) return Infinity
    } else {
      let t1 = (-h[i] - oo[i]) / dd[i],
        t2 = (h[i] - oo[i]) / dd[i]
      if (t1 > t2) [t1, t2] = [t2, t1]
      tmin = Math.max(tmin, t1)
      tmax = Math.min(tmax, t2)
      if (tmin > tmax) return Infinity
    }
  }
  if (tmax < EPS) return Infinity
  return tmin > EPS ? tmin : Infinity // starting inside: ignore (we start at surfaces)
}

function rayCylSide(o: Vector3, d: Vector3, r: number, hz: number, inside: boolean): number {
  const a = d.x * d.x + d.y * d.y
  if (a < 1e-14) return Infinity
  const b = 2 * (o.x * d.x + o.y * d.y)
  const c = o.x * o.x + o.y * o.y - r * r
  const disc = b * b - 4 * a * c
  if (disc < 0) return Infinity
  const s = Math.sqrt(disc)
  const ts = [(-b - s) / (2 * a), (-b + s) / (2 * a)]
  let best = Infinity
  for (const t of ts) {
    if (t <= EPS) continue
    const z = o.z + t * d.z
    if (Math.abs(z) <= hz) {
      // outer wall: entering hit (first root) ; inner wall: either
      if (!inside && t === ts[1] && c > 0) continue
      best = Math.min(best, t)
    }
  }
  return best
}

function rayCyl(o: Vector3, d: Vector3, r: number, hz: number): number {
  let best = rayCylSide(o, d, r, hz, false)
  if (Math.abs(d.z) > 1e-12) {
    for (const zc of [-hz, hz]) {
      const t = (zc - o.z) / d.z
      if (t > EPS && t < best) {
        const x = o.x + t * d.x,
          y = o.y + t * d.y
        if (x * x + y * y <= r * r) best = t
      }
    }
  }
  // starting inside -> ignore
  if (o.x * o.x + o.y * o.y < r * r && Math.abs(o.z) < hz) return Infinity
  return best
}

function rayRing(o: Vector3, d: Vector3, r: number, ri: number, hz: number): number {
  let best = Infinity
  if (Math.abs(d.z) > 1e-12) {
    for (const zc of [-hz, hz]) {
      const t = (zc - o.z) / d.z
      if (t > EPS && t < best) {
        const x = o.x + t * d.x,
          y = o.y + t * d.y
        const rr = x * x + y * y
        if (rr <= r * r && rr >= ri * ri) best = t
      }
    }
  }
  best = Math.min(best, rayCylSide(o, d, r, hz, false))
  if (ri > 0) {
    // inner wall: only if the ray travels inside the bore
    const t = rayCylSide(o, d, ri, hz, true)
    if (t < best) best = t
  }
  return best
}

export function rayPrim(p: RPrim, o: Vector3, d: Vector3, inflate = 0): number {
  const lo = o.clone().applyMatrix4(p.Winv)
  const ld = d.clone().transformDirection(p.Winv)
  // transformDirection normalises; recover scale (matrices are rigid so fine)
  const pr = p.prim
  if (pr.k === 'box') return rayBox(lo, ld, [p.half[0] + inflate, p.half[1] + inflate, p.half[2] + inflate])
  if (pr.k === 'cyl') return rayCyl(lo, ld, pr.r! + inflate, pr.h! / 2 + inflate)
  return rayRing(lo, ld, pr.r! + inflate, Math.max(0, pr.ri! - inflate), pr.h! / 2 + inflate)
}

// ---------------------------------------------------------------------------
// optic intersection
// ---------------------------------------------------------------------------
function opticHit(op: ROptic, o: Vector3, d: Vector3): { t: number; local: Vector3 } | null {
  const def = op.def
  if (def.t === 'splitter' && def.cube) {
    // diagonal plane in the optic frame, bounded by the cube
    const n = op.n
    const denom = d.dot(n)
    if (Math.abs(denom) < 1e-9) return null
    const t = op.c.clone().sub(o).dot(n) / denom
    if (t <= EPS) return null
    const p = o.clone().addScaledVector(d, t)
    const local = p.clone().applyMatrix4(op.Finv)
    const hs = def.cube / 2 + 1e-6
    if (Math.abs(local.x) > hs || Math.abs(local.y) > hs || Math.abs(local.z) > hs) return null
    return { t, local }
  }
  const n = op.n
  const denom = d.dot(n)
  if (Math.abs(denom) < 1e-9) return null
  const t = op.c.clone().sub(o).dot(n) / denom
  if (t <= EPS) return null
  const p = o.clone().addScaledVector(d, t)
  const e = p.clone().sub(op.c)
  const side = op.up.clone().cross(n).normalize()
  const u = e.dot(side),
    v = e.dot(op.up)
  if (def.rect) {
    if (Math.abs(u) > def.rect[0] || Math.abs(v) > def.rect[1]) return null
  } else {
    const R = def.r ?? 12.7
    // iris/fiber/sink capture radius = housing; others = clear aperture
    const lim = def.t === 'iris' ? 25 : R
    if (u * u + v * v > lim * lim) return null
  }
  return { t, local: new Vector3(u, v, 0) }
}

// ---------------------------------------------------------------------------
// polarisation helpers (linear polarisation only, as a unit vector or null)
// ---------------------------------------------------------------------------
function spBasis(d: Vector3, n: Vector3) {
  let s = d.clone().cross(n)
  if (s.lengthSq() < 1e-10) {
    s = new Vector3(0, 0, 1).cross(d)
    if (s.lengthSq() < 1e-10) s = new Vector3(1, 0, 0).cross(d)
  }
  s.normalize()
  return s
}
function reflectDir(d: Vector3, n: Vector3) {
  return d.clone().addScaledVector(n, -2 * d.dot(n)).normalize()
}
function polAfterReflect(E: Vector3 | null, d: Vector3, d2: Vector3, n: Vector3): Vector3 | null {
  if (!E) return null
  const s = spBasis(d, n)
  const p1 = s.clone().cross(d).normalize()
  const p2 = s.clone().cross(d2).normalize()
  const es = E.dot(s),
    ep = E.dot(p1)
  return s.multiplyScalar(es).addScaledVector(p2, ep).normalize()
}
function transverse(E: Vector3, d: Vector3) {
  const v = E.clone().addScaledVector(d, -E.dot(d))
  return v.lengthSq() < 1e-10 ? null : v.normalize()
}

export interface TraceOptions {
  maxDepth?: number
  clearance?: boolean
}

export function traceScene(scene: Scene, opts: TraceOptions = {}, initial?: Ray[]): TraceResult {
  const segs: BeamSeg[] = []
  const hits: HitRec[] = []
  const issues: Issue[] = []
  const optics: ROptic[] = []
  const blockers: RPrim[] = []
  for (const id of scene.order) {
    const r = scene.items.get(id)!
    optics.push(...r.optics)
    for (const p of r.prims) if (!p.prim.pass) blockers.push(p)
  }
  const T = scene.project.table
  const coatWarned = new Set<string>()
  const maxDepth = opts.maxDepth ?? 60

  const queue: Ray[] = initial ? [...initial] : []
  for (const id of initial ? [] : scene.order) {
    const r = scene.items.get(id)!
    if (!r.source) continue
    const s = r.source.def
    const pol = s.pol === 'none' ? null : s.pol === 'h' ? r.source.dir.clone().cross(r.source.up).normalize() : r.source.up.clone()
    const t0ns = Number(r.params.t0 ?? 0)
    queue.push({
      o: r.source.c.clone(),
      d: r.source.dir.clone().normalize(),
      lambda: s.lambda,
      P: s.power,
      m2: s.m2,
      q: qFromWaist(s.w0, s.lambda, s.m2, 0),
      pol,
      opl: 0,
      t0: t0ns * 1e-9,
      tau: s.tau,
      rep: s.rep,
      srcId: id,
      srcLabel: r.item.label || s.label,
      srcP: s.power,
      gen: 0,
      from: { item: id, idx: -1 },
      coherent: true,
    })
  }

  const push = (ray: Ray) => {
    if (ray.gen > maxDepth) return
    if (ray.P < ray.srcP * 1e-7 || ray.P <= 0) return
    queue.push(ray)
  }

  let guard = 0
  while (queue.length && guard++ < 4000) {
    const ray = queue.shift()!
    // nearest optic
    let best: { t: number; op: ROptic; local: Vector3 } | null = null
    for (const op of optics) {
      if (ray.from && op.itemId === ray.from.item && op.idx === ray.from.idx) continue
      const h = opticHit(op, ray.o, ray.d)
      if (h && (!best || h.t < best.t)) best = { t: h.t, op, local: h.local }
    }
    // nearest blocker
    let bt = Infinity
    let bprim: RPrim | null = null
    const fromChain = ray.from ? mountChain(scene, ray.from.item) : []
    for (const bp of blockers) {
      // a beam leaving a source/optic can't be blocked by its own housing at t~0
      const t = rayPrim(bp, ray.o, ray.d)
      if (t < bt) {
        if (t < 0.05 && fromChain.includes(bp.itemId)) continue
        bt = t
        bprim = bp
      }
    }
    // table plane (z = 0) inside the table outline
    if (ray.d.z < -1e-9) {
      const t = -ray.o.z / ray.d.z
      const px = ray.o.x + t * ray.d.x,
        py = ray.o.y + t * ray.d.y
      if (t > EPS && px >= 0 && px <= T.L && py >= 0 && py <= T.W && t < bt) {
        bt = t
        bprim = null
      }
    }
    const tOpt = best ? best.t : Infinity
    let tEnd = Math.min(tOpt, bt)
    let end: BeamSeg['end'] = 'optic'
    if (tEnd === Infinity) {
      // escape: clip to table neighbourhood
      tEnd = escapeLength(ray, T.L, T.W)
      end = 'escape'
    } else if (bt < tOpt - 1e-6) end = 'blocked'

    const seg: BeamSeg = {
      a: ray.o.clone(),
      b: ray.o.clone().addScaledVector(ray.d, tEnd),
      dir: ray.d.clone(),
      len: tEnd,
      lambda: ray.lambda,
      P: ray.P,
      m2: ray.m2,
      q0: { ...ray.q },
      srcId: ray.srcId,
      srcLabel: ray.srcLabel,
      opl0: ray.opl,
      end,
      gen: ray.gen,
      coherent: ray.coherent,
      t0: ray.t0,
      tau: ray.tau,
      rep: ray.rep,
    }
    segs.push(seg)
    const qEnd = qProp(ray.q, tEnd)
    const wEnd = qW(qEnd, ray.lambda, ray.m2)

    if (end === 'escape') {
      if (ray.P > 1e-4)
        issues.push({
          level: 'warn',
          code: 'escape',
          msg: `${ray.srcLabel} (${ray.lambda} nm, ${fmtP(ray.P)}) 光束未被终止，射出平台/空间 — 请加光束收集器`,
          items: ray.from ? [ray.from.item] : [],
          at: v3(seg.b),
        })
      continue
    }
    if (end === 'blocked') {
      const who = bprim ? bprim.itemId : undefined
      seg.endItem = who
      const lvl = ray.P > ray.srcP * 0.02 ? 'error' : 'warn'
      issues.push({
        level: lvl,
        code: 'blocked',
        msg: `${ray.srcLabel} (${ray.lambda} nm, ${fmtP(ray.P)}) 被 ${who ? itemLabel(scene, who) : '光学平台台面'} 遮挡`,
        items: who ? [who] : [],
        at: v3(seg.b),
      })
      continue
    }
    // ----- interact with optic -----
    const op = best!.op
    const def = op.def
    seg.endItem = op.itemId
    const p = seg.b.clone()
    const offR = Math.hypot(best!.local.x, best!.local.y)
    const nextOpl = ray.opl + tEnd
    const inAngle = (Math.acos(Math.min(1, Math.abs(ray.d.dot(op.n)))) * 180) / Math.PI
    const rec: HitRec = {
      itemId: op.itemId,
      opticIdx: op.idx,
      t: def.t,
      kind: def.kind,
      p,
      dir: ray.d.clone(),
      off: [best!.local.x, best!.local.y],
      offR,
      w: wEnd,
      w0: qW0(qEnd, ray.lambda, ray.m2),
      zw: qEnd.re,
      P: ray.P,
      lambda: ray.lambda,
      m2: ray.m2,
      opl: nextOpl,
      time: ray.t0 + nextOpl / C_MM_PER_S,
      tau: ray.tau,
      rep: ray.rep,
      srcId: ray.srcId,
      srcLabel: ray.srcLabel,
      apR: def.r,
      inAngle,
      coherent: ray.coherent,
    }
    hits.push(rec)

    // aperture clipping warnings
    const R = def.rect ? Math.min(def.rect[0], def.rect[1]) : def.r
    if (R && def.t !== 'sink' && def.t !== 'iris' && ray.P > ray.srcP * 1e-3) {
      if (offR + 1.0 * wEnd > R) {
        issues.push({
          level: offR > R * 0.9 ? 'error' : 'warn',
          code: 'clip',
          msg: `${itemLabel(scene, op.itemId)}：光斑超出通光孔径 (偏心 ${offR.toFixed(2)} mm, 光斑半径 ${wEnd.toFixed(2)} mm, 孔径半径 ${R.toFixed(1)} mm)`,
          items: [op.itemId],
          at: v3(p),
        })
      }
    }
    if (def.coat && (ray.lambda < def.coat[0] || ray.lambda > def.coat[1])) {
      const k = `${op.itemId}:${ray.lambda}`
      if (!coatWarned.has(k) && ray.P > ray.srcP * 1e-3) {
        coatWarned.add(k)
        issues.push({
          level: 'warn',
          code: 'coat',
          msg: `${itemLabel(scene, op.itemId)}：膜层范围 ${def.coat[0]}–${def.coat[1]} nm 不覆盖 ${ray.lambda} nm`,
          items: [op.itemId],
        })
      }
    }

    const base = (over: Partial<Ray>): Ray => ({
      ...ray,
      o: p.clone(),
      q: qEnd,
      opl: nextOpl,
      gen: ray.gen + 1,
      from: { item: op.itemId, idx: op.idx },
      ...over,
    })
    const glass = def.ng && def.thick ? (def.ng - 1) * def.thick : 0

    switch (def.t) {
      case 'mirror': {
        if (def.oneSided && ray.d.dot(op.n) > 0) {
          seg.end = 'blocked'
          issues.push({ level: 'error', code: 'backside', msg: `${itemLabel(scene, op.itemId)}：光打在反射镜背面`, items: [op.itemId], at: v3(p) })
          break
        }
        const d2 = reflectDir(ray.d, op.n)
        push(base({ d: d2, pol: polAfterReflect(ray.pol, ray.d, d2, op.n), P: ray.P * 0.98 }))
        break
      }
      case 'splitter': {
        const d2 = reflectDir(ray.d, op.n)
        let R = def.R ?? 0.5,
          Tt = 1 - R
        let polR: Vector3 | null = polAfterReflect(ray.pol, ray.d, d2, op.n)
        let polT: Vector3 | null = ray.pol
        if (def.pbs) {
          const s = spBasis(ray.d, op.n)
          if (!ray.pol) {
            R = 0.5
            Tt = 0.5
          } else {
            const es = ray.pol.dot(s)
            R = es * es
            Tt = 1 - R
          }
          polR = s.clone()
          polT = s.clone().cross(ray.d).normalize()
          R *= 0.995
          Tt *= 0.98
        } else if (def.edge) {
          const transmit = def.pass === 'short' ? ray.lambda < def.edge : ray.lambda > def.edge
          R = transmit ? 0.0 : 0.98
          Tt = transmit ? 0.95 : 0.0
        }
        // cube splitters: the reflected beam also crosses one cube length of glass
        if (R > 1e-6) push(base({ d: d2, P: ray.P * R, pol: polR, opl: nextOpl + (def.cube ? glass : 0) }))
        if (Tt > 1e-6) push(base({ P: ray.P * Tt, pol: polT, opl: nextOpl + glass }))
        break
      }
      case 'lens': {
        // paraxial thin lens incl. off-axis deflection
        const axis = op.n.clone()
        const s = Math.sign(ray.d.dot(axis)) || 1
        const e = p.clone().sub(op.c)
        const hvec = e.clone().addScaledVector(axis, -e.dot(axis))
        const u = ray.d.clone().divideScalar(Math.abs(ray.d.dot(axis)))
        u.addScaledVector(hvec, -1 / def.f!)
        let qIn = qEnd
        let P2 = ray.P
        if (def.fieldR && s < 0 && wEnd > def.fieldR) {
          // light coming from the object side: only the field of view passes
          const iq = { re: 1 / (qEnd.re * qEnd.re + qEnd.im * qEnd.im) * qEnd.re, im: 0 }
          const we = def.fieldR / Math.sqrt(ray.m2)
          const lam = ray.lambda * 1e-6
          const im = -lam / (Math.PI * we * we)
          const d2 = iq.re * iq.re + im * im
          qIn = { re: iq.re / d2, im: -im / d2 }
          P2 *= 1 - Math.exp((-2 * def.fieldR * def.fieldR) / (wEnd * wEnd))
        }
        push(base({ d: u.normalize(), q: qLens(qIn, def.f!), opl: nextOpl + glass, P: P2 }))
        break
      }
      case 'waveplate': {
        let pol = ray.pol
        if (def.wp === 'hwp' && pol) {
          const fa = op.up.clone()
          const t = transverse(fa, ray.d)
          if (t) pol = t.multiplyScalar(2 * pol.dot(t)).sub(pol).normalize()
        } else if (def.wp === 'qwp') pol = null
        push(base({ pol, opl: nextOpl + glass, P: ray.P * 0.995 }))
        break
      }
      case 'filter': {
        const [lo, hi] = def.band ?? [0, 1e9]
        if (ray.lambda >= lo && ray.lambda <= hi) push(base({ P: ray.P * (def.T ?? 0.9), opl: nextOpl + glass }))
        else seg.end = 'filtered'
        break
      }
      case 'iris': {
        if (offR > (def.r ?? 1)) {
          seg.end = 'blocked'
          if (ray.P > ray.srcP * 0.02)
            issues.push({ level: 'warn', code: 'iris', msg: `${itemLabel(scene, op.itemId)}：光束未穿过光阑中心 (偏心 ${offR.toFixed(2)} mm)`, items: [op.itemId], at: v3(p) })
        } else {
          let P2 = ray.P
          if (offR + wEnd > (def.r ?? 1)) {
            const rr = def.r ?? 1
            const frac = 1 - Math.exp((-2 * Math.max(0, rr - offR) ** 2) / (wEnd * wEnd))
            P2 *= frac
          }
          push(base({ P: P2 }))
        }
        break
      }
      case 'retro': {
        const e = p.clone().sub(op.c)
        const hvec = e.clone().addScaledVector(op.n, -e.dot(op.n))
        const out = op.c.clone().sub(hvec).addScaledVector(op.n, e.dot(op.n))
        const depth = (def.r ?? 12) * 1.2
        push(base({ o: out, d: ray.d.clone().negate(), q: qProp(qEnd, 2 * depth), opl: nextOpl + 2 * depth, P: ray.P * 0.95 }))
        break
      }
      case 'shg': {
        const eff = def.eff ?? 0.3
        const polSH = ray.pol ? ray.d.clone().cross(ray.pol).normalize() : null
        push(base({ lambda: ray.lambda / 2, P: ray.P * eff, pol: polSH, opl: nextOpl + glass, srcLabel: `${ray.srcLabel}·SH` }))
        push(base({ P: ray.P * (1 - eff) * 0.97, opl: nextOpl + glass }))
        break
      }
      case 'diffuser': {
        const lam = ray.lambda * 1e-6
        const th0 = (ray.m2 * lam) / (Math.PI * Math.max(1e-3, rec.w0))
        const thd = ((def.diffAngle ?? 5) / 2) * (Math.PI / 180)
        const th = Math.hypot(th0, thd)
        const m2 = Math.max(1, (th * Math.PI * wEnd) / lam)
        push(base({ m2, q: qFromWaist(wEnd, ray.lambda, m2, 0), coherent: false, P: ray.P * 0.6, opl: nextOpl + glass }))
        break
      }
      case 'fiberIn': {
        const out = linkedEmitter(scene, op.itemId)
        const f = def.fiber!
        const lam = ray.lambda * 1e-6
        const wf = (ray.m2 * lam * (def.fc ?? 25)) / (Math.PI * Math.max(wEnd, 1e-3))
        const thIn = wEnd / (def.fc ?? 25)
        const a = f.core / 2
        let eff = 0.9
        if (wf > 0.8 * a) eff *= ((0.8 * a) / wf) ** 2
        if (thIn > f.na) eff *= (f.na / thIn) ** 2
        if (offR > 1.5) eff *= Math.max(0, 1 - (offR - 1.5) / 3)
        if (!out) {
          seg.end = 'sink'
          break
        }
        const naOut = Math.min(f.na, Math.max(thIn * 1.3, 0.08))
        const w0 = out.f * naOut
        const thOut = a / out.f
        const m2 = Math.max(1, (thOut * Math.PI * w0) / lam)
        const dTau = (f.length * naOut * naOut) / (2 * f.ng * C_MM_PER_S)
        push({
          ...ray,
          o: out.c.clone(),
          d: out.dir.clone(),
          P: ray.P * eff,
          m2,
          q: qFromWaist(w0, ray.lambda, m2, 0),
          pol: null,
          opl: nextOpl + f.ng * f.length + (def.fc ?? 25) + out.f,
          tau: Math.hypot(ray.tau, dTau),
          gen: ray.gen + 1,
          from: { item: out.id, idx: -1 },
          coherent: false,
        })
        if (eff < 0.5 && ray.P > ray.srcP * 1e-3)
          issues.push({ level: 'warn', code: 'fiber', msg: `${itemLabel(scene, op.itemId)}：光纤耦合效率低 (~${Math.round(eff * 100)}%)，检查对准/透镜焦距`, items: [op.itemId] })
        break
      }
      case 'sink':
      default:
        seg.end = 'sink'
    }
  }

  // probe beams that pass close to a sample point (shadowgraph illumination)
  for (const op of optics) {
    if (op.def.kind !== 'sample') continue
    for (const s of segs) {
      if (s.end === 'optic' && s.endItem === op.itemId) continue
      const e = op.c.clone().sub(s.a)
      const tt = Math.max(0, Math.min(s.len, e.dot(s.dir)))
      const cp = s.a.clone().addScaledVector(s.dir, tt)
      const dist = cp.distanceTo(op.c)
      const q = qProp(s.q0, tt)
      const w = qW(q, s.lambda, s.m2)
      if (dist < Math.max(1.5, w * 1.5) && tt > 0 && tt < s.len) {
        hits.push({
          itemId: op.itemId,
          opticIdx: op.idx,
          t: 'sink',
          kind: 'sample',
          p: cp,
          dir: s.dir.clone(),
          off: [dist, 0],
          offR: dist,
          w,
          w0: qW0(q, s.lambda, s.m2),
          zw: q.re,
          P: s.P,
          lambda: s.lambda,
          m2: s.m2,
          opl: s.opl0 + tt,
          time: s.t0 + (s.opl0 + tt) / C_MM_PER_S,
          tau: s.tau,
          rep: s.rep,
          srcId: s.srcId,
          srcLabel: s.srcLabel,
          inAngle: 90,
          coherent: s.coherent,
          graze: true,
        })
      }
    }
  }
  if (opts.clearance !== false) issues.push(...clearanceIssues(scene, segs, blockers))
  return { segs, hits, issues }
}

function linkedEmitter(scene: Scene, fiberInId: string) {
  const r = scene.items.get(fiberInId)
  const link = r?.item.link
  if (!link) return null
  const o = scene.items.get(link)
  if (!o?.emitter) return null
  return { ...o.emitter, id: link }
}

function escapeLength(ray: Ray, L: number, W: number) {
  // distance until leaving the box [-300, L+300] x [-300, W+300] x [-50, 1200]
  const lo = [-300, -300, -50],
    hi = [L + 300, W + 300, 1200]
  const o = [ray.o.x, ray.o.y, ray.o.z],
    d = [ray.d.x, ray.d.y, ray.d.z]
  let t = MAX_LEN
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-12) continue
    const tt = ((d[i] > 0 ? hi[i] : lo[i]) - o[i]) / d[i]
    if (tt > 0) t = Math.min(t, tt)
  }
  return Math.max(t, 10)
}

function clearanceIssues(scene: Scene, segs: BeamSeg[], blockers: RPrim[]): Issue[] {
  const out: Issue[] = []
  const seen = new Set<string>()
  for (const s of segs) {
    if (s.P <= 0) continue
    const w = Math.max(qW(s.q0, s.lambda, s.m2), qW(qProp(s.q0, s.len), s.lambda, s.m2))
    const margin = Math.min(w * 1.0 + 0.3, 15)
    // exclude the items at both ends of the segment and their mounts
    const excl = new Set<string>()
    for (const h of [s.endItem]) if (h) mountChain(scene, h).forEach((x) => excl.add(x))
    // start item: find previous segment end equal to a (cheap: search optics near a)
    for (const r of scene.items.values()) {
      for (const op of r.optics) if (op.c.distanceTo(s.a) < 40 && Math.abs(s.a.clone().sub(op.c).dot(op.n)) < 0.5) mountChain(scene, r.item.id).forEach((x) => excl.add(x))
      if (r.source && r.source.c.distanceTo(s.a) < 1) excl.add(r.item.id)
      if (r.emitter && r.emitter.c.distanceTo(s.a) < 1) excl.add(r.item.id)
    }
    for (const bp of blockers) {
      if (excl.has(bp.itemId)) continue
      // cheap AABB reject
      if (!segNearAabb(s, bp, margin)) continue
      const t0 = rayPrim(bp, s.a, s.dir, 0)
      if (t0 < s.len) continue // real block handled elsewhere
      const t = rayPrim(bp, s.a, s.dir, margin)
      if (t < s.len - 0.5 && t > 0.5) {
        const key = `${bp.itemId}:${s.srcId}:${s.lambda}`
        if (seen.has(key)) continue
        seen.add(key)
        out.push({
          level: 'warn',
          code: 'graze',
          msg: `${s.srcLabel} (${s.lambda} nm) 光束距离 ${itemLabel(scene, bp.itemId)} 过近 (< ${margin.toFixed(1)} mm)，可能被部分遮挡`,
          items: [bp.itemId],
          at: v3(s.a.clone().addScaledVector(s.dir, t)),
        })
      }
    }
  }
  return out
}

function segNearAabb(s: BeamSeg, bp: RPrim, m: number) {
  const minx = Math.min(s.a.x, s.b.x) - m,
    maxx = Math.max(s.a.x, s.b.x) + m
  const miny = Math.min(s.a.y, s.b.y) - m,
    maxy = Math.max(s.a.y, s.b.y) + m
  const minz = Math.min(s.a.z, s.b.z) - m,
    maxz = Math.max(s.a.z, s.b.z) + m
  return !(bp.aabbMax.x < minx || bp.aabbMin.x > maxx || bp.aabbMax.y < miny || bp.aabbMin.y > maxy || bp.aabbMax.z < minz || bp.aabbMin.z > maxz)
}

const v3 = (v: Vector3): [number, number, number] => [v.x, v.y, v.z]

export function fmtP(P: number) {
  if (P >= 1) return `${P.toFixed(2)} W`
  if (P >= 1e-3) return `${(P * 1e3).toFixed(1)} mW`
  if (P >= 1e-6) return `${(P * 1e6).toFixed(1)} µW`
  return `${(P * 1e9).toFixed(1)} nW`
}

// ---------------------------------------------------------------------------
// Imaging analysis: back-trace a point from each camera sensor through the
// optics; the Gaussian "point" re-focuses at the conjugate (in-focus) plane.
// ---------------------------------------------------------------------------
export interface ImagingInfo {
  cameraId: string
  lambda: number
  objectiveId?: string
  mag?: number
  fov?: [number, number]
  focusPoint?: [number, number, number]
  axis?: [number, number, number]
  sampleId?: string
  defocus?: number
  lateral?: number
  dof?: number
  na?: number
}

export function imagingAnalysis(scene: Scene, fwd: TraceResult): ImagingInfo[] {
  const out: ImagingInfo[] = []
  for (const id of scene.order) {
    const r = scene.items.get(id)!
    const cam = r.optics.find((o) => o.def.t === 'sink' && (o.def.kind === 'camera' || o.def.kind === 'spectrometer'))
    if (!cam) continue
    const hit = fwd.hits.find((h) => h.itemId === id)
    const lambda = hit?.lambda ?? 550
    const dir = cam.n.clone().normalize()
    const ray: Ray = {
      o: cam.c.clone(),
      d: dir,
      lambda,
      P: 1,
      m2: 1,
      q: { re: 0, im: 1e-5 },
      pol: null,
      opl: 0,
      t0: 0,
      tau: 0,
      rep: 0,
      srcId: id,
      srcLabel: 'image',
      srcP: 1,
      gen: 0,
      from: { item: id, idx: cam.idx },
      coherent: true,
    }
    const res = traceScene(scene, { clearance: false, maxDepth: 25 }, [ray])
    const info: ImagingInfo = { cameraId: id, lambda }
    // find the objective on the path (first lens hit with NA)
    let objIdx = -1
    const lensHits = res.hits.filter((h) => h.t === 'lens')
    for (let i = 0; i < res.hits.length; i++) {
      const h = res.hits[i]
      const op = scene.items.get(h.itemId)?.optics[h.opticIdx]
      if (h.t === 'lens' && op?.def.na) {
        objIdx = i
        info.objectiveId = h.itemId
        info.na = op.def.na
        const tube = lensHits.find((l) => l !== h && !scene.items.get(l.itemId)?.optics[l.opticIdx]?.def.na)
        const fTube = tube ? scene.items.get(tube.itemId)!.optics[tube.opticIdx].def.f! : 200
        info.mag = fTube / op.def.f!
        const rect = cam.def.rect ?? [2.5, 2.5]
        info.fov = [(2 * rect[0]) / info.mag, (2 * rect[1]) / info.mag]
        info.dof = (lambda * 1e-6) / (op.def.na * op.def.na)
        break
      }
    }
    // find where the back-traced point re-focuses closest to a sample point
    const samples: { id: string; c: Vector3 }[] = []
    for (const sid of scene.order) for (const op of scene.items.get(sid)!.optics) if (op.def.kind === 'sample') samples.push({ id: sid, c: op.c })
    let best: { score: number; seg: (typeof res.segs)[number]; fp: Vector3; sid: string; along: number; lat: number } | null = null
    for (const seg of res.segs) {
      const zw = -seg.q0.re
      if (zw < -1 || zw > seg.len + 1) continue
      const fp = seg.a.clone().addScaledVector(seg.dir, zw)
      for (const smp of samples) {
        const e = smp.c.clone().sub(fp)
        const along = e.dot(seg.dir)
        const lat = e.clone().addScaledVector(seg.dir, -along).length()
        const score = Math.abs(along) + lat
        if (!best || score < best.score) best = { score, seg, fp, sid: smp.id, along, lat }
      }
    }
    // also consider segments that pass a sample without an internal waist (gross defocus)
    if (!best || best.score > 50) {
      for (const seg of res.segs) {
        for (const smp of samples) {
          const e = smp.c.clone().sub(seg.a)
          const t = e.dot(seg.dir)
          if (t < 0 || t > seg.len) continue
          const lat = e.clone().addScaledVector(seg.dir, -t).length()
          if (lat > 5) continue
          const zw = -seg.q0.re
          const fp = seg.a.clone().addScaledVector(seg.dir, zw)
          const along = t - zw
          const score = Math.abs(along) + lat
          if (!best || score < best.score) best = { score, seg, fp, sid: smp.id, along, lat }
        }
      }
    }
    if (best) {
      info.focusPoint = [best.fp.x, best.fp.y, best.fp.z]
      info.axis = [best.seg.dir.x, best.seg.dir.y, best.seg.dir.z]
      info.sampleId = best.sid
      info.defocus = best.along
      info.lateral = best.lat
      // object-side lens = the lens hit at the start of that segment
      if (!info.objectiveId) {
        // the last lens passed before that segment (largest optical path not beyond its start)
        let h: HitRec | undefined
        for (const x of res.hits) if (x.t === 'lens' && x.opl <= best!.seg.opl0 + 1e-6 && (!h || x.opl > h.opl)) h = x
        if (h) {
          const op = scene.items.get(h.itemId)!.optics[h.opticIdx]
          const first = lensHits[0]
          const f1 = scene.items.get(first.itemId)!.optics[first.opticIdx].def.f!
          info.objectiveId = h.itemId
          if (first === h) {
            // single-lens imaging: magnification = image distance / object distance
            const v = h.opl
            const u = h.p.distanceTo(best.fp)
            info.mag = u > 1e-3 ? v / u : undefined
            info.na = (op.def.r ?? 10) / Math.max(u, 1e-3)
          } else {
            info.na = (op.def.r ?? 10) / Math.abs(op.def.f!)
            info.mag = Math.abs(f1 / op.def.f!)
          }
          info.dof = (lambda * 1e-6) / (info.na * info.na)
        }
      }
      if (info.mag) {
        const rect = cam.def.rect
        if (rect) info.fov = [(2 * rect[0]) / info.mag, (2 * rect[1]) / info.mag]
      }
    }
    out.push(info)
  }
  return out
}
