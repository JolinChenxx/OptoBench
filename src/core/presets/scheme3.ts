import type { Project } from '../types'
import { Builder, dirs, TABLE_STD } from './builder'

/** Delay-line base position (stage centre X) — tuned so t0 sits at stage pos ≈ 20 mm. */
export const S3_DELAY_X0 = 1688.5

/**
 * Scheme 3 — femtosecond pump–probe built on scheme 2:
 * one fs laser is split by λ/2 + PBS into pump (→ periscope → vertical tower → target)
 * and probe (→ motorised retro-reflector delay line → SHG 515 nm → grazing shadowgraph).
 * The delay is optical (6.67 ps per mm of stage travel), so no gated camera is needed.
 */
export function scheme3(opts: { x0?: number; pos?: number } = {}): Project {
  const b = new Builder({ ...TABLE_STD }, 125)
  const HC = 289.7
  const ZS = 124.7

  // ---------------- source + split ----------------
  b.place('laserFs', {
    label: 'FS',
    at: [480, 985],
    p: { h: 125, oy: 15, E: 200, rep: 1, tau: 180 },
    note: '同一台飞秒激光同时产生泵浦与探测：两路天然同步，抖动 ≈ 0',
  })
  const r1 = b.head('rot1', { label: 'HWP1座', at: [880, 1000], yaw: 0, p: { ang: 13.3 } })
  b.optic('hwp', r1, { wp: 'hwp', lam: 1030 }, 'HWP1', 'optic', '旋转 HWP1 调节泵浦/探测分光比 (当前 ~80:20)')
  const pc1 = b.head('cubeMount', { label: 'PBS1座', at: [940, 1000], yaw: 90 })
  b.optic('pbsCube', pc1, { band: 'NIR' }, 'PBS1', 'optic', '透射 p 光 → 泵浦；反射 s 光 → 探测')

  // ---------------- pump arm (fixed path, folded to balance the delay line) ----------------
  const r2 = b.head('rot1', { label: 'HWP2座', at: [1000, 1000], yaw: 0, p: { ang: 5 } })
  b.optic('hwp', r2, { wp: 'hwp', lam: 1030 }, 'HWP2', 'optic', '泵浦能量连续调节')
  const pc2 = b.head('cubeMount', { label: 'PBS2座', at: [1060, 1000], yaw: 0 })
  b.optic('pbsCube', pc2, { band: 'NIR' }, 'PBS2')
  b.head('dump', { label: 'D2', at: [1060, 1090], yaw: 90 })
  b.mirror('BS3', [1140, 1000], dirs.px, dirs.py, { part: 'sampler', mount: 'kmT', op: { R: 0.01, coat: 'B' } })
  b.mounted('lm1', 'filter', { label: 'ND3', at: [1140, 1050], yaw: 90, op: { type: 'ND2' } })
  b.head('pd', { label: 'PD3', at: [1140, 1100], yaw: 90 })
  b.mirror('M7', [1700, 1000], dirs.px, dirs.ny, { part: 'mirE03' })
  b.mirror('M8', [1700, 950], dirs.ny, dirs.nx, { part: 'mirE03', note: 'M7/M8 折返：补偿延迟线的光程，使零延时落在位移台行程起点附近' })
  b.place('periscope', { label: 'PS', at: [1250, 950], yaw: 180, p: { h1: 125, h2: HC, az: 90 }, note: '潜望镜把泵浦从 125 mm 升到 289.7 mm，并转向 -Y 进入物镜塔' })

  const tw = b.place('tower', {
    label: 'TOWER',
    at: [1250, 600],
    yaw: -90,
    p: { hc: HC, dObj: 70, focus: 0, tubeOff: 70, tubeF: 100, py: 150, pa: 45 },
  })
  b.optic('mirE03', tw, {}, 'TM', 'turn', '飞秒泵浦用介质膜镜转折 (同轴相机看不到时可换短通二向色镜 DMSP1000)')
  b.optic('objective', tw, { m: '5xNIR' }, 'OBJ5', 'obj')

  const xyz = b.place('stage3', { label: 'XYZ', at: [1246, 600] })
  b.place('sample', { label: 'Cu', at: [1250, 600], yaw: 90, parent: xyz, p: { face: 'up', fh: ZS - 104, t: 0.5 } })

  // ---------------- probe arm: delay line ----------------
  b.mirror('M3', [940, 880], dirs.ny, dirs.px, { part: 'mirE03' })
  const x0 = opts.x0 ?? S3_DELAY_X0
  const pos = opts.pos ?? 20
  const dl = b.place('stageLong', { label: 'DELAY', at: [x0, 860], p: { travel: 300, pos }, note: '电动延迟线：双程，1 mm = 6.67 ps；300 mm 行程 ≈ 2 ns 扫描窗口' })
  b.head('retro', { label: 'RR', at: [x0 + pos - 150 - 30.5, 860], yaw: 180, parent: dl, p: { D: 50.8 }, note: '空心回射器：出射光与入射光严格平行，平台移动时光斑不漂移' })
  b.mirror('M4', [1000, 840], dirs.nx, dirs.ny, { part: 'mirAgH', mount: 'km05', note: '½" 镜拾取返回光，与入射光错开 40 mm' })
  b.mounted('lm1', 'bbo', { label: 'SHG', at: [1000, 790], yaw: -90, op: { eff: 0.3 } })
  b.mirror('DM3', [1000, 720], dirs.ny, dirs.nx, { part: 'dichroic', mount: 'kmT', op: { type: 'LP650' } })
  b.head('dump', { label: 'D3', at: [1000, 680], yaw: -90, note: '残余 1030' })
  b.mirror('M5', [900, 720], dirs.nx, dirs.ny, { part: 'mirAg' })
  b.mirror('M6', [900, 600], dirs.ny, dirs.px, { part: 'mirAg' })
  b.mirror('BS4', [980, 600], dirs.px, dirs.ny, { part: 'sampler', mount: 'kmT', op: { R: 0.01, coat: 'A' } })
  b.mounted('lm1', 'filter', { label: 'ND4', at: [980, 550], yaw: -90, op: { type: 'ND1' } })
  b.head('pd', { label: 'PD4', at: [980, 500], yaw: -90 })
  b.head('iris', { label: 'IR3', at: [1100, 600], yaw: 0, p: { ap: 8 } })

  // ---------------- imaging ----------------
  const st20 = b.place('stage1', { label: 'X20', at: [1370, 600], yaw: 180 })
  const o20 = b.head('objMount', { label: 'OBJ20座', at: [1345, 600], yaw: 180, parent: st20 })
  b.optic('objective', o20, { m: '20xNIR' }, 'OBJ20')
  b.optic('filter', o20, { type: 'BP515' }, 'BPF', 'rear')
  b.mounted('lm2', 'ach2', { label: 'TL2', at: [1550, 600], yaw: 0, op: { f: 200, coat: 'A' } })
  b.head('camera', { label: 'CAM2', at: [1750, 600], yaw: 0, p: { sensor: 'CS505' }, note: '飞秒探测本身就是 180 fs 的“快门”，普通 CMOS 即可，无需门控 ICCD' })

  return b.build({
    id: 'scheme-3',
    scheme: '方案 3',
    name: '方案 3 · 飞秒泵浦–探测 (光学延迟线)',
    desc: '一台飞秒激光经 λ/2+PBS 分成泵浦与探测。泵浦经潜望镜升高后进入竖直物镜塔下打靶面；探测经 300 mm 电动延迟线 (回射器双程, 0–2 ns) 后倍频为 515 nm，掠过靶面阴影成像。',
    notes: [
      {
        title: '延迟线设计',
        body: '空心回射器装在 300 mm 电动平台上，入射与出射光相距 40 mm，由 ½" 镜拾取返回光。回射器保证出射光与入射光平行，只要入射光平行于导轨，扫描时靶面光斑不漂移 (可在“分析”面板做扫描漂移检查)。M7/M8 折返补偿光程，零延时 t0 位于滑台 ~20 mm 处，正延时可扫到 ~1.9 ns。',
      },
      {
        title: '为什么不用光纤',
        body: '论文用多模光纤去相干。但 1 m、NA 0.22 阶跃多模光纤的模式色散约 55 ps，会把 180 fs 探测脉冲展宽到几十 ps，飞秒时间分辨率完全丧失。本方案改用 515 nm 带通 + 适当离焦/小孔径照明抑制干涉条纹；若条纹严重，可在探测光路插入毛玻璃 (会降低能量)。',
      },
      {
        title: '调试流程',
        body: '① 用 PD3/PD4 + 示波器粗找零点 (±50 ps)；② 在靶面放 BBO 薄片或用空气等离子体透射率变化精确找 t0；③ 调 HWP1 改分光比、HWP2 改泵浦能量；④ 塔上 Z 台调泵浦焦点，X20 台调成像焦点。',
      },
    ],
  })
}
