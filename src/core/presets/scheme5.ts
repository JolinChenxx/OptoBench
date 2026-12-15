import type { Project } from '../types'
import { Builder, dirs, TABLE_STD } from './builder'

/**
 * Scheme 5 — built on scheme 2 (ns pump down the Z axis):
 *  • probe stays coherent (no fibre) → Mach–Zehnder interferometer around the target,
 *    equal 500 mm arms, fringes give the phase shift of plume / shock (electron & gas density)
 *  • 4f relay (f 200 / f 200, 1:1) images the target onto a gated ICCD — large field for mm-size plumes
 *  • focal-spot replica: pick-off + f 150 lens onto a beam profiler (5× copy of the pump focus)
 *  • plasma emission spectroscopy as in scheme 4
 */
export function scheme5(): Project {
  const b = new Builder({ ...TABLE_STD }, 125)
  const HC = 289.7
  const ZS = 124.7
  const T: [number, number] = [1300, 600]

  // ---------------- ns pump on the riser (scheme 2) ----------------
  const rz = b.place('riser', { label: 'RISER', at: [1100, 300], p: { L: 900, W: 300, H: 170 } })
  b.head('laserNs', { label: 'NS', at: [760, 220], H: HC, yaw: 0, parent: rz })
  b.mirror('M1', [880, 220], dirs.px, dirs.py, { part: 'mirNd', H: HC, parent: rz })
  b.mirror('M2', [880, 380], dirs.py, dirs.px, { part: 'mirNd', H: HC, parent: rz })
  b.mirror('BS1', [980, 380], dirs.px, dirs.ny, { part: 'sampler', mount: 'kmT', H: HC, parent: rz, op: { R: 0.01, coat: 'C' } })
  b.mounted('lm1', 'filter', { label: 'ND1', at: [980, 325], H: HC, yaw: -90, parent: rz, op: { type: 'ND2' } })
  b.head('pd', { label: 'PD1', at: [980, 270], H: HC, yaw: -90, parent: rz })
  b.mirror('BSP', [1070, 380], dirs.px, dirs.ny, { part: 'sampler', mount: 'kmT', H: HC, parent: rz, op: { R: 0.01, coat: 'C' }, note: '焦斑复制：取样后用 f=150 透镜聚焦到光斑分析仪，得到与靶面焦斑形状相同、放大 3.75× 的像' })
  b.mounted('lm1', 'lens', { label: 'LP', at: [1070, 330], H: HC, yaw: -90, parent: rz, op: { f: 150, coat: 'C' } })
  b.mounted('lm1', 'filter', { label: 'NDP', at: [1070, 290], H: HC, yaw: -90, parent: rz, op: { type: 'ND2' } })
  b.head('profiler', { label: 'BP', at: [1070, 180], H: HC, yaw: -90, parent: rz })
  b.head('iris', { label: 'IR1', at: [1160, 380], H: HC, yaw: 0, parent: rz, p: { ap: 12 } })
  b.head('iris', { label: 'IR2', at: [1230, 380], H: HC, yaw: 0, parent: rz, p: { ap: 12 } })
  b.mirror('M3', [1300, 380], dirs.px, dirs.py, { part: 'mirNd', H: HC, parent: rz })

  const tw = b.place('tower', { label: 'TOWER', at: T, yaw: 90, p: { hc: HC, dObj: 70, focus: 0, tubeOff: 70, tubeF: 100, py: 150, pa: 45 } })
  b.optic('dichroic', tw, { type: 'SP1000' }, 'DM1', 'turn')
  b.optic('objective', tw, { m: '5xNIR' }, 'OBJ5', 'obj')
  b.optic('bsCube', tw, { band: 'A', R: 0.5 }, 'BSC', 'bs')
  b.optic('ach', tw, { f: 100, coat: 'A' }, 'TL1', 'tube')
  b.optic('camera', tw, {}, 'CAM0', 'cam')
  b.optic('led', tw, {}, 'LED', 'led')
  const xyz = b.place('stage3', { label: 'XYZ', at: [T[0] - 4, T[1]] })
  b.place('sample', { label: 'Cu', at: T, yaw: 90, parent: xyz, p: { face: 'up', fh: ZS - 104, t: 0.5 } })

  // ---------------- coherent fs probe ----------------
  b.place('laserFs', { label: 'FS', at: [480, 985], p: { h: 125, oy: 15, E: 20, rep: 51, tau: 180, t0: 340 } })
  const r1 = b.head('rot1', { label: 'HWP1座', at: [880, 1000], yaw: 0, p: { ang: 10 } })
  b.optic('hwp', r1, { wp: 'hwp', lam: 1030 }, 'HWP1')
  const pc = b.head('cubeMount', { label: 'PBS1座', at: [940, 1000], yaw: 0 })
  b.optic('pbsCube', pc, { band: 'NIR' }, 'PBS1')
  b.head('dump', { label: 'D1', at: [940, 1090], yaw: 90 })
  b.mounted('lm1', 'bbo', { label: 'SHG', at: [1010, 1000], yaw: 0, op: { eff: 0.3 } })
  b.mirror('DM2', [1100, 1000], dirs.px, dirs.ny, { part: 'dichroic', mount: 'kmT', op: { type: 'LP650' } })
  b.head('dump', { label: 'D2', at: [1200, 1000], yaw: 0 })
  b.head('expander', { label: 'BE', at: [1100, 920], yaw: -90, p: { mag: 2, coat: 'A' }, note: '伽利略 2× 扩束 (无实焦点，避免空气击穿)' })
  b.mirror('BS2', [1100, 820], dirs.ny, dirs.px, { part: 'sampler', mount: 'kmT', op: { R: 0.01, coat: 'A' } })
  b.mounted('lm1', 'filter', { label: 'ND2', at: [1160, 820], yaw: 0, op: { type: 'ND1' } })
  b.head('pd', { label: 'PD2', at: [1210, 820], yaw: 0 })

  // ---------------- Mach–Zehnder ----------------
  const c1 = b.head('cubeMount', { label: 'MZ-BS1座', at: [1100, 750], yaw: 90 })
  b.optic('bsCube', c1, { band: 'A', R: 0.5 }, 'MZ-BS1', 'optic', '分束：透射 → 物光臂 (穿过等离子体)，反射 → 参考臂')
  b.mirror('MO', [1100, 600], dirs.ny, dirs.px, { part: 'mirAg' })
  b.head('iris', { label: 'IR3', at: [1200, 600], yaw: 0, p: { ap: 10 } })
  const stR = b.place('stage1', { label: 'ΔL', at: [1450, 750], note: '参考臂光程微调：飞秒脉冲相干长度仅 ~54 µm，两臂需等长' })
  b.mirror('MR', [1450, 750], dirs.px, dirs.ny, { part: 'mirAg', parent: stR })
  const c2 = b.head('cubeMount', { label: 'MZ-BS2座', at: [1450, 600], yaw: 90 })
  b.optic('bsCube', c2, { band: 'A', R: 0.5 }, 'MZ-BS2', 'optic', '合束：微调平台倾角改变条纹间距/方向')
  b.head('dump', { label: 'D3', at: [1450, 545], yaw: -90, note: 'MZ 另一输出口' })

  // ---------------- 4f imaging (1:1) onto gated ICCD ----------------
  b.mounted('lm2', 'ach2', { label: 'L1', at: [1500, 600], yaw: 0, op: { f: 200, coat: 'A' }, note: '4f 中继第一片：靶点在其前焦面' })
  b.mounted('lm1', 'filter', { label: 'BPF', at: [1640, 600], yaw: 0, op: { type: 'BP515' } })
  b.mounted('lm2', 'ach2', { label: 'L2', at: [1900, 600], yaw: 0, op: { f: 200, coat: 'A' } })
  b.head('ccd', { label: 'ICCD', at: [2100, 600], yaw: 0, p: { intens: true }, note: '门控 ICCD：纳秒等离子体自发光很强，需门控 + 515 带通抑制' })

  // ---------------- emission spectroscopy ----------------
  b.mounted('lm1', 'lens', { label: 'CL1', at: [1300, 500], yaw: -90, op: { f: 100, coat: 'A' } })
  b.mounted('lm1', 'filter', { label: 'SPF', at: [1300, 465], yaw: -90, op: { type: 'SP750' } })
  b.mirror('MS', [1300, 425], dirs.ny, dirs.px, { part: 'mirAg' })
  b.mounted('lm1', 'lens', { label: 'CL2', at: [1370, 425], yaw: 0, op: { f: 50, coat: 'A' } })
  b.head('specIn', { label: 'SPEC', at: [1420, 425], yaw: 0 })

  return b.build({
    id: 'scheme-5',
    scheme: '方案 5',
    name: '方案 5 · 纳秒泵浦 + 干涉/光谱诊断',
    desc: '在方案 2 的基础上：探测光保持相干 (不用光纤)，用等臂 Mach–Zehnder 干涉仪 (500 mm/500 mm) 测量羽流与冲击波引起的相位 (密度)；4f 1:1 中继成像到门控 ICCD，大视场覆盖毫米级羽流；增加焦斑复制监测与等离子体发射光谱。',
    notes: [
      {
        title: '干涉测量',
        body: '物光臂：MZ-BS1 → MO → 掠过靶面 → MZ-BS2；参考臂：MZ-BS1 → MR → MZ-BS2。两臂几何长度相同 (各 500 mm)，ΔL 平台微调零光程差 (飞秒脉冲相干长度 ≈ 54 µm)。合束后在 ICCD 上形成条纹，等离子体/冲击波使条纹弯曲，用 Abel 反演得到电子密度/气体密度分布。',
      },
      {
        title: '与论文方案的取舍',
        body: '论文为了消除干涉条纹使用了多模光纤；本方案反其道而行之，主动利用相干性做干涉测量。若只需要阴影图，挡住参考臂即可退化为普通阴影成像。',
      },
      {
        title: '焦斑复制',
        body: 'BSP 取样 1% 经 f=150 透镜聚焦到光斑分析仪，其焦斑是靶面焦斑的 150/40 = 3.75 倍放大像，可在实验中实时监测光斑形状和能量稳定性。',
      },
    ],
  })
}
