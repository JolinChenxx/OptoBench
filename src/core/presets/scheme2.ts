import type { Project } from '../types'
import { Builder, dirs, TABLE_STD } from './builder'
import { nsProbeArm } from './probeArm'

/**
 * Scheme 2 — the pump comes down the Z axis: the pump optics sit on a riser
 * (beam at 289.7 mm), a vertical objective tower folds the beam down through a
 * 5× objective onto a copper sheet lying face-up on an XYZ stage. The fs probe
 * grazes 0.3 mm above the surface and is imaged horizontally.
 */
export function scheme2(): Project {
  const b = new Builder({ ...TABLE_STD }, 125)
  const HC = 289.7 // turning-mirror height so that the 5x focal plane is at 124.7 mm
  const ZS = 124.7 // target surface height (probe axis at 125)

  // ---------------- pump on a riser ----------------
  const rz = b.place('riser', { label: 'RISER', at: [1100, 300], p: { L: 900, W: 300, H: 170 }, note: '增高架：泵浦光路整体抬高到 289.7 mm' })
  b.head('laserNs', { label: 'NS', at: [760, 220], H: HC, yaw: 0, parent: rz })
  b.mirror('M1', [880, 220], dirs.px, dirs.py, { part: 'mirNd', H: HC, parent: rz })
  b.mirror('M2', [880, 380], dirs.py, dirs.px, { part: 'mirNd', H: HC, parent: rz })
  b.mirror('BS1', [980, 380], dirs.px, dirs.ny, { part: 'sampler', mount: 'kmT', H: HC, parent: rz, op: { R: 0.01, coat: 'C' } })
  b.mounted('lm1', 'filter', { label: 'ND1', at: [980, 325], H: HC, yaw: -90, parent: rz, op: { type: 'ND2' } })
  b.head('pd', { label: 'PD1', at: [980, 270], H: HC, yaw: -90, parent: rz })
  b.head('iris', { label: 'IR1', at: [1080, 380], H: HC, yaw: 0, parent: rz, p: { ap: 12 } })
  b.head('iris', { label: 'IR2', at: [1200, 380], H: HC, yaw: 0, parent: rz, p: { ap: 12 } })
  b.mirror('M3', [1300, 380], dirs.px, dirs.py, { part: 'mirNd', H: HC, parent: rz, note: 'M2+M3 走光：使泵浦沿塔轴进入' })

  // ---------------- vertical objective tower ----------------
  const tw = b.place('tower', {
    label: 'TOWER',
    at: [1300, 600],
    yaw: 90,
    p: { hc: HC, dObj: 70, focus: 0, tubeOff: 70, tubeF: 100, py: 150, pa: -45 },
    note: '竖直调焦塔：Z 位移台只移动物镜 (无限远空间)，转折镜固定，调焦不改变光路',
  })
  b.optic('dichroic', tw, { type: 'SP1000' }, 'DM1', 'turn', '短通：1064 向下反射，可见光向上透过给同轴相机')
  b.optic('objective', tw, { m: '5xNIR' }, 'OBJ5', 'obj')
  b.optic('bsCube', tw, { band: 'A', R: 0.5 }, 'BSC', 'bs')
  b.optic('ach', tw, { f: 100, coat: 'A' }, 'TL1', 'tube')
  b.optic('camera', tw, {}, 'CAM1', 'cam', '同轴相机 2.5×，俯视靶面')
  b.optic('led', tw, {}, 'LED', 'led')

  // ---------------- target lying flat ----------------
  const xyz = b.place('stage3', { label: 'XYZ', at: [1296, 600] })
  b.place('sample', { label: 'Cu', at: [1300, 600], yaw: 90, parent: xyz, p: { face: 'up', fh: ZS - 104, t: 0.5 } })

  // ---------------- probe ----------------
  nsProbeArm(b, { at: [1050, 600], yaw: 0 })
  b.head('iris', { label: 'IR3', at: [1160, 600], yaw: 0, p: { ap: 10 } })
  const st20 = b.place('stage1', { label: 'X20', at: [1420, 600], yaw: 180, note: '成像调焦' })
  const o20 = b.head('objMount', { label: 'OBJ20座', at: [1395, 600], yaw: 180, parent: st20 })
  b.optic('objective', o20, { m: '20xNIR' }, 'OBJ20')
  b.optic('filter', o20, { type: 'BP515' }, 'BPF', 'rear')
  b.mounted('lm2', 'ach2', { label: 'TL2', at: [1600, 600], yaw: 0, op: { f: 200, coat: 'A' } })
  b.head('ccd', { label: 'ICCD', at: [1800, 600], yaw: 0, p: { intens: true } })

  return b.build({
    id: 'scheme-2',
    scheme: '方案 2',
    name: '方案 2 · Z 轴下打 (纳秒泵浦)',
    desc: '泵浦光路放在增高架上 (光轴 289.7 mm)，经竖直调焦塔 45° 二向色镜向下，通过 5× 物镜聚焦到平放在 XYZ 台上的铜片表面；探测光在表面上方 0.3 mm 掠过，水平成像。',
    notes: [
      {
        title: '相对方案 1 的改进',
        body: '靶面水平放置，熔融物/颗粒在重力作用下行为更真实，样品更换方便 (直接放在台面上)；探测光沿表面掠过，阴影成像同时看到冲击波、等离子体羽流与飞溅；物镜塔把同轴观察相机直接集成在泵浦光轴上。',
      },
      {
        title: '调焦与对准',
        body: '泵浦焦点：塔上 Z 位移台只移动物镜 (转折镜固定)，无限远空间内移动物镜不会使光束偏离；靶面高度用 XYZ 台 Z 轴对准探测光 (让探测光中心高出表面 ~0.3 mm)；成像焦点：20× 物镜沿 X 平移。三者解耦。',
      },
      {
        title: '高度链',
        body: '靶面 124.7 mm + WD 37.5 + 物镜长 57.5 = 物镜肩面 219.7 mm；肩面上方 70 mm 为 45° 转折镜 → 泵浦光轴 289.7 mm = 增高架 170 mm + 标准接杆 119.7 mm。',
      },
    ],
  })
}
