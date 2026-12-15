import type { Project } from '../types'
import { Builder, dirs, TABLE_STD } from './builder'
import { nsProbeArm } from './probeArm'

/**
 * Scheme 1 — reproduction of the paper (Chen et al., LPOR 2024, Fig. S1 + S8):
 * everything in the horizontal plane at 125 mm, the ns pump hits the vertical
 * face of a 0.5 mm copper sheet, the fs probe (SHG 515 nm, fibre-decohered)
 * grazes the face and is imaged by a 20× objective onto a gated ICCD.
 */
export function scheme1(): Project {
  const b = new Builder({ ...TABLE_STD }, 125)
  const H = 125

  // ---------------- pump: ns fibre laser 1064 nm ----------------
  b.head('laserNs', { label: 'NS', at: [200, 300], yaw: 0, note: '纳秒泵浦光 1064 nm, 60 ns, 0.32/0.4 mJ (论文表1)' })
  b.mirror('M1', [350, 300], dirs.px, dirs.py, { part: 'mirNd' })
  b.mirror('M2', [350, 500], dirs.py, dirs.px, { part: 'mirNd', note: 'M1+M2 双镜走光：调节进入物镜的位置与角度' })
  b.mirror('BS1', [520, 500], dirs.px, dirs.ny, { part: 'sampler', mount: 'kmT', op: { R: 0.01, coat: 'C' }, note: '取样 ~1% 给光电探测器 (示波器测泵浦时刻)' })
  b.mounted('lm1', 'filter', { label: 'ND1', at: [520, 445], yaw: -90, op: { type: 'ND2' } })
  b.head('pd', { label: 'PD1', at: [520, 390], yaw: -90 })
  b.head('iris', { label: 'IR1', at: [650, 500], yaw: 0, p: { ap: 12 } })
  b.head('iris', { label: 'IR2', at: [900, 500], yaw: 0, p: { ap: 12 } })
  b.mirror('DM1', [1050, 500], dirs.px, dirs.py, { part: 'dichroic', mount: 'kmT', op: { type: 'SP1000' }, note: '短通二向色镜：反射 1064 泵浦，透过可见光给同轴监视相机' })

  // 5x objective on a 1D stage (pump focusing along Y)
  const st5 = b.place('stage1', { label: 'Z5', at: [1050, 630], yaw: 90, note: '泵浦调焦：沿光轴移动 5× 物镜' })
  const o5 = b.head('objMount', { label: 'OBJ5座', at: [1050, 605], yaw: 90, parent: st5 })
  b.optic('objective', o5, { m: '5xNIR' }, 'OBJ5', 'optic', 'MY5X-822, NA0.14, WD37.5 → 焦点落在铜靶侧面')

  // target: copper sheet on XYZ stage, face towards -Y
  const xyz = b.place('stage3', { label: 'XYZ', at: [1046, 745] })
  b.place('sample', { label: 'Cu', at: [1050, 700], yaw: 90, parent: xyz, p: { face: 'side', fh: H - 104, t: 0.5 } })

  // coaxial white-light monitor (Fig. S1)
  const bsc = b.head('cubeMount', { label: 'BSC座', at: [1050, 420], yaw: 90 })
  b.optic('bsCube', bsc, { band: 'A', R: 0.5 }, 'BSC')
  b.head('led', { label: 'LED', at: [1095, 420], yaw: 0 })
  b.mounted('lm1', 'ach', { label: 'TL1', at: [1050, 380], yaw: -90, op: { f: 200, coat: 'A' } })
  b.head('camera', { label: 'CAM1', at: [1050, 180], yaw: -90, note: '同轴白光相机：对准/监视辐照位置' })

  // ---------------- probe: fs laser → SHG 515 → fibre → grazing illumination ----------------
  nsProbeArm(b, { at: [850, 699.7], yaw: 0 })
  b.head('iris', { label: 'IR3', at: [950, 699.7], yaw: 0, p: { ap: 10 } })

  // imaging: 20x objective on a 1D stage (imaging focus along X), BP515, tube lens, ICCD
  const st20 = b.place('stage1', { label: 'X20', at: [1170, 700], yaw: 180, note: '成像调焦：沿成像光轴移动 20× 物镜，管镜与相机不动 (无限远空间)' })
  const o20 = b.head('objMount', { label: 'OBJ20座', at: [1145, 699.7], yaw: 180, parent: st20 })
  b.optic('objective', o20, { m: '20xNIR' }, 'OBJ20', 'optic', 'MY20X-824, NA0.40, WD20')
  b.optic('filter', o20, { type: 'BP515' }, 'BPF', 'rear', '515 nm 带通装在物镜后的 SM1 套筒里：挡 1064 散射与等离子体自发光')
  b.mounted('lm2', 'ach2', { label: 'TL2', at: [1350, 699.7], yaw: 0, op: { f: 200, coat: 'A' } })
  b.head('ccd', { label: 'ICCD', at: [1550, 699.7], yaw: 0, p: { intens: true }, note: '像增强器门宽 10 ns + 制冷 CCD' })

  return b.build({
    id: 'scheme-1',
    scheme: '方案 1',
    name: '方案 1 · 论文原方案复刻 (水平)',
    desc: '纳秒 1064 nm 泵浦水平入射铜片侧面，飞秒倍频 515 nm 经多模光纤去相干后掠过靶面，20× 物镜 + 带通 + 管镜成像到门控 ICCD。电子延时 (DG) 控制泵浦–探测时间差。',
    notes: [
      {
        title: '与论文对应',
        body: '泵浦：IPG YLPN 纳秒光纤激光 → 取样镜/光电探测器 → 二向色镜 → MY5X-822 (NA0.14) 聚焦到铜片侧面；同轴白光相机监视辐照位置 (图 S1)。探测：PHAROS 飞秒 → 衰减 → 倍频 → 取样/光电探测器 → 多模光纤 → 准直 → 掠过靶面 → MY20X-824 → 515 带通 → 管镜 → ICCD (图 S8)。',
      },
      {
        title: '调焦设计',
        body: '泵浦焦点：5× 物镜装在沿 Y 的一维位移台上，单独调泵浦焦点；成像焦点：20× 物镜装在沿 X 的一维位移台上，管镜与相机固定 (无限远空间，移动物镜不影响成像倍率)。靶材装在 XYZ 位移台上做三维定位。三个自由度互不耦合。',
      },
      {
        title: '复现论文光斑',
        body: '默认按 Ø7 mm、M²=1.5 的纳秒光束计算，5× 物镜焦点处束腰 ≈5.8 µm。论文光斑半径 31 µm (低能流) / 22 µm (高能流)：用 Z5 平移台把焦点离开靶面约 0.35 / 0.24 mm 即可 (概览面板“离焦”实时显示)；或在 NS 参数里填入实际光束直径。',
      },
      {
        title: '注意',
        body: '论文表 3 写探测光 1030 nm，但正文说照明为倍频 515 nm 且带通 ~500 nm，本方案按 515 nm 设计 (同时可挡住 1064 散射与等离子体辐射)。两个光电探测器前需加 ND 衰减，避免饱和。',
      },
    ],
  })
}
