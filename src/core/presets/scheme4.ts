import type { Project } from '../types'
import { Builder, dirs, TABLE_STD } from './builder'

export const S4_DELAY_X0 = 1582.2

/**
 * Scheme 4 — full-function ultrafast diagnostics on the whole 2400 × 1200 table, built on scheme 3:
 *  • dual pump: fs (1030, p) and ns (1064, s) combined on a PBS → periscope → vertical tower
 *  • main probe delay line (300 mm, 0–2 ns) + SHG 515 nm
 *  • dual-frame shadowgraphy: probe split by polarisation, frame 2 goes through a motorised
 *    trombone (0.78–1.78 ns later), recombined, imaged by one objective and split onto two cameras
 *  • plasma-emission spectroscopy: relay lenses image the plume onto a spectrometer fibre
 *  • power monitoring on both attenuators, timing photodiodes on both pumps and the probe
 */
export function scheme4(opts: { x0?: number; pos?: number; tpos?: number } = {}): Project {
  const b = new Builder({ ...TABLE_STD }, 125)
  const HC = 289.7
  const ZS = 124.7
  const T: [number, number] = [1300, 600]

  // ================= fs laser + split =================
  b.place('laserFs', { label: 'FS', at: [480, 985], p: { h: 125, oy: 15, E: 200, rep: 1, tau: 180 } })
  const r1 = b.head('rot1', { label: 'HWP1座', at: [880, 1000], yaw: 0, p: { ang: 13.3 } })
  b.optic('hwp', r1, { wp: 'hwp', lam: 1030 }, 'HWP1', 'optic', '泵浦/探测分光比')
  const pc1 = b.head('cubeMount', { label: 'PBS1座', at: [940, 1000], yaw: 90 })
  b.optic('pbsCube', pc1, { band: 'NIR' }, 'PBS1')

  // ---- fs pump arm ----
  const r2 = b.head('rot1', { label: 'HWP2座', at: [1000, 1000], yaw: 0, p: { ang: 5 } })
  b.optic('hwp', r2, { wp: 'hwp', lam: 1030 }, 'HWP2', 'optic', '飞秒泵浦能量调节')
  const pc2 = b.head('cubeMount', { label: 'PBS2座', at: [1060, 1000], yaw: 0 })
  b.optic('pbsCube', pc2, { band: 'NIR' }, 'PBS2')
  b.head('power', { label: 'PM1', at: [1060, 1095], yaw: 90, note: '功率计接 PBS2 反射口：实时监测被衰减掉的能量' })
  b.mirror('BS3', [1140, 1000], dirs.px, dirs.py, { part: 'sampler', mount: 'kmT', op: { R: 0.01, coat: 'B' } })
  b.mounted('lm1', 'filter', { label: 'ND3', at: [1140, 1050], yaw: 90, op: { type: 'ND2' } })
  b.head('pd', { label: 'PD3', at: [1140, 1100], yaw: 90 })
  b.mirror('M7', [2050, 1000], dirs.px, dirs.ny, { part: 'mirE03' })
  b.mirror('M8', [2050, 300], dirs.ny, dirs.nx, { part: 'mirE03' })

  // ================= ns pump arm (front zone) =================
  b.head('laserNs', { label: 'NS', at: [250, 100], yaw: 0, p: { E: 0.8, rep: 51 }, note: '随机偏振；经 PBS-N 取 s 偏振 (≈50%)，用于与飞秒泵浦偏振合束' })
  const pcn = b.head('cubeMount', { label: 'PBSN座', at: [420, 100], yaw: 0 })
  b.optic('pbsCube', pcn, { band: '1064' }, 'PBS-N')
  b.head('power', { label: 'PM2', at: [520, 100], yaw: 0, note: '纳秒 p 偏振分量 → 功率计' })
  b.mirror('MN1', [420, 170], dirs.py, dirs.px, { part: 'mirNd' })
  b.mirror('BSN', [800, 170], dirs.px, dirs.ny, { part: 'sampler', mount: 'kmT', op: { R: 0.01, coat: 'C' } })
  b.mounted('lm1', 'filter', { label: 'NDN', at: [800, 120], yaw: -90, op: { type: 'ND2' } })
  b.head('pd', { label: 'PDN', at: [800, 70], yaw: -90 })
  b.head('iris', { label: 'IRN1', at: [950, 170], yaw: 0, p: { ap: 14 } })
  b.head('iris', { label: 'IRN2', at: [1250, 170], yaw: 0, p: { ap: 14 } })
  b.mirror('MN3', [1500, 170], dirs.px, dirs.py, { part: 'mirNd' })

  // ================= pump combiner → periscope → tower =================
  const pcp = b.head('cubeMount', { label: 'PBSP座', at: [1500, 300], yaw: -90 })
  b.optic('pbsCube', pcp, { band: 'NIR' }, 'PBS-P', 'optic', '偏振合束：飞秒 (p) 透射 + 纳秒 (s) 反射，两路泵浦共轴，可单独或同时 (双脉冲) 使用')
  b.place('periscope', { label: 'PS', at: [1300, 300], yaw: 180, p: { h1: 125, h2: HC, az: -90 } })
  const tw = b.place('tower', { label: 'TOWER', at: T, yaw: 90, p: { hc: HC, dObj: 70, focus: 0, tubeOff: 70, tubeF: 100, py: 150, pa: -45 } })
  b.optic('dichroic', tw, { type: 'SP1000' }, 'DM1', 'turn', '短通 1000：1030/1064 都向下反射，可见光上行到同轴相机')
  b.optic('objective', tw, { m: '5xNIR' }, 'OBJ5', 'obj')
  b.optic('bsCube', tw, { band: 'A', R: 0.5 }, 'BSC', 'bs')
  b.optic('ach', tw, { f: 100, coat: 'A' }, 'TL1', 'tube')
  b.optic('camera', tw, {}, 'CAM0', 'cam', '同轴监视相机')
  b.optic('led', tw, {}, 'LED', 'led')
  const xyz = b.place('stage3', { label: 'XYZ', at: [T[0] - 4, T[1]] })
  b.place('sample', { label: 'Cu', at: T, yaw: 90, parent: xyz, p: { face: 'up', fh: ZS - 104, t: 0.5 } })

  // ================= probe: delay line + SHG =================
  b.mirror('M3', [940, 880], dirs.ny, dirs.px, { part: 'mirE03' })
  const x0 = opts.x0 ?? S4_DELAY_X0
  const pos = opts.pos ?? 20
  const dl = b.place('stageLong', { label: 'DELAY', at: [x0, 860], p: { travel: 300, pos }, note: '主延迟线：泵浦–探测延时 (6.67 ps/mm)' })
  b.head('retro', { label: 'RR', at: [x0 + pos - 150 - 30.5, 860], yaw: 180, parent: dl, p: { D: 50.8 } })
  b.mirror('M4', [1000, 840], dirs.nx, dirs.ny, { part: 'mirAgH', mount: 'km05' })
  b.mounted('lm1', 'bbo', { label: 'SHG', at: [1000, 790], yaw: -90, op: { eff: 0.3 } })
  b.mirror('DM3', [1000, 720], dirs.ny, dirs.nx, { part: 'dichroic', mount: 'kmT', op: { type: 'LP650' } })
  b.head('dump', { label: 'D3', at: [1000, 680], yaw: -90 })
  b.mirror('M5', [200, 720], dirs.nx, dirs.ny, { part: 'mirAg', note: '探测光绕到激光器前方折返：补偿泵浦长光程，使 t0 落在延迟线行程内' })
  b.mirror('M6', [200, 600], dirs.ny, dirs.px, { part: 'mirAg' })

  // ================= dual-frame module =================
  const r3 = b.head('rot1', { label: 'HWP3座', at: [935, 600], yaw: 0, p: { ang: 22.5 } })
  b.optic('hwp', r3, { wp: 'hwp', lam: 515 }, 'HWP3', 'optic', '旋转 HWP3 调两帧的能量比 (22.5° = 1:1)')
  const pa = b.head('cubeMount', { label: 'PBSA座', at: [1000, 600], yaw: 90 })
  b.optic('pbsCube', pa, { band: 'VIS' }, 'PBS-A', 'optic', '帧 1 (p) 直通，帧 2 (s) 进入长号延迟')
  const pbB = b.head('cubeMount', { label: 'PBSB座', at: [1160, 600], yaw: 0 })
  b.optic('pbsCube', pbB, { band: 'VIS' }, 'PBS-B', 'optic', '两帧重新合束，共轴照明靶面')
  const tpos = opts.tpos ?? 0
  const tb = b.place('stageLong', { label: 'TROMBONE', at: [1080, 395], yaw: -90, p: { travel: 150, pos: tpos }, note: '帧间隔延迟：0.78–1.78 ns 连续可调' })
  const tbb = b.place('bb', { label: 'TB-BB', at: [1080, 470 - tpos], parent: tb, p: { L: 300, W: 150 } })
  b.mirror('MA', [1000, 470 - tpos], dirs.ny, dirs.px, { part: 'mirAg', parent: tbb, p: { post: 'pedestal' } })
  b.mirror('MB', [1160, 470 - tpos], dirs.px, dirs.py, { part: 'mirAg', parent: tbb, p: { post: 'pedestal' } })
  b.head('iris', { label: 'IR3', at: [1225, 600], yaw: 0, p: { ap: 8 } })

  // ================= dual-camera imaging =================
  const st20 = b.place('stage1', { label: 'X20', at: [1420, 600], yaw: 180 })
  const o20 = b.head('objMount', { label: 'OBJ20座', at: [1395, 600], yaw: 180, parent: st20 })
  b.optic('objective', o20, { m: '20xNIR' }, 'OBJ20')
  b.optic('filter', o20, { type: 'BP515' }, 'BPF', 'rear')
  b.mounted('lm2', 'ach2', { label: 'TL2', at: [1560, 600], yaw: 0, op: { f: 200, coat: 'A' } })
  const pcc = b.head('cubeMount', { label: 'PBSC座', at: [1660, 600], yaw: 0 })
  b.optic('pbsCube', pcc, { band: 'VIS' }, 'PBS-C', 'optic', '按偏振把两帧分到两台相机')
  b.head('camera', { label: 'CAM-A', at: [1760, 600], yaw: 0, p: { sensor: 'CS505' }, note: '帧 1 (p)' })
  b.head('camera', { label: 'CAM-B', at: [1660, 700], yaw: 90, p: { sensor: 'CS505' }, note: '帧 2 (s)' })

  // ================= emission spectroscopy =================
  b.mounted('lm1', 'lens', { label: 'CL1', at: [1300, 500], yaw: -90, op: { f: 100, coat: 'A' }, note: '收集透镜：等离子体位于焦点，出射准直' })
  b.mounted('lm1', 'filter', { label: 'SPF', at: [1300, 465], yaw: -90, op: { type: 'SP750' }, note: '挡 1030/1064 散射' })
  b.mirror('MS', [1300, 420], dirs.ny, dirs.px, { part: 'mirAg' })
  b.mounted('lm1', 'lens', { label: 'CL2', at: [1400, 420], yaw: 0, op: { f: 50, coat: 'A' } })
  b.head('specIn', { label: 'SPEC', at: [1450, 420], yaw: 0, note: 'Ø400 µm 光纤 → 光谱仪：时间积分发射光谱 (配 ICCD 光谱仪可做时间分辨)' })

  return b.build({
    id: 'scheme-4',
    scheme: '方案 4',
    name: '方案 4 · 全功能超快诊断平台 (满台面)',
    desc: '在方案 3 的基础上用满 2400×1200 台面：飞秒/纳秒双泵浦偏振合束共用物镜塔；主延迟线 0–2 ns；双帧偏振复用阴影成像 (帧间隔 0.78–1.78 ns)；等离子体发射光谱；双路功率计与三路时序光电探测器。',
    notes: [
      {
        title: '功能分区',
        body: '后排左：飞秒激光与分光；后排右：主延迟线；前排左：纳秒泵浦调理 (偏振、取样、光阑)；中心：物镜塔 + 靶台；中排：双帧模块 (长号延迟)；右侧：双相机成像；前排中：发射光谱收集。',
      },
      {
        title: '双泵浦',
        body: '飞秒泵浦为 p 偏振，从 PBS-P 透射；纳秒泵浦经 PBS-N 取 s 偏振，在 PBS-P 反射。两路共轴进入潜望镜和物镜塔，可单独使用，也可同时使用做“飞秒 + 纳秒”双脉冲实验 (纳秒时刻由 DG 电子延时设定)。',
      },
      {
        title: '为什么没有扩束',
        body: '5× 物镜入瞳仅 Ø11.2 mm (2·f·NA)。纳秒光束 Ø7 mm 经 2× 扩束后 Ø14 mm 会被入瞳截掉 (检查器会报“超出通光孔径”)。若需更小焦斑，换 10×/20× 物镜或最多 1.5× 扩束。',
      },
      {
        title: '双帧阴影成像',
        body: '探测光经 HWP3 + PBS-A 分为两帧：帧 1 (p) 直通，帧 2 (s) 走长号延迟 (电动 150 mm，往返)，在 PBS-B 合束后共轴照明。成像后 PBS-C 按偏振分到 CAM-A / CAM-B，一次激光脉冲得到两个时刻的图像，可直接测冲击波/羽流速度。',
      },
      {
        title: '发射光谱',
        body: 'CL1 (f=100) 收集等离子体发光并准直，SP750 挡掉泵浦散射，CL2 (f=50) 聚焦到 Ø400 µm 光纤 (2:1 缩小)，光纤接光谱仪。检查面板会验证光纤端面与靶点共轭 (对焦)。',
      },
    ],
  })
}
