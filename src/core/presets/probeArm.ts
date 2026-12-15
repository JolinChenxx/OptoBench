import { Builder, dirs } from './builder'

/** Shared probe arm of schemes 1/2: fs laser → attenuator → SHG → sampler → multimode fibre. Returns fibre output id. */
export function nsProbeArm(b: Builder, out: { at: [number, number]; yaw: number }, t0 = 340) {
  b.place('laserFs', { label: 'FS', at: [480, 985], p: { h: 125, oy: 15, E: 20, rep: 51, tau: 180, t0 }, note: '论文表3：1030 nm, 180 fs, 20 µJ, 51 kHz' })
  const r1 = b.head('rot1', { label: 'HWP1座', at: [880, 1000], yaw: 0, p: { ang: 10 } })
  b.optic('hwp', r1, { wp: 'hwp', lam: 1030 }, 'HWP1')
  const pc = b.head('cubeMount', { label: 'PBS1座', at: [940, 1000], yaw: 0 })
  b.optic('pbsCube', pc, { band: 'NIR' }, 'PBS1', 'optic', 'λ/2 + PBS：连续可调衰减')
  b.head('dump', { label: 'D1', at: [940, 1090], yaw: 90 })
  b.mounted('lm1', 'bbo', { label: 'SHG', at: [1010, 1000], yaw: 0, op: { eff: 0.3 }, note: '倍频 1030→515 nm' })
  b.mirror('DM2', [1100, 1000], dirs.px, dirs.ny, { part: 'dichroic', mount: 'kmT', op: { type: 'LP650' } })
  b.head('dump', { label: 'D2', at: [1200, 1000], yaw: 0, note: '残余 1030 基频' })
  b.mirror('BS2', [1100, 920], dirs.ny, dirs.px, { part: 'sampler', mount: 'kmT', op: { R: 0.01, coat: 'A' } })
  b.mounted('lm1', 'filter', { label: 'ND2', at: [1150, 920], yaw: 0, op: { type: 'ND1' } })
  b.head('pd', { label: 'PD2', at: [1200, 920], yaw: 0 })
  const fout = b.head('fiberOut', { label: 'FC-out', at: out.at, yaw: out.yaw, p: { f: 11 } })
  const fin = b.head('fiberIn', { label: 'FC-in', at: [1100, 860], yaw: -90, p: { fc: 25, core: 200, na: 0.22, len: 1000 }, note: '多模光纤去相干，消除干涉条纹 (论文图 S9)' })
  b.items.find((i) => i.id === fin)!.link = fout
  return fout
}
