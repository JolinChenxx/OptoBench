import { Matrix4, Vector3 } from 'three'
import { getPart } from '../catalog/parts'
import type { Params, Project } from '../types'
import { Builder, dirs, TABLE_STD } from '../presets/builder'

/**
 * Single-ns-laser pump–probe module with a frequency-doubled (532 nm) probe
 * (user project, not an example).
 *
 * Everything sits on one 900 × 600 breadboard (LBTEK MBB-6090) so the module can be
 * lifted and moved as a unit; parts are spaced with comfortable gaps.
 *  - input: any laser → M1 → λ/2 → M2; irises IR2 (pump line) and IR3 (vertical board)
 *    define the module axis (swap the laser = re-steer through the two irises)
 *  - λ/2 + PBS split: p → pump (~80 %), s → probe (~20 %)
 *  - pump: vertical breadboard periscope P1/P2, 45° turning mirror TM, straight down
 *    through a focusing lens in an XY translator onto the sample (Z axis);
 *    flip mirror FP sends the pump into a power meter when raised
 *  - probe: sampler + PD (timing) → M3 → L1 focus → BBO (1064→532, kinematic mount for
 *    phase matching) → dichroic (532 reflected / 1064 to dump) → L2 recollimates the 532 →
 *    multimode fibre (delay + speckle removal) → horizontal graze over the sample →
 *    5× objective → filter wheel (532 bandpass) → tube lens → camera
 *  - observation: camera + lens looking down at 45° from above (+X side), LED from −X
 *  - delay generator next to the laser, trigger cables to laser / cameras / PD
 */
const Z_P = 150 // probe / module beam height (world)
const Z_S = Z_P - 0.3 // sample surface
const YS = 900 // pump-down / probe line (world y)
const XS = 1950 // sample x
const STAND = 85 // distance of the vertical-board beam plane from the board face
const Z_TOP = 310 // pump periscope top
const X_P1 = 1700 // periscope x
const X_PBS = 1560 // splitter x
const Y_SHG = 760 // probe doubling line

export function nsCompactProject(): Project {
  const b = new Builder({ ...TABLE_STD }, Z_P)

  // ---------------- module base ----------------
  const bb = b.place('bb', { label: 'BB', at: [1900, 850], p: { L: 900, W: 600, type: 'alu' }, note: '模块底板 900×600 (麓邦 MBB-6090)：整套光路可整体搬移；右前、左后留有扩展孔位' })

  // ---------------- laser (outside the module, replaceable) + delay generator ----------------
  b.head('laserNs', {
    label: 'NS',
    at: [1180, 700],
    yaw: 0,
    p: { pol: 'h' },
    note: '纳秒激光器 (示例 1064 nm)：换激光器时只需调 M1/M2 让新光束穿过 IR2、IR3 两个光阑。λ/2+PBS 调分光比需要线偏振输出；随机偏振激光器 PBS 固定 50:50',
  })
  b.place('dg', { label: 'DG', at: [1260, 1010], yaw: 180, note: '数字延时发生器：A 触发激光器，B 触发阴影成像相机曝光，C 触发观察相机；PD 信号接示波器作时间参考。实际可放在台边仪器架上' })

  // ---------------- input steering + split ----------------
  b.mirror('M1', [1500, 700], dirs.px, dirs.py, { part: 'mirNd', parent: bb, note: '输入导向镜 1 (换激光器时调 M1/M2 让光同时穿过 IR2、IR3)' })
  const hw = b.head('rot1', { label: 'HWP1座', at: [1500, 790], yaw: 90, parent: bb, p: { ang: 13.3 } })
  b.optic('hwp', hw, { wp: 'hwp', lam: 1064 }, 'HWP1', 'optic', 'λ/2：旋转改变泵浦/探测能量比 (13.3° → 约 80% 泵浦 / 20% 探测)')
  b.mirror('M2', [1500, YS], dirs.py, dirs.px, { part: 'mirNd', parent: bb, note: '输入导向镜 2' })
  const pc = b.head('cubeMount', { label: 'PBS1座', at: [X_PBS, YS], yaw: 90, parent: bb })
  b.optic('pbsCube', pc, { band: '1064' }, 'PBS1', 'optic', 'PBS：透射 p → 泵浦，反射 s → 探测')
  b.head('iris', { label: 'IR2', at: [1630, YS], yaw: 0, parent: bb, p: { ap: 10 }, note: '模块光轴参考光阑 1 (泵浦)' })

  // ---------------- vertical breadboard (pump down + observation) ----------------
  const vb = b.place('vbb', { label: 'VB', at: [1900, YS + STAND + 6.35], parent: bb, p: { L: 600, H: 300, z0: 0 }, note: '竖直面包板 600×300 (麓邦 MBB-3060 + VB-300-P2)，正面朝 −Y；板面元件的光路平面在 y = 900 (离板面 85 mm)' })
  const face = b.surface(vb, 'front')
  const inv = new Matrix4().copy(face).invert()
  /** a head on the board face whose optical centre is at world (x, YS, z); yaw in the face plane */
  const onFace = (part: string, label: string, x: number, z: number, yaw: number, p: Params = {}, note?: string) => {
    const def = getPart(part)
    const l = new Vector3(x, YS, z).applyMatrix4(inv)
    const ax = def.axisX ? def.axisX({ ...p }) : 0
    const r = (yaw * Math.PI) / 180
    return b.add(part, { label, x: +(l.x - ax * Math.cos(r)).toFixed(3), y: +(l.y - ax * Math.sin(r)).toFixed(3), yaw, p: { h: +l.z.toFixed(3), ...p }, parent: vb, attach: 'front', note })
  }

  const P1 = onFace('km1', 'P1座', X_P1, Z_P, 135)
  b.optic('mirNd', P1, {}, 'P1', 'optic', '潜望镜下镜：水平 → 竖直向上')
  const FP = onFace('flip', 'FP座', X_P1, 230, -135, { down: true }, '翻折镜：平时放下；翻起时把泵浦打进功率计测单脉冲能量')
  b.optic('mirNd', FP, {}, 'FP')
  onFace('power', 'PM', 1615, 230, 180, {}, '泵浦能量计 (FP 翻起时使用)')
  const P2 = onFace('km1', 'P2座', X_P1, Z_TOP, -45)
  b.optic('mirNd', P2, {}, 'P2', 'optic', '潜望镜上镜：竖直 → 水平 (+X)')
  onFace('iris', 'IR3', 1780, Z_TOP, 0, { ap: 10 }, '模块光轴参考光阑 2：新激光器调 M1/M2 使光同时穿过 IR2、IR3')
  const TM = onFace('km1', 'TM座', XS, Z_TOP, -135)
  b.optic('mirNd', TM, {}, 'TM', 'optic', '45° 转折镜：泵浦沿 −Z 竖直向下')
  const FL = onFace('txy', 'FL座', XS, Z_S + 100, -90, {}, 'XY 平移透镜架：横向微调焦点位置')
  b.optic('lens', FL, { f: 100, coat: 'C' }, 'FL', 'optic', '聚焦透镜 f=100 (1064 nm 选麓邦 B 膜)')

  // observation: camera + lens on the +X side looking down at 45°, LED from −X at 45°
  const d1 = 100 / Math.SQRT2,
    d2 = 200 / Math.SQRT2
  const OL = onFace('lm1', 'OL座', XS + d1, Z_S + d1, 45)
  b.optic('lens', OL, { f: 50, coat: 'A' }, 'OL', 'optic', '观察镜头 f=50，物距 = 像距 = 100 mm (1:1)')
  onFace('camera', 'OBS', XS + d2, Z_S + d2, 45, {}, '斜上方 45° 观察相机：看样品表面状态 / 烧蚀坑 / 熔融')
  onFace('led', 'LED', XS - 115 / Math.SQRT2, Z_S + 115 / Math.SQRT2, 135, {}, '白光照明 (与观察相机镜面对称)')

  // ---------------- sample ----------------
  const xyz = b.place('stage3', { label: 'XYZ', at: [XS - 4, YS], parent: bb, note: 'XYZ 手动台 (麓邦 LS90-25C3)：Z 轴把样品表面对到探测光下 0.3 mm' })
  b.place('sample', { label: 'S', at: [XS, YS], yaw: 90, parent: xyz, p: { face: 'up', fh: +(Z_S - 12.7 - 104).toFixed(2), t: 0.5 } })

  // ---------------- probe: sampler/PD → SHG 1064→532 → fibre delay → graze → imaging ----------------
  b.mirror('BS', [X_PBS, 830], dirs.ny, dirs.px, { part: 'sampler', mount: 'lm1', parent: bb, op: { R: 0.01, coat: 'C' }, note: '取样 1% → PD 记录脉冲时刻' })
  b.head('pd', { label: 'PD', at: [1640, 830], yaw: 0, parent: bb })
  b.mirror('M3', [X_PBS, Y_SHG], dirs.ny, dirs.px, { part: 'mirNd', parent: bb, note: '探测光转向倍频段' })
  const l1 = b.head('lm1', { label: 'L1座', at: [1620, Y_SHG], yaw: 0, parent: bb })
  b.optic('lens', l1, { f: 100, coat: 'C' }, 'L1', 'optic', '把基频聚焦到晶体附近提高倍频效率')
  const sh = b.head('km1', { label: 'SHG座', at: [1710, Y_SHG], yaw: 0, parent: bb })
  b.optic('bbo', sh, { cut: 1064, eff: 0.003, L: 1 }, 'SHG', 'optic', 'BBO I 类 1064→532：放在焦点前约 10 mm，用镜架旋钮调相位匹配角')
  b.mirror('DM', [1770, Y_SHG], dirs.px, dirs.ny, { part: 'dichroic', mount: 'lm1', parent: bb, op: { type: 'HS532' }, note: '谐波分离镜 (麓邦 HDM10-C2)：532 反射向下，残余 1064 透射到收集器' })
  b.head('dump', { label: 'D1', at: [1860, Y_SHG], yaw: 0, parent: bb, note: '残余 1064 收集器' })
  const l2 = b.head('lm1', { label: 'L2座', at: [1770, 705], yaw: -90, parent: bb })
  b.optic('lens', l2, { f: 100, coat: 'A' }, 'L2', 'optic', '只对 532 重新准直 (离 L1 焦点 100 mm)')
  const fout = b.head('fiberOut', { label: 'FC-out', at: [XS - 60, YS], yaw: 0, parent: bb, p: { f: 11 }, note: '532 探测光准直输出 (光纤沿 −Y 引出)，水平掠过样品表面' })
  const fin = b.head('fiberIn', { label: 'FC-in', at: [1770, 640], yaw: -90, parent: bb, p: { fc: 25, core: 200, na: 0.22, len: 2000 }, note: '多模光纤：长度决定延时 (2 m ≈ 10 ns；换跳线即改延时)，同时去相干' })
  b.items.find((i) => i.id === fin)!.link = fout
  const st = b.place('stage1', { label: 'FOC', at: [XS + 120, YS], yaw: 180, parent: bb, note: '成像调焦 (麓邦 LS90-25C1)' })
  const om = b.head('objMount', { label: 'OBJ座', at: [XS + 95, YS], yaw: 180, parent: st })
  b.optic('objective', om, { m: '5xNIR' }, 'OBJ5')
  const fw = b.head('fwheel', { label: 'FW', at: [XS + 158, YS], yaw: 0, parent: st, p: { pos: 1 }, note: '6 位滤光片转轮 (在调焦台上，处于无限远空间)：532 带通挡掉泵浦散射和等离子体光，ND 调亮度' })
  b.optic('filter', fw, { type: 'BP532' }, 'BP532', 'optic')
  b.optic('filter', fw, { type: 'ND1' }, 'ND1', 'f2')
  b.optic('filter', fw, { type: 'ND2' }, 'ND2', 'f3')
  const tl = b.head('lm1', { label: 'TL座', at: [XS + 228, YS], yaw: 0, parent: bb })
  b.optic('lens', tl, { f: 100, coat: 'A' }, 'TL', 'optic', '管镜 f=100 → 成像 2.5×')
  b.head('camera', { label: 'CAM', at: [XS + 328, YS], yaw: 0, parent: bb, note: '阴影成像相机 (532 探测脉冲即快门)' })

  return {
    ...b.build({
      id: `nsc${Date.now().toString(36)}`,
      name: '单纳秒激光 · Z 向泵浦模块 (532 探测)',
      desc: '只用 1 台纳秒激光器：λ/2+PBS 分出泵浦和探测。泵浦经竖直面包板潜望、45° 转折后沿 −Z 竖直向下聚焦到样品；探测光经 BBO 倍频到 532 nm、多模光纤延时后水平掠过样品表面做阴影成像；样品斜上方 45° 另有观察相机；延时发生器统一触发。整套在一块 900×600 面包板上，可整体搬移，换激光器只需重新对准两个光阑。',
      scheme: '自定义',
      notes: [
        {
          title: '光路一览',
          body: '纳秒激光 → M1 → λ/2 → M2 → PBS1：透射 p 光 (约 80%) 为泵浦，经 IR2 → 竖直面包板 P1 向上 → (FP 翻折镜) → P2 → IR3 → TM 45° 向下 → FL f=100 聚焦到样品 (Z 轴竖直入射)。反射 s 光 (约 20%) 为探测：BS 取样 1% 给 PD → M3 → L1 聚焦 → BBO 倍频 → DM 分出 532 (残余 1064 进 D1) → L2 准直 → 进光纤 → 2 m 多模光纤 → 从样品左侧水平射出、在表面上方 0.3 mm 掠过 → 5× 物镜 → 滤光片转轮 (532 带通) → f=100 管镜 → 相机 (2.5× 阴影成像)。样品右上方 45° 有 1:1 观察相机，左上方 45° LED 照明。',
        },
        {
          title: '倍频 (532 探测)',
          body: '纳秒脉冲峰值功率低，倍频效率取决于晶体处的功率密度：L1 把光聚到晶体附近 (晶体放在焦点前约 10 mm，避免损伤)，用 SHG 镜架旋钮调相位匹配角、用 λ/2 调探测分光比来调 532 强度。阴影成像只需 µJ 级以下，模型里按 0.3% 效率计算，用转轮里的 ND 再衰减。',
        },
        {
          title: '时序与延时发生器',
          body: '泵浦与探测来自同一个脉冲，光学延时由光程差决定，主要来自 2 m 光纤 (光纤中约 4.9 ns/m)，换不同长度的 SMA 跳线即可改变，概览“时序”实时显示 Δt。延时发生器 DG 负责：A 通道触发激光，B 通道在探测脉冲到达前打开阴影相机曝光，C 通道触发观察相机 (烧蚀前 / 后对比)，PD 信号接示波器校准 t₀。3D 视图中的黄色虚线是触发线。',
        },
        {
          title: '换激光器',
          body: '激光器放在模块外，只要输出高度调到 150 mm：① 调 M1 让光穿过 IR2，② 调 M2 让光穿过 IR3，反复两三次即可。随波长更换的件：λ/2 波片、PBS、反射镜膜层、透镜增透膜、倍频晶体 (切割角)、二向色镜和带通滤光片。随机偏振激光 PBS 固定 50:50。',
        },
        {
          title: '扩展位',
          body: '底板右前角、左后部，竖直面包板两端和背面都留有空孔位：可加第二台激光器 (在 PBS1 处换二向色镜合束)、发射光谱 (光纤探头对准样品)、偏振 / 干涉成像，或把 FL 换成物镜。滤光片转轮还有 3 个空位。',
        },
        {
          title: '按麓邦下单前注意',
          body: '① 1" 镜架用 AMM-1B (顶丝夹持)：麓邦 1" 反射镜厚 6 mm，AMM-1A 只能装 ≤3.9 mm。② 1064 nm 透镜选 B 膜 (麓邦 C 膜不含 1064)。③ 倍频晶体、532 带通滤光片、延时发生器若麓邦没有，按 BOM“其它”列的规格选购。④ 观察相机斜 45° 看水平样品，景深很浅，需要整片清晰可在 OL 前加光阑。',
        },
      ],
    }),
  }
}
