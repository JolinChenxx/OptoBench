import type { BomLine, MatKey, Prim, V3 } from '../types'
import { BASE_SPAN, SLOT_REACH } from '../mounting'

export const box = (size: V3, pos: V3, mat: MatKey = 'anod', extra: Partial<Prim> = {}): Prim => ({
  k: 'box',
  size,
  pos,
  mat,
  ...extra,
})
export const cyl = (
  r: number,
  h: number,
  pos: V3,
  axis: 'x' | 'y' | 'z' = 'z',
  mat: MatKey = 'anod',
  extra: Partial<Prim> = {},
): Prim => ({ k: 'cyl', r, h, pos, axis, mat, ...extra })
export const ring = (
  r: number,
  ri: number,
  h: number,
  pos: V3,
  axis: 'x' | 'y' | 'z' = 'x',
  mat: MatKey = 'anod',
  extra: Partial<Prim> = {},
): Prim => ({ k: 'ring', r, ri, h, pos, axis, mat, ...extra })

export const shift = (prims: Prim[], d: V3): Prim[] =>
  prims.map((p) => ({ ...p, pos: [p.pos[0] + d[0], p.pos[1] + d[1], p.pos[2] + d[2]] as V3 }))

// ---------------------------------------------------------------------------
// Post stack: base + post holder + Ø12.7 post, the standard Thorlabs/LBTEK way
// to put a mount at a given optical-axis height.
// ---------------------------------------------------------------------------
// Ø12.7 post lengths. LBTEK has no 20 mm post (shortest OP-25), so 20 mm is only used when nothing else fits.
export const POSTS = [20, 25, 30, 40, 50, 75, 100, 150]
export const HOLDERS = [30, 40, 50, 75, 100]
const BASE_T = 10
const BC = (BASE_SPAN[0] + BASE_SPAN[1]) / 2
const SC = (SLOT_REACH.post[0] + SLOT_REACH.post[1]) / 2
const SL = SLOT_REACH.post[1] - SLOT_REACH.post[0]
const MIN_INSERT = 12

export interface PostStack {
  ok: boolean
  post: number
  holder: number
  postTop: number
  prims: Prim[]
  bom: BomLine[]
  msg?: string
}

/**
 * h: optical axis height above the mounting surface.
 * drop: distance from optical axis down to the bottom (tapped hole) of the mount.
 * style: 'post' standard stack, 'pedestal' Ø25 pedestal + fork, 'pillar' Ø38 heavy post.
 */
export function postStack(h: number, drop: number, style: string = 'post', baseAng?: number, screwD = 0): PostStack {
  // base slot / fork direction (item-local degrees); default: long side along local Y
  const ang = baseAng ?? 90
  const ca = Math.cos((ang * Math.PI) / 180),
    sa = Math.sin((ang * Math.PI) / 180)
  const screw = (z: number): Prim[] =>
    screwD > 0.5
      ? [
          cyl(4.6, 1.2, [screwD * ca, screwD * sa, z + 0.6], 'z', 'steel', { nocol: true }),
          cyl(2.2, 1.3, [screwD * ca, screwD * sa, z + 0.7], 'z', 'rubber', { nocol: true }),
        ]
      : []
  const postTop = h - drop
  if (style === 'none') return { ok: true, post: 0, holder: 0, postTop, prims: [], bom: [] }
  if (style === 'pedestal') {
    // Ø25 mm pedestal pillar (RS-series) + clamping fork; height continuous via spacers
    const ph = Math.max(postTop, 5)
    return {
      ok: ph >= 15 && ph <= 260,
      post: ph,
      holder: 0,
      postTop,
      msg: ph < 15 ? '高度过低，无法使用 Ø25 立柱' : ph > 260 ? '立柱过高' : undefined,
      prims: [
        cyl(15.5, 6, [0, 0, 3], 'z', 'anod'),
        // CF125C/M fork: opening hugs the pedestal flange, slot points to the screw hole
        // PHC-32S / CF125C: 76 × 32.8 mm, pillar axis 13 mm from the rear end
        box([76, 32.8, 9], [25 * ca, 25 * sa, 4.5], 'anod', { nocol: true, rot: [0, 0, ang] }),
        ...screw(9),
        cyl(12.5, ph - 6, [0, 0, 6 + (ph - 6) / 2], 'z', 'anod'),
      ],
      bom: [
        { name: `Ø25 mm 立柱 ${Math.round(ph)} mm`, thorlabs: `RS${pillarStd(ph)}/M`, qty: 1, note: '不足部分用 RS 垫片补高' },
        { name: '立柱压块 / 叉形压板', thorlabs: 'CF125C/M', qty: 1 },
      ],
    }
  }
  if (style === 'pillar') {
    const ph = Math.max(postTop, 10)
    return {
      ok: ph <= 600,
      post: ph,
      holder: 0,
      postTop,
      prims: [
        box([60, 60, 10], [0, 0, 5], 'anod'),
        cyl(19, ph - 10, [0, 0, 10 + (ph - 10) / 2], 'z', 'steel'),
      ],
      bom: [{ name: `Ø38.1 mm 重型立杆 ${Math.round(ph)} mm + 底座`, thorlabs: 'P-series (P14/M 等) + PB2/M', qty: 1 }],
    }
  }
  let best: { post: number; holder: number } | null = null
  for (const H of HOLDERS) {
    for (const L of POSTS) {
      const bottom = postTop - L
      if (bottom >= BASE_T + 2 && bottom <= BASE_T + H - MIN_INSERT) {
        const cost = (h: number, l: number) => h + l + (l === 20 ? 30 : 0)
        if (!best || cost(H, L) < cost(best.holder, best.post)) best = { post: L, holder: H }
      }
    }
  }
  let ok = true
  let msg: string | undefined
  if (!best) {
    ok = false
    // fall back to closest
    best = postTop < 40 ? { post: 20, holder: 30 } : { post: 150, holder: 100 }
    msg = postTop < 40 ? '光轴过低：标准接杆组合无法实现，建议改用低剖面安装或降低位移台' : '光轴过高：建议使用增高架或 Ø25 立柱'
  }
  const { post, holder } = best
  const bottom = Math.max(BASE_T + 2, Math.min(postTop - post, BASE_T + holder - MIN_INSERT))
  return {
    ok,
    post,
    holder,
    postTop,
    msg,
    prims: [
      // BA1S/M: post holder near one end, slot running towards the screw hole
      box([BASE_SPAN[1] - BASE_SPAN[0], 25, BASE_T], [BC * ca, BC * sa, BASE_T / 2], 'anod', { rot: [0, 0, ang] }),
      box([SL + 6.6, 6.6, 0.4], [SC * ca, SC * sa, BASE_T + 0.05], 'rubber', { nocol: true, rot: [0, 0, ang] }),
      ...screw(BASE_T),
      cyl(10.5, holder, [0, 0, BASE_T + holder / 2], 'z', 'anod'),
      box([6, 8, 6], [0, 11, BASE_T + holder - 8], 'anod', { nocol: true }),
      cyl(6.35, post, [0, 0, bottom + post / 2], 'z', 'steel'),
    ],
    bom: [
      { name: `Ø12.7 mm 接杆 ${post} mm`, thorlabs: `TR${post}/M`, qty: 1 },
      { name: `接杆架 ${holder} mm`, thorlabs: `PH${holder}/M`, qty: 1 },
      { name: '接杆架底座 (带槽)', thorlabs: 'BA1S/M', qty: 1 },
    ],
  }
}

function pillarStd(h: number) {
  const std = [12, 19, 25, 38, 50, 75, 100, 150, 300]
  for (const s of std) if (s >= h - 5) return s
  return 300
}

/** Kinematic mirror mount head; mirror front face at origin, normal +X. */
export function kinematicHead(size: number): Prim[] {
  const W = size <= 13 ? 25 : size <= 26 ? 41 : 76
  const t = size <= 13 ? 5 : size <= 26 ? 7 : 10
  const kr = size <= 13 ? 3 : 4.2
  const kl = size <= 13 ? 12 : size <= 26 ? 18 : 22
  const off = W * 0.34
  const hole = size <= 13 ? 4.5 : size <= 26 ? 8.5 : 17
  return [
    box([t, W, W], [-t / 2 - 0.6, 0, 0], 'anod', { pass: true }),
    box([t, W, W], [-t * 1.5 - 4, 0, 0], 'anod', { pass: true }),
    // through-hole in the back plate: beams transmitted by BS / dichroics pass
    ring(W * 0.62, hole, t, [-t * 1.5 - 4, 0, 0], 'x', 'anod', { hidden: true, nocol: true }),
    ring(W * 0.62, size / 2 - 1, t, [-t / 2 - 0.6, 0, 0], 'x', 'anod', { hidden: true, nocol: true }),
    cyl(kr, kl, [-2 * t - 4 - kl / 2, -off, off], 'x', 'anodSoft'),
    cyl(kr, kl, [-2 * t - 4 - kl / 2, off, -off], 'x', 'anodSoft'),
    cyl(kr * 0.55, kl * 0.5, [-2 * t - 4 - kl * 0.25, -off, off], 'x', 'brass', { nocol: true }),
    cyl(kr * 0.55, kl * 0.5, [-2 * t - 4 - kl * 0.25, off, -off], 'x', 'brass', { nocol: true }),
  ]
}
export const kinematicDrop = (size: number) => (size <= 13 ? 12.5 : size <= 26 ? 20.5 : 38)
export const kinematicAxisX = (size: number) => (size <= 13 ? 6.5 : size <= 26 ? 9 : 14)
