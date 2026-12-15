// ---------------------------------------------------------------------------
// Installation guide: how a surface-mounted part is actually fixed to the
// hole grid in the lab, and how to find its position with a ruler.
//
// Post-mounted parts sit on a slotted base (BA1S/M) or a clamping fork
// (CF125C/M). The post itself can be anywhere; the M6 screw goes into the
// nearest hole and the base slot is turned to point at it. Everything else is
// located by measuring ΔX / ΔY from a named reference hole.
// ---------------------------------------------------------------------------
import type { SurfaceDef } from './types'

/** Range (mm) from the post axis to the table screw along the base slot / fork.
 *  BA1S/M (Thorlabs drawing): 58.4 mm body, post holder near one end, screw reach 17.8–45.7 mm
 *  (LBTEK PB-1 is similar: slot from 19 mm, open end at 47 mm). Pedestal fork: LBTEK PHC-32S drawing,
 *  76 mm long, screw 27–59 mm from the pillar axis (CF125C/M has ~31.5 mm travel, comparable). */
export const SLOT_REACH: Record<string, [number, number]> = { post: [17.8, 45.7], pedestal: [27, 59] }
/** BA1S/M footprint along its slot axis, measured from the post axis (58.4 mm long) */
export const BASE_SPAN: [number, number] = [-12.7, 45.7]

export interface BaseCand {
  hole: HoleRef
  d: number
  ang: number // surface-local deg, post → hole
}

/** Holes a slotted base / fork can reach from a post at (x, y), nearest first. */
export function baseCandidates(g: Grid, x: number, y: number, style: string): BaseCand[] {
  const [lo, hi] = SLOT_REACH[style] ?? SLOT_REACH.post
  const n = Math.ceil(hi / g.pitch) + 1
  const kx0 = Math.round((x - g.off[0]) / g.pitch),
    ky0 = Math.round((y - g.off[1]) / g.pitch)
  const out: BaseCand[] = []
  for (let kx = kx0 - n; kx <= kx0 + n; kx++)
    for (let ky = ky0 - n; ky <= ky0 + n; ky++) {
      if (kx < g.kmin[0] || kx > g.kmax[0] || ky < g.kmin[1] || ky > g.kmax[1]) continue
      const hole = holeAt(g, kx, ky)
      const d = Math.hypot(hole.x - x, hole.y - y)
      if (d < lo || d > hi) continue
      out.push({ hole, d: Math.round(d * 10) / 10, ang: Math.round(((Math.atan2(hole.y - y, hole.x - x) * 180) / Math.PI) * 10) / 10 })
    }
  // nearest first; among equals prefer the cardinal directions (easier to measure)
  const card = (a: number) => Math.min(...[0, 90, 180, 270, 360].map((v) => Math.abs(((a % 360) + 360) % 360 - v)))
  out.sort((a, b) => a.d - b.d || card(a.ang) - card(b.ang))
  return out
}

export interface Grid {
  pitch: number
  off: [number, number]
  kmin: [number, number]
  kmax: [number, number]
}

export interface HoleRef {
  i: number // 1-based column (along surface X)
  j: number // 1-based row (along surface Y)
  x: number // surface-local position of the hole centre
  y: number
}

export type MountMethod = 'slot' | 'onHole' | 'fork' | 'measure' | 'noholes' | 'far'

export interface MountGuide {
  surface: string
  isTable: boolean
  method: MountMethod
  /** surface-local reference point of the part (post axis for post-mounted parts) */
  x: number
  y: number
  hole?: HoleRef
  dx: number // part − hole, surface-local
  dy: number
  d: number
  /** direction from the post to the screw hole, surface-local degrees (slot / fork only) */
  ang?: number
}

export function surfaceGrid(def: SurfaceDef, isTable: boolean): Grid | null {
  const h = def.holes
  if (!h) return null
  const p = h.pitch
  const off: [number, number] = (h.offset as [number, number]) ?? (isTable ? [p, p] : [0, 0])
  const [w, d] = def.size
  const range = isTable
    ? [
        [off[0], w - off[0]],
        [off[1], d - off[1]],
      ]
    : [
        [-w / 2 + 6, w / 2 - 6],
        [-d / 2 + 6, d / 2 - 6],
      ]
  const kmin: [number, number] = [Math.ceil((range[0][0] - off[0]) / p - 1e-6), Math.ceil((range[1][0] - off[1]) / p - 1e-6)]
  const kmax: [number, number] = [Math.floor((range[0][1] - off[0]) / p + 1e-6), Math.floor((range[1][1] - off[1]) / p + 1e-6)]
  if (kmax[0] < kmin[0] || kmax[1] < kmin[1]) return null
  return { pitch: p, off, kmin, kmax }
}

export function holeAt(g: Grid, kx: number, ky: number): HoleRef {
  return { i: kx - g.kmin[0] + 1, j: ky - g.kmin[1] + 1, x: g.off[0] + kx * g.pitch, y: g.off[1] + ky * g.pitch }
}

export function nearestHole(g: Grid, x: number, y: number): HoleRef {
  const cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
  const kx = cl(Math.round((x - g.off[0]) / g.pitch), g.kmin[0], g.kmax[0])
  const ky = cl(Math.round((y - g.off[1]) / g.pitch), g.kmin[1], g.kmax[1])
  return holeAt(g, kx, ky)
}

/** Fractional hole coordinates of a point (for the status bar / readouts). */
export function holeCoord(g: Grid, x: number, y: number): [number, number] {
  return [(x - g.off[0]) / g.pitch - g.kmin[0] + 1, (y - g.off[1]) / g.pitch - g.kmin[1] + 1]
}

const r1 = (v: number) => Math.round(v * 10) / 10

/**
 * style: post style of a head ('post' | 'pedestal' | 'pillar' | 'none'), or undefined for
 * platforms / free-standing devices.
 */
export function mountGuide(def: SurfaceDef, isTable: boolean, x: number, y: number, style?: string): MountGuide {
  const surface = isTable ? '光学平台' : def.label
  const g = surfaceGrid(def, isTable)
  if (!g) return { surface, isTable, method: 'noholes', x, y, dx: 0, dy: 0, d: 0 }
  const hole = nearestHole(g, x, y)
  const dx = r1(x - hole.x),
    dy = r1(y - hole.y)
  const d = Math.hypot(x - hole.x, y - hole.y)
  const base = { surface, isTable, x, y, hole, dx, dy, d: r1(d) }
  if (style === 'post' || style === 'pedestal') {
    const c = baseCandidates(g, x, y, style)[0]
    if (!c) return { ...base, method: 'far' }
    return { ...base, hole: c.hole, dx: r1(x - c.hole.x), dy: r1(y - c.hole.y), d: c.d, method: style === 'post' ? 'slot' : 'fork', ang: c.ang }
  }
  return { ...base, method: d < 0.75 ? 'onHole' : 'measure' }
}

const sgn = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(1)

export function dirText(ang: number): string {
  const a = ((ang % 360) + 360) % 360
  const names: [number, string][] = [
    [0, '+X'],
    [90, '+Y'],
    [180, '−X'],
    [270, '−Y'],
  ]
  for (const [v, n] of names) if (Math.abs(a - v) < 0.6 || Math.abs(a - v - 360) < 0.6) return n
  return `${Math.round(a)}°`
}

export function holeName(h: HoleRef) {
  return `(${h.i}, ${h.j})`
}

/** One-line instruction for the installation sheet. */
export function guideText(g: MountGuide): string {
  if (g.method === 'noholes') return `安装面无标准孔阵，按坐标 X ${g.x.toFixed(1)} / Y ${g.y.toFixed(1)} 定位`
  const h = holeName(g.hole!)
  switch (g.method) {
    case 'onHole':
      return `正对孔 ${h}，直接用 M6 螺丝固定`
    case 'slot':
      return `底座长槽朝 ${dirText(g.ang!)}，M6 螺丝拧入孔 ${h}；接杆中心相对该孔 ΔX ${sgn(g.dx)} / ΔY ${sgn(g.dy)} mm (距离 ${g.d.toFixed(1)})`
    case 'fork':
      return `压板开口朝 ${dirText(g.ang!)}，M6 螺丝拧入孔 ${h}；立柱中心相对该孔 ΔX ${sgn(g.dx)} / ΔY ${sgn(g.dy)} mm`
    case 'far':
      return `底座槽够不到任何孔 (最近 ${h})，建议改用压板或微调位置`
    default:
      return `参考孔 ${h}：ΔX ${sgn(g.dx)} / ΔY ${sgn(g.dy)} mm`
  }
}
