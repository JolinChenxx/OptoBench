import type { BomLine, OpticDef, ParamDef, Params, PartDef, Prim, SlotDef, SurfaceDef, V3 } from '../types'
import { honeyFor, mbbFor, vendorFor } from './vendors'
import { box, cyl, kinematicAxisX, kinematicDrop, kinematicHead, ring, shift } from './geo'

// ---------------------------------------------------------------------------
// small helpers
// ---------------------------------------------------------------------------
const num = (
  key: string,
  label: string,
  def: number,
  min: number,
  max: number,
  step = 1,
  unit = 'mm',
  extra: Partial<ParamDef> = {},
): ParamDef => ({ key, label, type: 'number', def, min, max, step, unit, ...extra })
const sel = (key: string, label: string, def: string | number, options: [string | number, string][], extra: Partial<ParamDef> = {}): ParamDef => ({
  key,
  label,
  type: 'select',
  def,
  options: options.map(([v, l]) => ({ v, l })),
  ...extra,
})
const bool = (key: string, label: string, def: boolean): ParamDef => ({ key, label, type: 'bool', def })

const N = (p: Params, k: string, d = 0) => (typeof p[k] === 'number' ? (p[k] as number) : Number(p[k] ?? d))
const S = (p: Params, k: string, d = '') => String(p[k] ?? d)
const B = (p: Params, k: string) => !!p[k]

const X: V3 = [1, 0, 0]
const UPZ: V3 = [0, 0, 1]
const SQ = Math.SQRT1_2

// Mitutoyo objectives (parfocal 95 mm, M26 x 0.706)
export const OBJECTIVES: Record<string, { name: string; pn: string; mag: number; f: number; na: number; wd: number; band: string }> = {
  '5xNIR': { name: 'M Plan Apo NIR 5×', pn: 'MY5X-822', mag: 5, f: 40, na: 0.14, wd: 37.5, band: '480–1800 nm' },
  '10xNIR': { name: 'M Plan Apo NIR 10×', pn: 'MY10X-823', mag: 10, f: 20, na: 0.26, wd: 31.0, band: '480–1800 nm' },
  '20xNIR': { name: 'M Plan Apo NIR 20×', pn: 'MY20X-824', mag: 20, f: 10, na: 0.4, wd: 20.0, band: '480–1800 nm' },
  '50xNIR': { name: 'M Plan Apo NIR 50×', pn: 'MY50X-825', mag: 50, f: 4, na: 0.42, wd: 17.0, band: '480–1800 nm' },
  '10xVIS': { name: 'M Plan Apo 10×', pn: 'MY10X-803', mag: 10, f: 20, na: 0.28, wd: 34.0, band: '可见' },
  '20xVIS': { name: 'M Plan Apo 20×', pn: 'MY20X-804', mag: 20, f: 10, na: 0.42, wd: 20.0, band: '可见' },
}

const PCX: Record<number, string> = {
  25.4: 'LA1951',
  50: 'LA1131',
  75: 'LA1608',
  100: 'LA1509',
  150: 'LA1433',
  200: 'LA1708',
  250: 'LA1461',
  300: 'LA1484',
  500: 'LA1908',
}
const PCV: Record<number, string> = { [-50]: 'LC1715', [-75]: 'LC1582', [-100]: 'LC1120' }
const COAT: Record<string, [number, number]> = { A: [350, 700], B: [650, 1050], C: [1050, 1700] }

const OPTIC_FIT_D25 = 'd25'

// ---------------------------------------------------------------------------
// PLATFORMS
// ---------------------------------------------------------------------------
const breadboard: PartDef = {
  id: 'bb',
  kind: 'platform',
  cat: 'platform',
  name: '光学面包板',
  sub: 'M6 · 25 mm 孔距 · 铝 / 蜂窝',
  icon: 'board',
  desc: '铝合金面包板 (12.7 mm) 或不锈钢蜂窝面包板 (50 mm，更稳)，M6 螺纹孔 25 mm 孔距。用于局部模块化搭建，可整体移动。',
  params: [
    sel('L', '长 (X)', 300, [[150, '150'], [300, '300'], [450, '450'], [600, '600'], [900, '900'], [1200, '1200']]),
    sel('W', '宽 (Y)', 300, [[150, '150'], [300, '300'], [450, '450'], [600, '600'], [900, '900']]),
    sel('type', '类型', 'alu', [
      ['alu', '铝面包板 12.7 mm'],
      ['honey', '不锈钢蜂窝 50 mm'],
    ]),
  ],
  build: (p) => {
    const t = p.type === 'honey' ? 50 : 12.7
    return [box([N(p, 'L'), N(p, 'W'), t], [0, 0, t / 2], p.type === 'honey' ? 'steel' : 'board')]
  },
  surfaces: (p) => [
    {
      id: 'top',
      label: '顶面',
      frame: { p: [0, 0, p.type === 'honey' ? 50 : 12.7] },
      size: [N(p, 'L'), N(p, 'W')],
      holes: { pitch: 25, offset: [12.5, 12.5] },
    },
  ],
  bom: (p) => {
    const L = N(p, 'L'),
      W = N(p, 'W')
    if (p.type === 'honey') {
      const op = honeyFor(L, W)
      return [{ name: `不锈钢蜂窝面包板 ${L}×${W}×50 mm`, other: '蜂窝面包板 (同类)', lbtek: op ?? '无此尺寸，选相近 OP 系列', qty: 1 }]
    }
    return [{ name: `铝面包板 ${L}×${W}×12.7 mm`, thorlabs: `MB${L / 10}${W / 10}/M`, qty: 1 }]
  },
}

const riser: PartDef = {
  id: 'riser',
  kind: 'platform',
  cat: 'platform',
  name: '增高架 (面包板 + 立柱)',
  sub: '高度可调 · Ø25 立柱',
  icon: 'riser',
  desc: '面包板由 4 根 Ø25 mm 立柱支撑，用于把一段光路整体抬高（例如竖直下打方案中的泵浦光路）。',
  params: [
    sel('L', '长 (X)', 450, [[300, '300'], [450, '450'], [600, '600'], [900, '900']]),
    sel('W', '宽 (Y)', 300, [[150, '150'], [300, '300'], [450, '450'], [600, '600']]),
    num('H', '台面高度', 150, 50, 400, 1),
  ],
  build: (p) => {
    const L = N(p, 'L'),
      W = N(p, 'W'),
      H = N(p, 'H')
    const legs: Prim[] = []
    const ix = L / 2 - 37.5,
      iy = W / 2 - 37.5
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        legs.push(cyl(12.5, H - 12.7, [sx * ix, sy * iy, (H - 12.7) / 2], 'z', 'anod'))
        legs.push(box([40, 40, 6], [sx * ix, sy * iy, 3], 'anod', { nocol: true }))
      }
    return [box([L, W, 12.7], [0, 0, H - 6.35], 'board'), ...legs]
  },
  surfaces: (p) => [
    {
      id: 'top',
      label: '顶面',
      frame: { p: [0, 0, N(p, 'H')] },
      size: [N(p, 'L'), N(p, 'W')],
      holes: { pitch: 25, offset: [12.5, 12.5] },
    },
  ],
  bom: (p) => [
    { name: `铝面包板 ${p.L}×${p.W}×12.7 mm`, thorlabs: `MB${N(p, 'L') / 10}${N(p, 'W') / 10}/M`, qty: 1 },
    { name: `Ø25 mm 立柱 ${Math.round(N(p, 'H') - 12.7)} mm`, thorlabs: 'RS-series /M', qty: 4, note: '高度不足部分用 RS 垫片' },
    { name: '立柱夹具', thorlabs: 'CF125C/M', qty: 4 },
  ],
}

const stage1: PartDef = {
  id: 'stage1',
  kind: 'platform',
  cat: 'stage',
  name: '一维手动位移台',
  sub: '25 mm 行程 · 千分尺',
  icon: 'stage',
  pn: { thorlabs: 'PT1/M' },
  desc: '交叉滚柱导轨手动平移台，台面 M6 孔。可用于物镜/靶面调焦。',
  params: [num('pos', '位置', 12.5, 0, 25, 0.01, 'mm', { live: true })],
  build: (p) => {
    const d = N(p, 'pos') - 12.5
    return [
      box([100, 76, 16], [0, 0, 8], 'anod'),
      box([76, 76, 13], [d, 0, 22.5], 'anod', { carriage: true }),
      cyl(5, 28, [-64, 0, 14], 'x', 'steel', { nocol: true }),
      cyl(9, 22, [-88, 0, 14], 'x', 'anodSoft', { nocol: true }),
    ]
  },
  surfaces: (p) => [
    { id: 'top', label: '滑台面', frame: { p: [N(p, 'pos') - 12.5, 0, 29] }, size: [76, 76], holes: { pitch: 25, offset: [0, 0] } },
  ],
  bom: () => [{ name: '一维平移台 25 mm 行程 (含千分尺)', thorlabs: 'PT1/M', qty: 1 }],
}

const stage3: PartDef = {
  id: 'stage3',
  kind: 'platform',
  cat: 'stage',
  name: 'XYZ 三维位移台',
  sub: '3 × 25 mm 行程',
  icon: 'stage3',
  pn: { thorlabs: 'PT3/M' },
  desc: '三轴手动平移台，用于放置靶材 / 样品夹具，独立调节 X/Y/Z。',
  params: [
    num('x', 'X', 0, -12.5, 12.5, 0.01, 'mm', { live: true }),
    num('y', 'Y', 0, -12.5, 12.5, 0.01, 'mm', { live: true }),
    num('z', 'Z', 0, -12.5, 12.5, 0.01, 'mm', { live: true }),
  ],
  build: (p) => {
    const x = N(p, 'x'),
      y = N(p, 'y'),
      z = N(p, 'z')
    return [
      box([110, 110, 16], [0, 0, 8], 'anod'),
      box([96, 96, 14], [x, 0, 23], 'anod', { carriage: true }),
      box([90, 90, 14], [x, y, 37], 'anod', { carriage: true }),
      box([16, 86, 60 + z], [x - 37, y, 44 + (60 + z) / 2], 'anod', { carriage: true }),
      box([76, 76, 12], [x + 4, y, 98 + z], 'anod', { carriage: true }),
      cyl(9, 22, [-72, 0, 10], 'x', 'anodSoft', { nocol: true }),
      cyl(9, 22, [x, -64, 30], 'y', 'anodSoft', { nocol: true }),
      cyl(9, 22, [x - 37, y - 50, 80 + z], 'y', 'anodSoft', { nocol: true }),
    ]
  },
  surfaces: (p) => [
    {
      id: 'top',
      label: '载物台',
      frame: { p: [N(p, 'x') + 4, N(p, 'y'), 104 + N(p, 'z')] },
      size: [76, 76],
      holes: { pitch: 25, offset: [0, 0] },
    },
  ],
  bom: () => [{ name: 'XYZ 三轴平移台 25 mm 行程', thorlabs: 'PT3/M', qty: 1 }],
}

const stageLong: PartDef = {
  id: 'stageLong',
  kind: 'platform',
  cat: 'stage',
  name: '电动长行程位移台',
  sub: '延迟线 · 150 / 300 mm',
  icon: 'rail',
  pn: { thorlabs: 'LTS300/M' },
  desc: '步进电机长行程平移台，配合回射器构成光学延迟线。双程光路：延迟 = 2 × 位移 / c (≈ 6.67 ps/mm)。',
  params: [
    sel('travel', '行程', 300, [[150, '150 mm (LTS150/M)'], [300, '300 mm (LTS300/M)']]),
    num('pos', '滑台位置', 50, 0, 300, 0.01, 'mm', { live: true }),
  ],
  build: (p) => {
    const T = N(p, 'travel')
    const L = T + 240
    const pos = Math.min(N(p, 'pos'), T) - T / 2
    return [
      box([L, 96, 42], [0, 0, 21], 'anod'),
      box([L - 30, 40, 2], [0, 0, 43], 'steel', { nocol: true }),
      box([100, 100, 16], [pos, 0, 52], 'anod', { carriage: true }),
      box([60, 70, 50], [-L / 2 - 30, 0, 25], 'anodSoft'),
    ]
  },
  surfaces: (p) => {
    const T = N(p, 'travel')
    return [
      {
        id: 'top',
        label: '滑台面',
        frame: { p: [Math.min(N(p, 'pos'), T) - T / 2, 0, 60] },
        size: [100, 100],
        holes: { pitch: 25, offset: [0, 0] },
      },
    ]
  },
  bom: (p) => [{ name: `电动平移台 ${p.travel} mm 行程 (含控制器)`, thorlabs: N(p, 'travel') === 150 ? 'LTS150/M' : 'LTS300/M', qty: 1 }],
}

const labjack: PartDef = {
  id: 'labjack',
  kind: 'platform',
  cat: 'stage',
  name: '升降台',
  sub: '7"×4" 台面 · 行程 57.4 mm',
  icon: 'jack',
  pn: { thorlabs: 'L490/M' },
  params: [num('H', '台面高度 (近似)', 90, 65, 122.4, 0.1, 'mm', { live: true })],
  build: (p) => {
    const H = N(p, 'H')
    return [
      box([178, 102, 12], [0, 0, 6], 'anod'),
      box([178, 102, 12], [0, 0, H - 6], 'anod', { carriage: true }),
      box([140, 8, H - 26], [0, 0, H / 2], 'steel', { nocol: true }),
      cyl(8, 40, [0, 70, 30], 'y', 'anodSoft', { nocol: true }),
    ]
  },
  surfaces: (p) => [{ id: 'top', label: '台面', frame: { p: [0, 0, N(p, 'H')] }, size: [178, 102], holes: { pitch: 25 } }],
  bom: () => [{ name: '剪式升降台', thorlabs: 'L490/M', qty: 1 }],
}

// Vertical breadboard: a breadboard stood on edge with two right-angle supports behind it.
// Front face (normal −Y of the item) and back face (+Y) both carry M6 holes; on either face the
// local X runs along the board and local Y points up, so "Y" on a face is height.
const vbb: PartDef = {
  id: 'vbb',
  kind: 'platform',
  cat: 'platform',
  name: '竖直面包板',
  sub: '立式 · 前后两面 M6 / 25 mm',
  icon: 'vboard',
  desc: '竖直放置的面包板 (带直角支撑)，用于光路升降、潜望、竖直面上排布光路。前、后两面都可安装：面上的 X 沿板长方向，Y 向上 (高度)。镜架的接杆垂直于板面伸出，“光轴高度”即光轴到板面的距离。',
  params: [
    sel('L', '长 (沿板)', 300, [[150, '150'], [300, '300'], [450, '450'], [600, '600'], [900, '900']]),
    sel('H', '高', 300, [[150, '150'], [300, '300'], [450, '450'], [600, '600']]),
    num('z0', '底边离台面', 0, 0, 300, 5, 'mm'),
  ],
  build: (p) => {
    const L = N(p, 'L'),
      H = N(p, 'H'),
      z0 = N(p, 'z0'),
      t = 12.7
    // LBTEK VB-300 / VB-450 (Thorlabs VB01/M, VB01B/M): triangular 19 mm-thick brackets
    const big = H + z0 > 330
    const bh = big ? 450 : 300,
      foot = big ? 230 : 150
    const sh = Math.min(bh, z0 + H)
    const sup = (x: number): Prim[] => [
      box([19, 30, sh], [x, t / 2 + 15, sh / 2], 'anod'),
      box([19, foot, 19], [x, t / 2 + foot / 2, 9.5], 'anod'),
      // hypotenuse web (visual)
      box([12, 8, Math.hypot(foot - 30, sh - 19)], [x, t / 2 + 15 + (foot - 30) / 2, 19 + (sh - 19) / 2], 'anod', {
        nocol: true,
        rot: [(Math.atan2(foot - 30, sh - 19) * 180) / Math.PI, 0, 0],
      }),
    ]
    return [
      box([L, t, H], [0, 0, z0 + H / 2], 'board'),
      ...sup(-L / 2 + 40),
      ...sup(L / 2 - 40),
    ]
  },
  surfaces: (p) => {
    const L = N(p, 'L'),
      H = N(p, 'H'),
      z0 = N(p, 'z0')
    return [
      { id: 'front', label: '正面', frame: { p: [0, -6.35, z0 + H / 2], r: [90, 0, 0] }, size: [L, H], holes: { pitch: 25, offset: [12.5, 12.5] } },
      { id: 'back', label: '背面', frame: { p: [0, 6.35, z0 + H / 2], r: [90, 0, 180] }, size: [L, H], holes: { pitch: 25, offset: [12.5, 12.5] } },
    ]
  },
  bom: (p) => {
    const L = N(p, 'L'),
      H = N(p, 'H')
    const big = H + N(p, 'z0') > 330
    const mbb = mbbFor(L, H)
    return [
      { name: `铝面包板 ${L}×${H}×12.7 mm (竖放)`, thorlabs: `MB${L / 10}${H / 10}/M`, lbtek: mbb ?? '无此尺寸，选相近 MBB', qty: 1 },
      { name: `面包板竖直支架 ${big ? 450 : 300} mm 高 (一对)`, thorlabs: big ? 'VB01B/M' : 'VB01/M', qty: 1, note: '每个支架 4 颗 M6 螺丝固定面包板' },
    ]
  },
}

const bracket: PartDef = {
  id: 'bracket',
  kind: 'platform',
  cat: 'platform',
  name: '直角安装板',
  sub: '竖直安装面',
  icon: 'bracket',
  pn: { thorlabs: 'AP90/M' },
  desc: '把元件安装到竖直面上（例如竖直放置的位移台）。竖直面朝 +X。',
  params: [],
  build: () => [box([12.7, 100, 100], [6.35, 0, 50], 'anod'), box([100, 100, 12.7], [50, 0, 6.35], 'anod'), box([6, 6, 80], [40, 44, 46], 'anod', { nocol: true })],
  surfaces: () => [
    { id: 'face', label: '竖直面', frame: { p: [12.7, 0, 56], r: [0, 90, 0] }, size: [100, 100], holes: { pitch: 25 } },
    { id: 'top', label: '底板', frame: { p: [56, 0, 12.7] }, size: [88, 100], holes: { pitch: 25 } },
  ],
  bom: () => [{ name: '直角安装板', thorlabs: 'AP90/M', qty: 1 }],
}

// ---------------------------------------------------------------------------
// HEAD MOUNTS (post mounted)
// ---------------------------------------------------------------------------
const tipTilt = [num('tx', '俯仰旋钮', 0, -4, 4, 0.01, '°'), num('ty', '偏摆旋钮', 0, -4, 4, 0.01, '°')]

const kmMount = (id: string, size: number, pn: string, fits: string, name: string): PartDef => ({
  id,
  kind: 'head',
  cat: 'mount',
  name,
  sub: `Ø${size} mm 光学件 · 运动学调节`,
  icon: 'kmount',
  pn: { thorlabs: pn },
  fits: undefined,
  params: [...tipTilt],
  head: () => kinematicHead(size),
  drop: () => kinematicDrop(size),
  axisX: () => kinematicAxisX(size),
  slots: (p) => [{ id: 'optic', label: `Ø${size} 镜位`, frame: { p: [0, 0, 0], r: [0, -N(p, 'tx'), N(p, 'ty')] }, accepts: [fits] }],
  bom: () => [{ name: `${name}`, thorlabs: pn, qty: 1 }],
})

const km1 = kmMount('km1', 25.4, 'KM100', 'd25', '1" 运动学镜架')
const kmT: PartDef = {
  id: 'kmT',
  kind: 'head',
  cat: 'mount',
  name: '1" 透射型运动学镜架',
  sub: '薄环夹持 · 底部调节 · 45° 分光/二向色用',
  icon: 'kmount',
  desc: '镜片装在薄环内，调节机构在下方，透射光 (45° 入射) 不会被背板遮挡。用于取样镜、二向色镜、平板分光镜。',
  params: [...tipTilt],
  head: () => [
    ring(19, 12.2, 6, [-3, 0, 0], 'x', 'anod'),
    box([8, 20, 10], [-3, 0, -22], 'anod'),
    box([22, 36, 8], [-9, 0, -30], 'anod'),
    cyl(4.2, 16, [-26, 12, -30], 'x', 'anodSoft', { nocol: true }),
    cyl(4.2, 16, [-26, -12, -30], 'x', 'anodSoft', { nocol: true }),
  ],
  drop: () => 34,
  axisX: () => 9,
  slots: (p) => [{ id: 'optic', label: 'Ø25.4 镜位', frame: { p: [0, 0, 0], r: [0, -N(p, 'tx'), N(p, 'ty')] }, accepts: ['d25'] }],
  bom: () => [{ name: '1" 透射型运动学镜架 (中空薄环)', other: 'Thorlabs/麓邦/大恒 同类 (透射型)', qty: 1 }],
}

const km05 = kmMount('km05', 12.7, 'KM05/M', 'd12', '½" 运动学镜架')

// ---------------------------------------------------------------------------
// FLIP MOUNTS (LBTEK drawings, research 2026-12-05)
// ---------------------------------------------------------------------------
// TMR90: the optic plate tips 90° down ALONG the beam about a transverse horizontal hinge.
// Optic frame: mirror face at origin, normal +X. Post face 31.1 below the optic centre.
const TMR_HINGE: V3 = [-9, 0, -16]
const rotY90 = (pr: Prim, h: V3): Prim => {
  const x = pr.pos[0] - h[0],
    z = pr.pos[2] - h[2]
  return { ...pr, pos: [h[0] - z, pr.pos[1], h[2] + x] as V3, rot: [0, -90, 0] as V3 }
}
const flipMount: PartDef = {
  id: 'flip',
  kind: 'head',
  cat: 'mount',
  name: '1" 翻折镜架 (沿光轴向下)',
  sub: '麓邦 TMR90 · 90° 下翻 · 切换光路',
  icon: 'flip',
  pn: { lbtek: 'TMR90' },
  desc: '麓邦 TMR90：镜片板绕下方横向铰链沿光轴方向翻下 90°。翻起时反射 (俯仰/偏摆 ±3°)，放下后镜片平躺在光轴下方，光束直接通过；复位重复性 <60″。光轴离接杆面 31.1 mm，放下后最高点约在光轴下 6 mm (粗光束注意擦边)。用于两条光路快速切换。',
  params: [bool('down', '放下 (让光通过)', false), num('tx', '俯仰旋钮', 0, -3, 3, 0.01, '°'), num('ty', '偏摆旋钮', 0, -3, 3, 0.01, '°')],
  head: (p) => {
    const plate: Prim[] = [ring(16, 11.75, 8, [-4, 0, 0], 'x', 'anod'), box([8, 12, 12], [-4, 0, -12], 'anod'), cyl(2.6, 8, [-12, 10, 10], 'x', 'brass', { nocol: true })]
    return [
      box([27.9, 32, 13], [-9, 0, -31.1 + 6.5], 'anod'),
      cyl(2.5, 32, TMR_HINGE, 'y', 'steel', { nocol: true }),
      ...(p.down ? plate.map((pr) => rotY90(pr, TMR_HINGE)) : plate),
    ]
  },
  drop: () => 31.1,
  axisX: () => 9,
  slots: (p) =>
    p.down
      ? [{ id: 'optic', label: 'Ø25.4 镜位 (已放下)', frame: { p: [TMR_HINGE[0] - 16, 0, TMR_HINGE[2] + 9], r: [0, -90, 0] }, accepts: ['d25'] }]
      : [{ id: 'optic', label: 'Ø25.4 镜位', frame: { p: [0, 0, 0], r: [0, -N(p, 'tx'), N(p, 'ty')] }, accepts: ['d25'] }],
  bom: () => [{ name: '1" 翻折镜架 (沿光轴下翻 90°)', lbtek: 'TMR90', other: 'Thorlabs 无直接对应 (可用 FM90/M + KM100 组合)', qty: 1 }],
}

// TMF series: the holder swings 90° SIDEWAYS in its own plane about a hinge parallel to the
// beam (for filters / lenses / ND that must be taken out of the beam). Optic normal +X.
const TMF = [
  { id: 'flipS05', size: 12.7, fits: 'd12', R: 10.8, D: 12.7, axis: 31.1, hinge: 12, ap: 11.4, lb: 'TMF05-90', th: undefined, thread: 'SM05' },
  { id: 'flipS', size: 25.4, fits: 'd25', R: 15.25, D: 12.7, axis: 37.4, hinge: 12, ap: 23, lb: 'TMF-90', th: 'TRF90/M', thread: 'SM1' },
  { id: 'flipS2', size: 50.8, fits: 'd50', R: 27.95, D: 15.2, axis: 63.6, hinge: 19.1, ap: 48.3, lb: 'TMF2-90', th: undefined, thread: 'SM2' },
]
const rotX90 = (pr: Prim, zh: number): Prim => {
  const y = pr.pos[1],
    z = pr.pos[2] - zh
  return { ...pr, pos: [pr.pos[0], -z, zh + y] as V3, rot: [90, 0, 0] as V3 }
}
const flipSide = (t: (typeof TMF)[number]): PartDef => {
  const zh = -t.axis + t.hinge // hinge height in the optic frame
  return {
    id: t.id,
    kind: 'head',
    cat: 'mount',
    name: `Ø${t.size} 侧翻安装座`,
    sub: `麓邦 ${t.lb} · 90° 侧翻 · ${t.thread}`,
    icon: 'flip',
    pn: { lbtek: t.lb, thorlabs: t.th },
    desc: `麓邦 ${t.lb}：${t.thread} 内螺纹座绕平行于光束的铰链在自身平面内侧翻 90° (两端定位)，用于把滤光片 / 透镜 / ND 移入或移出光路。光轴离接杆面 ${t.axis} mm，翻开后镜片中心向一侧移开 ${(t.axis - t.hinge).toFixed(1)} mm。`,
    params: [bool('down', '翻开 (移出光路)', false)],
    head: (p) => {
      const plate: Prim[] = [ring(t.R, t.ap / 2, t.D, [0, 0, 0], 'x', 'anod'), box([t.D, 6, Math.max(1, -zh - t.R)], [0, 0, (zh - t.R) / 2], 'anod')]
      return [box([t.D, 12, t.hinge], [0, 0, -t.axis + t.hinge / 2], 'anod'), cyl(2, t.D + 2, [0, 0, zh], 'x', 'steel', { nocol: true }), ...(p.down ? plate.map((pr) => rotX90(pr, zh)) : plate)]
    },
    drop: () => t.axis,
    axisX: () => 0,
    slots: (p) => [p.down ? { id: 'optic', label: `Ø${t.size} 镜位 (已翻开)`, frame: { p: [0, zh, zh], r: [90, 0, 0] }, accepts: [t.fits] } : { id: 'optic', label: `Ø${t.size} 镜位`, frame: { p: [0, 0, 0] }, accepts: [t.fits] }],
    bom: () => [{ name: `Ø${t.size} 90° 侧翻安装座`, lbtek: t.lb, thorlabs: t.th, qty: 1 }],
  }
}
const [flipS05, flipS, flipS2] = TMF.map(flipSide)

// EM-TMF1 / EM-TMF2: motorised sideways flipper (integrated controller), Ø25.4 / Ø50.8 holder.
const EMTMF = [
  { id: 'flipM', size: 25.4, fits: 'd25', R: 15.25, axis: 92.1, r: 42.1, lb: 'EM-TMF1', th: 'MFF101/M' },
  { id: 'flipM2', size: 50.8, fits: 'd50', R: 28, axis: 109.1, r: 59.1, lb: 'EM-TMF2', th: 'MFF102/M' },
]
const flipMotor = (t: (typeof EMTMF)[number]): PartDef => {
  const zh = -t.r
  return {
    id: t.id,
    kind: 'head',
    cat: 'mount',
    name: `Ø${t.size} 电动翻转安装座`,
    sub: `麓邦 ${t.lb} · 电动 0°/90° · 50 µrad`,
    icon: 'flip',
    pn: { lbtek: t.lb, thorlabs: t.th },
    desc: `麓邦 ${t.lb}：电机驱动的 90° 侧翻安装座 (控制器集成，15 V，手持按钮 / PC / SMA 触发)，重复性 50 µrad，单次 0.5–2.8 s。光轴离底面 ${t.axis} mm，翻开后镜片中心向一侧移开 ${t.r} mm、下降 ${t.r} mm。`,
    params: [bool('down', '翻开 (移出光路)', false)],
    head: (p) => {
      const plate: Prim[] = [ring(t.R, t.R - 3.5, 10, [0, 0, 0], 'x', 'anod'), box([8, 8, t.r - t.R], [0, 0, (zh - t.R) / 2], 'anod')]
      return [box([31, 30, t.axis - t.r - 2], [0, 0, -t.axis + (t.axis - t.r - 2) / 2], 'anod'), cyl(6, 14, [0, 0, zh], 'x', 'anodSoft'), ...(p.down ? plate.map((pr) => rotX90(pr, zh)) : plate)]
    },
    drop: () => t.axis,
    axisX: () => 0,
    slots: (p) => [p.down ? { id: 'optic', label: `Ø${t.size} 镜位 (已翻开)`, frame: { p: [0, zh, zh], r: [90, 0, 0] }, accepts: [t.fits] } : { id: 'optic', label: `Ø${t.size} 镜位`, frame: { p: [0, 0, 0] }, accepts: [t.fits] }],
    bom: () => [{ name: `Ø${t.size} 电动翻转安装座 (含控制器)`, lbtek: t.lb, thorlabs: t.th, qty: 1 }],
  }
}
const [flipM, flipM2] = EMTMF.map(flipMotor)

// TXY1-N: 1" XY translating lens mount (±1 mm), centred axis 26.9 above the post face.
const txy: PartDef = {
  id: 'txy',
  kind: 'head',
  cat: 'mount',
  name: '1" XY 平移透镜架',
  sub: '麓邦 TXY1-N · X/Y ±1 mm',
  icon: 'lmount',
  pn: { lbtek: 'TXY1-N', thorlabs: 'LM1XY/M' },
  desc: '麓邦 TXY1-N：Ø25.4 透镜可在垂直光轴的平面内 X/Y 各平移 ±1 mm (0.2 mm/圈)，用于透镜 / 针孔 / 光纤耦合的横向对中。最大镜片厚 7.5 mm。',
  params: [
    { ...num('dx', '横向平移', 0, -1, 1, 0.01, 'mm'), live: true },
    { ...num('dy', '竖向平移', 0, -1, 1, 0.01, 'mm'), live: true },
  ],
  head: () => [
    ring(25, 12.8, 15.9, [0, 0, 0], 'x', 'anod'),
    box([15.9, 40, 6], [0, 0, -26.9 + 3], 'anod'),
    cyl(3.5, 8, [0, 30, 0], 'y', 'anodSoft', { nocol: true }),
    cyl(3.5, 8, [0, 0, 30], 'z', 'anodSoft', { nocol: true }),
  ],
  drop: () => 26.9,
  axisX: () => 0,
  slots: (p) => [{ id: 'optic', label: 'Ø25.4 镜位 (可平移)', frame: { p: [0, N(p, 'dx'), N(p, 'dy')] }, accepts: ['d25'] }],
  bom: () => [{ name: '1" XY 平移透镜架', lbtek: 'TXY1-N', thorlabs: 'LM1XY/M', qty: 1 }],
}

// FWM6C: six-position Ø25.4 filter wheel (30 mm cage), active filter 28 above the mounting face.
const FW_R = 27.3 // filter pitch radius (from the 97 mm indexed height and Ø83.4 sweep)
const filterWheel: PartDef = {
  id: 'fwheel',
  kind: 'head',
  cat: 'filter',
  name: '6 位滤光片转轮',
  sub: '麓邦 FWM6C · 6×Ø25.4 · 60° 定位',
  icon: 'filter',
  pn: { lbtek: 'FWM6C' },
  desc: '麓邦 FWM6C：6 个 SM1 滤光片位，60° 间隔定位。“当前位”滑块转动转轮，处在光路中的滤光片随之切换 (其余 5 个位置也可装滤光片)。滤光片最大厚度 6.4 mm。',
  params: [{ ...num('pos', '当前位', 1, 1, 6, 1, ''), live: true }],
  head: (p) => {
    const a = ((N(p, 'pos', 1) - 1) * 60 * Math.PI) / 180
    return [
      cyl(41.7, 6, [0, 0, FW_R], 'x', 'anod', { pass: true }),
      cyl(6, 12, [0, 0, FW_R], 'x', 'steel', { nocol: true }),
      box([12, 76, 10], [-10, 0, FW_R + 30], 'anod', { nocol: true }),
      box([29, 50, 14], [0, 0, -28 + 7], 'anod'),
      box([6, 12, 8], [0, 41.7 * Math.sin(a), FW_R - 41.7 * Math.cos(a)], 'brass', { nocol: true }),
    ]
  },
  drop: () => 28,
  axisX: () => 0,
  slots: (p) =>
    [1, 2, 3, 4, 5, 6].map((k) => {
      const th = (k - N(p, 'pos', 1)) * 60
      const t = (th * Math.PI) / 180
      return { id: k === 1 ? 'optic' : `f${k}`, label: `滤光片位 ${k}${Math.abs(th) < 1 ? ' (光路中)' : ''}`, frame: { p: [0, FW_R * Math.sin(t), FW_R - FW_R * Math.cos(t)], r: [th, 0, 0] }, accepts: ['d25'] }
    }),
  bom: () => [{ name: '6 位手动滤光片转轮 (30 mm 笼式)', lbtek: 'FWM6C', qty: 1 }],
}

// RP-1A: manual rotation stage with micrometer (360° coarse, ±5° fine); platform 25.5 high.
const rotStage: PartDef = {
  id: 'rotstage',
  kind: 'platform',
  cat: 'stage',
  name: '手动旋转台',
  sub: '麓邦 RP-1A · 360° + 微分 ±5°',
  icon: 'stage',
  pn: { lbtek: 'RP-1A' },
  desc: '麓邦 RP-1A：Ø68.5 旋转台面，360° 粗调 + 微分头 ±5° 细调 (0.02°/格)，台面高 25.5 mm，中心 SM1 通孔。“转角”滑块旋转台面，上面的元件随之转动。',
  params: [{ ...num('ang', '转角', 0, -180, 180, 0.1, '°'), live: true }],
  build: () => [box([64, 64, 15], [0, 0, 7.5], 'anod'), cyl(34.25, 10.5, [0, 0, 20.25], 'z', 'anod'), cyl(4, 26, [44, -20, 10], 'x', 'steel', { nocol: true })],
  surfaces: (p) => [{ id: 'top', label: '旋转台面', frame: { p: [0, 0, 25.5], r: [0, 0, N(p, 'ang')] }, size: [60, 60], holes: { pitch: 25, offset: [0, 0] } }],
  bom: () => [{ name: '手动旋转台 (带微分头)', lbtek: 'RP-1A', qty: 1 }],
}

// DR100 dovetail rail + DR100F carriers: slide carriers along the rail, mount parts on them.
const rail100: PartDef = {
  id: 'rail100',
  kind: 'platform',
  cat: 'stage',
  name: '精密燕尾导轨',
  sub: '麓邦 DR100 · 宽 100 mm · 配滑块',
  icon: 'rail',
  pn: { lbtek: 'DR100-300' },
  desc: '麓邦 DR100 精密燕尾导轨 (宽 99.6、高 21.1 mm)。在导轨上放“燕尾导轨滑块”，元件装在滑块上，可沿导轨快速移动并锁紧，适合一维共轴光路的快速调试。',
  params: [sel('L', '长度', 300, [[150, '150'], [200, '200'], [300, '300'], [600, '600'], [900, '900']])],
  build: (p) => [box([N(p, 'L'), 99.6, 21.1], [0, 0, 10.55], 'alu'), box([N(p, 'L'), 40, 1], [0, 0, 21.2], 'anodSoft', { nocol: true })],
  surfaces: (p) => [{ id: 'top', label: '导轨面', frame: { p: [0, 0, 21.1] }, size: [N(p, 'L'), 99.6] }],
  bom: (p) => [{ name: `精密燕尾导轨 ${p.L} mm`, lbtek: `DR100-${p.L}`, qty: 1 }],
}
const carrier100: PartDef = {
  id: 'carrier100',
  kind: 'platform',
  cat: 'stage',
  name: '燕尾导轨滑块',
  sub: '麓邦 DR100F · 放在 DR100 导轨上',
  icon: 'stage',
  pn: { lbtek: 'DR100F-25' },
  desc: '麓邦 DR100F 滑块 (台面 88 mm 宽，高 20.6 mm，M6 螺孔)，拇指螺丝锁紧。放到燕尾导轨上，再在滑块上装镜架。',
  params: [sel('w', '长度 (沿导轨)', 25, [[25, '25 (DR100F-25)'], [90, '90 (DR100F-90)']])],
  build: (p) => [box([N(p, 'w'), 95, 20.6], [0, 0, 10.3], 'anod'), cyl(4, 12, [0, 52, 10], 'y', 'anodSoft', { nocol: true })],
  surfaces: (p) => [{ id: 'top', label: '滑块台面', frame: { p: [0, 0, 20.6] }, size: [N(p, 'w'), 88], holes: { pitch: 25, offset: [0, 0] } }],
  bom: (p) => [{ name: `燕尾导轨滑块 ${p.w} mm`, lbtek: `DR100F-${p.w}`, qty: 1 }],
}

// Digital delay / pulse generator (bench instrument). Trigger cables to lasers, cameras and
// photodiodes are drawn automatically in the 3D view.
// LBTEK ASG8001: 8 channels, 10 ps delay resolution, 299 × 244 × 58 mm
const DG_W = 244,
  DG_D = 299,
  DG_H = 58
const delayGen: PartDef = {
  id: 'dg',
  kind: 'free',
  cat: 'misc',
  name: '数字延时发生器',
  sub: '麓邦 ASG8001 · 8 通道 · 10 ps',
  icon: 'pd',
  desc: '数字延时 / 脉冲发生器 (麓邦 ASG8001：8 路独立输出，延时分辨率 10 ps，299×244×58 mm；也可用 SRS DG645 等同类)：一路触发激光器，其余通道触发相机曝光 / 门控，PD 信号接示波器或作为时间参考。3D 视图中会自动画出到激光器、相机、探测器的触发线 (黄色虚线)。实际可放在光学平台旁的仪器架上，避免振动与发热。',
  params: [num('dl', '激光 → 相机延时', 0, -1e6, 1e6, 1, 'ns')],
  build: () => [
    box([DG_D, DG_W, DG_H], [0, 0, DG_H / 2], 'camera'),
    box([4, DG_W - 20, DG_H - 18], [-DG_D / 2 - 2, 0, DG_H / 2], 'anodSoft', { nocol: true }),
    ...[-84, -60, -36, -12, 12, 36, 60, 84].map((y) => cyl(4.5, 10, [-DG_D / 2 - 6, y, 18], 'x', 'steel', { nocol: true })),
    box([3, 80, 16], [-DG_D / 2 - 2, -50, 42], 'led', { nocol: true }),
  ],
  pn: { lbtek: 'ASG8001' },
  bom: () => [{ name: '数字延时 / 脉冲发生器 (8 通道，10 ps 分辨率)', lbtek: 'ASG8001', other: '或 SRS DG645 同类', qty: 1, note: 'BNC 同轴线若干' }],
}

// LSSL laser safety screens: 2 mm black panel on a 20 mm foot; they block beams in the trace.
const SCREENS: [string, number, number][] = [
  ['LSSL4', 100, 200],
  ['LSSL3', 400, 200],
  ['LSSL2', 400, 300],
  ['LSSL1', 610, 305],
]
const screen: PartDef = {
  id: 'screen',
  kind: 'free',
  cat: 'misc',
  name: '激光安全屏',
  sub: '麓邦 LSSL · 挡杂散光',
  icon: 'dump',
  pn: { lbtek: 'LSSL3' },
  desc: '麓邦 LSSL 黑色阳极氧化铝安全屏 (2 mm 板 + 20 mm 底脚，M6 螺丝固定，可拼接)。在光路检查中会真实挡光：若有光束打到屏上会提示“被遮挡”，便于检查杂散光 / 人员安全区。',
  params: [sel('m', '型号', 'LSSL3', SCREENS.map(([k, w, h]) => [k, `${k} · ${w}×${h}`]))],
  build: (p) => {
    const [, w, h] = SCREENS.find((x) => x[0] === p.m) ?? SCREENS[1]
    return [box([w, 20, 3], [0, 0, 1.5], 'anod'), box([w, 2, h], [0, 9, h / 2], 'anodSoft')]
  },
  bom: (p) => {
    const [k, w, h] = SCREENS.find((x) => x[0] === p.m) ?? SCREENS[1]
    return [{ name: `激光安全屏 ${w}×${h} mm`, lbtek: k, qty: 1 }]
  },
}
const km2 = kmMount('km2', 50.8, 'KM200', 'd50', '2" 运动学镜架')

const lensMount = (id: string, size: number, pn: string, fits: string): PartDef => ({
  id,
  kind: 'head',
  cat: 'mount',
  name: size > 30 ? '2" 固定透镜架' : '1" 固定透镜架',
  sub: `Ø${size} mm · 卡环固定`,
  icon: 'lmount',
  pn: { thorlabs: pn },
  head: () => {
    const R = size > 30 ? 38 : 19.5
    const ri = size / 2 - 1.2
    return [ring(R, ri, 8.6, [0, 0, 0], 'x', 'anod'), box([8.6, R * 0.6, R * 0.4], [0, 0, -R * 0.95], 'anod')]
  },
  drop: () => (size > 30 ? 44 : 23),
  axisX: () => 0,
  slots: () => [{ id: 'optic', label: '镜位', frame: { p: [0, 0, 0] }, accepts: [fits] }],
  bom: () => [{ name: size > 30 ? '2" 固定透镜架' : '1" 固定透镜架', thorlabs: pn, qty: 1 }],
})
const lm1 = lensMount('lm1', 25.4, 'LMR1/M', 'd25')
const lm2 = lensMount('lm2', 50.8, 'LMR2/M', 'd50')

const rot1: PartDef = {
  id: 'rot1',
  kind: 'head',
  cat: 'mount',
  name: '1" 旋转镜架',
  sub: '360° 刻度 · 放波片/偏振片',
  icon: 'rmount',
  pn: { thorlabs: 'RSP1/M' },
  params: [num('ang', '旋转角', 0, -180, 180, 0.5, '°', { live: true })],
  head: () => [ring(27, 11.5, 13, [0, 0, 0], 'x', 'anod'), ring(24, 13.5, 2, [7.2, 0, 0], 'x', 'alu', { nocol: true }), box([13, 16, 12], [0, 0, -29], 'anod')],
  drop: () => 35,
  axisX: () => 0,
  slots: (p) => [{ id: 'optic', label: '镜位 (可旋转)', frame: { p: [0, 0, 0], r: [N(p, 'ang'), 0, 0] }, accepts: ['d25'] }],
  bom: () => [{ name: '1" 旋转镜架 (刻度)', thorlabs: 'RSP1/M', qty: 1 }],
}

const cubeMount: PartDef = {
  id: 'cubeMount',
  kind: 'head',
  cat: 'mount',
  name: '棱镜 / 立方体平台',
  sub: '25.4 mm 立方分光棱镜',
  icon: 'cube',
  pn: { thorlabs: 'KM100PM/M + PM3/M' },
  params: [num('rot', '台面旋转', 0, -10, 10, 0.05, '°')],
  head: () => [box([32, 32, 5], [0, 0, -15.2], 'anod'), box([30, 34, 12], [0, 0, -23.7], 'anod'), cyl(3.2, 14, [-22, 10, -24], 'x', 'anodSoft', { nocol: true }), box([10, 8, 6], [10, 13, -9], 'anod', { nocol: true })],
  drop: () => 30,
  axisX: () => 0,
  slots: (p) => [{ id: 'optic', label: '立方体位', frame: { p: [0, 0, 0], r: [0, 0, N(p, 'rot')] }, accepts: ['cube25'] }],
  bom: () => [
    { name: '运动学棱镜平台', thorlabs: 'KM100PM/M', qty: 1 },
    { name: '棱镜压板', thorlabs: 'PM3/M', qty: 1 },
  ],
}

const iris: PartDef = {
  id: 'iris',
  kind: 'head',
  cat: 'mount',
  name: '可变光阑 (带杆)',
  sub: 'Ø0.8–25 mm · 准直必备',
  icon: 'iris',
  pn: { thorlabs: 'ID25/M' },
  params: [num('ap', '通光孔径', 3, 0.8, 25, 0.1, 'mm', { live: true })],
  head: (p) => [
    ring(26, 12.5, 7, [0, 0, 0], 'x', 'anod'),
    ring(12.5, Math.max(0.4, N(p, 'ap') / 2), 1.2, [0, 0, 0], 'x', 'steel', { nocol: true }),
    box([5, 4, 12], [0, 18, 22], 'anod', { nocol: true }),
    box([7, 12, 12], [0, 0, -28], 'anod'),
  ],
  drop: () => 34,
  axisX: () => 0,
  optics: (p) => [{ t: 'iris', c: [0, 0, 0], n: X, r: N(p, 'ap') / 2, label: '光阑' }],
  bom: () => [{ name: '可变光阑 Ø25 mm (带杆)', thorlabs: 'ID25/M', qty: 1 }],
}

const cagePlate: PartDef = {
  id: 'cagePlate',
  kind: 'head',
  cat: 'cage',
  name: '30 mm 笼式板 (SM1)',
  sub: '可装 Ø1" 光学件 + 笼杆',
  icon: 'cage',
  pn: { thorlabs: 'CP33/M' },
  params: [num('rodF', '笼杆 +X', 0, 0, 300, 12.7), num('rodB', '笼杆 -X', 0, 0, 300, 12.7)],
  head: (p) => {
    const out: Prim[] = [ring(20.5, 12.7, 9, [0, 0, 0], 'x', 'anod'), box([9, 41, 8], [0, 0, -16.5], 'anod', { pass: true })]
    const f = N(p, 'rodF'),
      b = N(p, 'rodB')
    for (const [sy, sz] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      if (f > 0) out.push(cyl(3, f, [f / 2, sy * 15, sz * 15], 'x', 'steel'))
      if (b > 0) out.push(cyl(3, b, [-b / 2, sy * 15, sz * 15], 'x', 'steel'))
    }
    return out
  },
  drop: () => 20.5,
  axisX: () => 0,
  slots: () => [{ id: 'optic', label: 'SM1 螺纹孔', frame: { p: [0, 0, 0] }, accepts: ['d25'] }],
  bom: (p) => {
    const l: BomLine[] = [{ name: '30 mm 笼式板 SM1 内螺纹', thorlabs: 'CP33/M', qty: 1 }]
    const nRods = (N(p, 'rodF') > 0 ? 4 : 0) + (N(p, 'rodB') > 0 ? 4 : 0)
    if (nRods) l.push({ name: 'Ø6 mm 笼杆', thorlabs: 'ER-series', qty: nRods })
    return l
  },
}

const cageCube: PartDef = {
  id: 'cageCube',
  kind: 'head',
  cat: 'cage',
  name: '30 mm 笼式立方 (45° 转折)',
  sub: '内置 45° 镜座 · 装 Ø1" 镜/二向色镜',
  icon: 'cagecube',
  pn: { thorlabs: 'CM1-DCH/M' },
  params: [num('rot', '镜片朝向', 0, -180, 180, 90, '°')],
  head: () => [box([40, 40, 40], [0, 0, 0], 'anod', { pass: true }), box([36, 36, 6], [0, 0, -24], 'anod')],
  drop: () => 27,
  axisX: () => 0,
  slots: (p) => [{ id: 'optic', label: '45° 镜位', frame: { p: [0, 0, 0], r: [0, 0, 135 + N(p, 'rot')] }, accepts: ['d25'] }],
  bom: () => [
    { name: '30 mm 笼式立方 (45° 镜座)', thorlabs: 'CM1-DCH/M', qty: 1 },
    { name: '立方底座适配板', thorlabs: 'B4C/M', qty: 1 },
  ],
}

const objMount: PartDef = {
  id: 'objMount',
  kind: 'head',
  cat: 'mount',
  name: '物镜座 (水平)',
  sub: 'W26×0.706 → SM1 · 笼式板',
  icon: 'objmount',
  pn: { thorlabs: 'CP33/M + M1W26S' },
  head: () => [
    ring(20.5, 11.5, 10, [-5, 0, 0], 'x', 'anod'),
    box([10, 41, 8], [-5, 0, -16.5], 'anod', { pass: true }),
    ring(15.2, 12.7, 26, [-23, 0, 0], 'x', 'anod'),
  ],
  drop: () => 20.5,
  axisX: () => 0,
  slots: () => [
    { id: 'optic', label: '物镜螺纹', frame: { p: [0, 0, 0] }, accepts: ['obj'] },
    { id: 'rear', label: '后置 SM1 套筒 (滤光片)', frame: { p: [-24, 0, 0] }, accepts: ['d25'] },
  ],
  bom: () => [
    { name: '30 mm 笼式板 SM1', thorlabs: 'CP33/M', qty: 1 },
    { name: '物镜螺纹转接 W26×0.706 → SM1', thorlabs: 'M1W26S', qty: 1 },
    { name: 'SM1 套筒 1"', thorlabs: 'SM1L10', qty: 1 },
  ],
}

const retroMount: PartDef = {
  id: 'retro',
  kind: 'head',
  cat: 'mirror',
  name: '空心回射器',
  sub: '金属膜 · 延迟线',
  icon: 'retro',
  pn: { thorlabs: 'HRR203-P01' },
  desc: '空心角锥回射器：出射光与入射光严格反平行、横向平移。空心结构无色散，适合飞秒延迟线。',
  params: [sel('D', '口径', 50.8, [[25.4, 'Ø25.4 mm'], [50.8, 'Ø50.8 mm']])],
  head: (p) => {
    const R = N(p, 'D') / 2
    return [cyl(R + 3, R * 1.2, [-R * 0.6, 0, 0], 'x', 'anod', { pass: true }), ring(R + 3, R, 3, [-1.5, 0, 0], 'x', 'anod', { nocol: true }), cyl(R * 0.98, 1, [-R * 0.9, 0, 0], 'x', 'gold', { nocol: true, pass: true })]
  },
  drop: (p) => N(p, 'D') / 2 + 6,
  axisX: (p) => N(p, 'D') * 0.6,
  optics: (p) => [{ t: 'retro', c: [0, 0, 0], n: X, r: N(p, 'D') / 2 - 1, label: '回射器', coat: [450, 12000] }],
  bom: (p) => [
    { name: `空心回射器 Ø${p.D} mm 级 (银膜)`, thorlabs: N(p, 'D') > 30 ? 'HRR203-P01' : 'HRR204-P01', qty: 1, note: '金膜版：HRR203-M03 / HRR204-M01' },
    { name: '回射器安装座', thorlabs: 'KM200 类', qty: 1 },
  ],
}

// ---------------------------------------------------------------------------
// OPTICS (go into slots)
// ---------------------------------------------------------------------------
const mirror = (id: string, name: string, size: number, pn: string, coat: [number, number], sub: string, fits: string): PartDef => ({
  id,
  kind: 'optic',
  cat: 'mirror',
  name,
  sub,
  icon: 'mirror',
  pn: { thorlabs: pn },
  fits,
  build: () => [cyl(size / 2, 6, [-3, 0, 0], 'x', 'mirror', { pass: true })],
  optics: () => [{ t: 'mirror', c: [0, 0, 0], n: X, r: size / 2 - 0.8, label: name, coat, oneSided: true }],
  bom: () => [{ name: `${name} Ø${size} mm`, thorlabs: pn, qty: 1 }],
})

const mirAg = mirror('mirAg', '保护银反射镜', 25.4, 'PF10-03-P01', [450, 2000], '450 nm – 2 µm · R>97.5%', 'd25')
const mirE03 = mirror('mirE03', '宽带介质膜反射镜', 25.4, 'BB1-E03', [750, 1100], '750–1100 nm · R>99%', 'd25')
const mirE02 = mirror('mirE02', '宽带介质膜反射镜 (可见)', 25.4, 'BB1-E02', [400, 750], '400–750 nm · R>99%', 'd25')
const mirNd = mirror('mirNd', 'Nd:YAG 激光线反射镜', 25.4, 'NB1-K14', [1030, 1080], '1064 nm 45° · 高损伤阈值', 'd25')
const mirAg2 = mirror('mirAg2', '保护银反射镜 2"', 50.8, 'PF20-03-P01', [450, 2000], 'Ø50.8 mm', 'd50')
const mirAgH = mirror('mirAgH', '保护银反射镜 ½"', 12.7, 'PF05-03-P01', [450, 2000], 'Ø12.7 mm', 'd12')

const lens: PartDef = {
  id: 'lens',
  kind: 'optic',
  cat: 'lens',
  name: '平凸透镜',
  sub: 'N-BK7 · Ø25.4 mm',
  icon: 'lens',
  fits: 'd25',
  params: [
    sel(
      'f',
      '焦距',
      100,
      Object.keys(PCX).map((k) => [Number(k), `f = ${k} mm`]),
    ),
    sel('coat', '增透膜', 'C', [
      ['A', 'A: 350–700 nm'],
      ['B', 'B: 650–1050 nm'],
      ['C', 'C: 1050–1700 nm'],
    ]),
  ],
  build: () => [cyl(12.7, 4, [0, 0, 0], 'x', 'glass', { pass: true })],
  optics: (p) => [{ t: 'lens', c: [0, 0, 0], n: X, r: 11.4, f: N(p, 'f'), ng: 1.52, thick: 4, label: `f=${p.f}`, coat: COAT[S(p, 'coat', 'C')] }],
  bom: (p) => [{ name: `平凸透镜 f=${p.f} mm Ø25.4`, thorlabs: `${PCX[N(p, 'f')] ?? 'LA'}-${p.coat}`, qty: 1 }],
}

const lensNeg: PartDef = {
  id: 'lensNeg',
  kind: 'optic',
  cat: 'lens',
  name: '平凹透镜',
  sub: 'N-BK7 · Ø25.4 mm · 扩束',
  icon: 'lensneg',
  fits: 'd25',
  params: [
    sel('f', '焦距', -50, [
      [-50, 'f = -50 mm'],
      [-75, 'f = -75 mm'],
      [-100, 'f = -100 mm'],
    ]),
    sel('coat', '增透膜', 'C', [
      ['A', 'A'],
      ['B', 'B'],
      ['C', 'C'],
    ]),
  ],
  build: () => [cyl(12.7, 3.5, [0, 0, 0], 'x', 'glass', { pass: true })],
  optics: (p) => [{ t: 'lens', c: [0, 0, 0], n: X, r: 11.4, f: N(p, 'f'), ng: 1.52, thick: 3.5, label: `f=${p.f}`, coat: COAT[S(p, 'coat', 'C')] }],
  bom: (p) => [{ name: `平凹透镜 f=${p.f} mm Ø25.4`, thorlabs: `${PCV[N(p, 'f')] ?? 'LC'}-${p.coat}`, qty: 1 }],
}

const ach: PartDef = {
  id: 'ach',
  kind: 'optic',
  cat: 'lens',
  name: '消色差双胶合透镜',
  sub: 'Ø25.4 · 可作管镜',
  icon: 'lens',
  fits: 'd25',
  params: [
    sel('f', '焦距', 200, [
      [50, 'f = 50'],
      [75, 'f = 75'],
      [100, 'f = 100'],
      [150, 'f = 150'],
      [200, 'f = 200 (管镜)'],
      [250, 'f = 250'],
      [300, 'f = 300'],
    ]),
    sel('coat', '增透膜', 'A', [
      ['A', 'A: 400–700'],
      ['B', 'B: 650–1050'],
      ['C', 'C: 1050–1700'],
    ]),
  ],
  build: () => [cyl(12.7, 8, [0, 0, 0], 'x', 'glass', { pass: true })],
  optics: (p) => [{ t: 'lens', c: [0, 0, 0], n: X, r: 11.4, f: N(p, 'f'), ng: 1.6, thick: 8, label: `AC f=${p.f}`, coat: COAT[S(p, 'coat', 'A')] }],
  bom: (p) => [{ name: `消色差透镜 f=${p.f} mm`, thorlabs: `AC254-${String(p.f).padStart(3, '0')}-${p.coat}`, qty: 1 }],
}

const ach2: PartDef = {
  id: 'ach2',
  kind: 'optic',
  cat: 'lens',
  name: '2" 消色差透镜 (管镜)',
  sub: 'Ø50.8 · 大视场无渐晕',
  icon: 'lens',
  fits: 'd50',
  params: [
    sel('f', '焦距', 200, [
      [100, 'f = 100'],
      [150, 'f = 150'],
      [200, 'f = 200 (管镜)'],
      [250, 'f = 250'],
      [300, 'f = 300'],
    ]),
    sel('coat', '增透膜', 'A', [
      ['A', 'A: 400–700'],
      ['B', 'B: 650–1050'],
      ['C', 'C: 1050–1700'],
    ]),
  ],
  build: () => [cyl(25.4, 12, [0, 0, 0], 'x', 'glass', { pass: true })],
  optics: (p) => [{ t: 'lens', c: [0, 0, 0], n: X, r: 23.5, f: N(p, 'f'), ng: 1.6, thick: 12, label: `AC508 f=${p.f}`, coat: COAT[S(p, 'coat', 'A')] }],
  bom: (p) => [{ name: `2" 消色差透镜 f=${p.f} mm`, thorlabs: `AC508-${String(p.f).padStart(3, '0')}-${p.coat}`, qty: 1 }],
}

const objective: PartDef = {
  id: 'objective',
  kind: 'optic',
  cat: 'objective',
  name: 'Mitutoyo 长工作距物镜',
  sub: '无限远校正 · 齐焦 95 mm',
  icon: 'objective',
  fits: 'obj',
  desc: '物镜肩面在镜位原点，镜筒沿 +X。焦面 = 肩面 + 95 mm。等效薄透镜位于焦面前 f 处。',
  params: [sel('m', '型号', '5xNIR', Object.entries(OBJECTIVES).map(([k, v]) => [k, `${v.name} (${v.pn})`]))],
  build: (p) => {
    const o = OBJECTIVES[S(p, 'm', '5xNIR')]
    const L = 95 - o.wd
    const nose = Math.max(6, 16 - o.mag * 0.12)
    return [
      cyl(13, 6, [3, 0, 0], 'x', 'objective', { pass: true }),
      ring(17, Math.max(8, o.f * o.na + 0.5), L - 14, [6 + (L - 14) / 2, 0, 0], 'x', 'objective'),
      ring(17.2, 16, 3, [12, 0, 0], 'x', 'objectiveBand', { nocol: true }),
      ring(nose + 2, Math.min(nose, Math.max(3, o.f * o.na)), 8, [L - 4, 0, 0], 'x', 'objective'),
      cyl(Math.min(nose, 8), 0.6, [L - 0.3, 0, 0], 'x', 'glass', { nocol: true, pass: true }),
    ]
  },
  optics: (p) => {
    const o = OBJECTIVES[S(p, 'm', '5xNIR')]
    return [{ t: 'lens', c: [95 - o.f, 0, 0], n: X, r: o.f * o.na, f: o.f, ng: 1.6, thick: 30, na: o.na, wd: o.wd, fieldR: 12 / o.mag, label: o.name }]
  },
  bom: (p) => {
    const o = OBJECTIVES[S(p, 'm', '5xNIR')]
    return [{ name: `Mitutoyo ${o.name}  NA ${o.na} WD ${o.wd} mm`, thorlabs: o.pn, other: 'Mitutoyo 原厂同型号', qty: 1 }]
  },
}

const bsCube: PartDef = {
  id: 'bsCube',
  kind: 'optic',
  cat: 'splitter',
  name: '非偏振分光棱镜',
  sub: '25.4 mm 立方 · 50:50',
  icon: 'bscube',
  fits: 'cube25',
  params: [
    sel('band', '波段', 'B', [
      ['A', '400–700 nm (BS013)'],
      ['B', '700–1100 nm (BS014)'],
    ]),
    num('R', '反射比', 0.5, 0.05, 0.95, 0.05, ''),
  ],
  build: () => [box([25.4, 25.4, 25.4], [0, 0, 0], 'glass', { pass: true })],
  optics: (p) => [{ t: 'splitter', c: [0, 0, 0], n: [SQ, -SQ, 0], up: UPZ, cube: 25.4, R: N(p, 'R'), ng: 1.52, thick: 25.4, label: 'BS', coat: S(p, 'band') === 'A' ? [400, 700] : [700, 1100] }],
  bom: (p) => [{ name: `非偏振分光立方 ${S(p, 'band') === 'A' ? '400–700' : '700–1100'} nm`, thorlabs: S(p, 'band') === 'A' ? 'BS013' : 'BS014', qty: 1 }],
}

const pbsCube: PartDef = {
  id: 'pbsCube',
  kind: 'optic',
  cat: 'polar',
  name: '偏振分光棱镜 PBS',
  sub: '25.4 mm · 透 p 反 s',
  icon: 'pbs',
  fits: 'cube25',
  params: [
    sel('band', '波段', '1064', [
      ['1064', '1064 nm 激光线 (PBS25-1064)'],
      ['NIR', '900–1300 nm (PBS253)'],
      ['VIS', '420–680 nm (PBS251)'],
    ]),
  ],
  build: () => [box([25.4, 25.4, 25.4], [0, 0, 0], 'glass', { pass: true })],
  optics: (p) => [
    {
      t: 'splitter',
      c: [0, 0, 0],
      n: [SQ, -SQ, 0],
      up: UPZ,
      cube: 25.4,
      pbs: true,
      ng: 1.52,
      thick: 25.4,
      label: 'PBS',
      coat: S(p, 'band') === 'VIS' ? [420, 680] : S(p, 'band') === 'NIR' ? [900, 1300] : [1000, 1100],
    },
  ],
  bom: (p) => [
    {
      name: `偏振分光立方 ${S(p, 'band')}`,
      thorlabs: S(p, 'band') === 'VIS' ? 'PBS251' : S(p, 'band') === 'NIR' ? 'PBS253' : 'PBS25-1064',
      qty: 1,
    },
  ],
}

const plateSplitter = (id: string, name: string, sub: string, icon: string, extra: (p: Params) => Partial<OpticDef>, pn: (p: Params) => string, params: ParamDef[] = []): PartDef => ({
  id,
  kind: 'optic',
  cat: 'splitter',
  name,
  sub,
  icon,
  fits: 'd25',
  params,
  build: () => [cyl(12.7, 3, [-1.5, 0, 0], 'x', id === 'dichroic' ? 'crystal' : 'glass', { pass: true })],
  optics: (p) => [{ t: 'splitter', c: [0, 0, 0], n: X, r: 11.5, ng: 1.46, thick: 3 * 1.2, ...extra(p) }],
  bom: (p) => [{ name: `${name}`, thorlabs: pn(p), qty: 1 }],
})

const sampler = plateSplitter(
  'sampler',
  '光束取样镜',
  '楔形 UVFS · 取样 ~1%',
  'sampler',
  (p) => ({ R: N(p, 'R'), label: '取样' }),
  (p) => `BSF10-${S(p, 'coat', 'C')}`,
  [
    num('R', '取样比', 0.01, 0.001, 0.1, 0.001, ''),
    sel('coat', '背面增透', 'C', [
      ['A', 'A: 350–700'],
      ['B', 'B: 650–1050'],
      ['C', 'C: 1050–1700'],
    ]),
  ],
)
const bsPlate = plateSplitter('bsPlate', '平板分光镜', '可选反射比', 'bsplate', (p) => ({ R: N(p, 'R'), label: 'BS' }), () => 'BSW series', [num('R', '反射比', 0.5, 0.05, 0.95, 0.05, '')])

const DICHROICS: Record<string, { edge: number; pass: 'short' | 'long'; pn: string; l: string }> = {
  SP1000: { edge: 1000, pass: 'short', pn: 'DMSP1000', l: '短通 1000 nm：反 1064/1030，透可见' },
  SP750: { edge: 750, pass: 'short', pn: 'DMSP750', l: '短通 750 nm' },
  LP650: { edge: 650, pass: 'long', pn: 'DMLP650', l: '长通 650 nm：反 515，透 1030' },
  LP900: { edge: 900, pass: 'long', pn: 'DMLP900', l: '长通 900 nm' },
  LP567: { edge: 567, pass: 'long', pn: 'DMLP567', l: '长通 567 nm' },
  HS532: { edge: 800, pass: 'long', pn: '谐波分离镜 R532/T1064 (同类)', l: '谐波分离 45°：反 532，透 1064' },
}
const dichroic = plateSplitter(
  'dichroic',
  '二向色镜',
  '45° 入射 · 分波长',
  'dichroic',
  (p) => {
    const d = DICHROICS[S(p, 'type', 'SP1000')]
    return { edge: d.edge, pass: d.pass, label: S(p, 'type') }
  },
  (p) => DICHROICS[S(p, 'type', 'SP1000')].pn,
  [sel('type', '类型', 'SP1000', Object.entries(DICHROICS).map(([k, v]) => [k, v.l]))],
)

const waveplate: PartDef = {
  id: 'hwp',
  kind: 'optic',
  cat: 'polar',
  name: '零级波片',
  sub: 'λ/2 · λ/4 · Ø25.4',
  icon: 'waveplate',
  fits: 'd25',
  desc: '放入旋转镜架，用旋转镜架的角度设定快轴方向。λ/2 + PBS = 可调衰减器 / 分束比调节。',
  params: [
    sel('wp', '类型', 'hwp', [
      ['hwp', 'λ/2 半波片'],
      ['qwp', 'λ/4 四分之一波片'],
    ]),
    sel('lam', '设计波长', 1064, [
      [1064, '1064 nm'],
      [1030, '1030 nm'],
      [532, '532 nm'],
      [515, '515 nm'],
    ]),
  ],
  build: () => [cyl(12.7, 2, [0, 0, 0], 'x', 'crystal', { pass: true })],
  optics: (p) => [{ t: 'waveplate', c: [0, 0, 0], n: X, up: UPZ, r: 11, wp: S(p, 'wp') as 'hwp' | 'qwp', wpAngle: 0, ng: 1.55, thick: 2, label: S(p, 'wp') === 'hwp' ? 'λ/2' : 'λ/4' }],
  bom: (p) => [{ name: `零级${S(p, 'wp') === 'hwp' ? '半' : '四分之一'}波片 ${p.lam} nm`, thorlabs: `${S(p, 'wp') === 'hwp' ? 'WPH10M' : 'WPQ10M'}-${N(p, 'lam') === 515 ? 514 : p.lam}`, qty: 1 }],
}

const FILTERS: Record<string, { band: [number, number]; T: number; pn: string; l: string; od?: number }> = {
  BP515: { band: [510, 520], T: 0.9, pn: 'FBH515-10', l: '带通 515 ±5 nm' },
  BP532: { band: [527, 537], T: 0.9, pn: 'FLH532-10', l: '带通 532 ±5 nm' },
  BP1030: { band: [1025, 1035], T: 0.9, pn: 'FBH1030-10', l: '带通 1030 ±5 nm' },
  BP1064: { band: [1059, 1069], T: 0.9, pn: 'FLH1064-10', l: '带通 1064 ±5 nm' },
  SP750: { band: [200, 750], T: 0.93, pn: 'FESH0750', l: '短通 750 nm (挡近红外)' },
  LP600: { band: [600, 5000], T: 0.93, pn: 'FELH0600', l: '长通 600 nm' },
  NOTCH1064: { band: [0, 1052], T: 0.9, pn: 'NF1064-44', l: '1064 陷波 (近似为 <1052 透过)' },
  ND1: { band: [0, 1e5], T: 0.1, pn: 'NE10A', l: 'ND 1.0 (T=10%)' },
  ND2: { band: [0, 1e5], T: 0.01, pn: 'NE20A', l: 'ND 2.0 (T=1%)' },
}
const filter: PartDef = {
  id: 'filter',
  kind: 'optic',
  cat: 'filter',
  name: '滤光片',
  sub: '带通 / 短通 / 陷波 / ND',
  icon: 'filter',
  fits: 'd25',
  params: [sel('type', '类型', 'BP515', Object.entries(FILTERS).map(([k, v]) => [k, v.l]))],
  build: (p) => [cyl(12.7, 4, [0, 0, 0], 'x', S(p, 'type').startsWith('ND') ? 'anodSoft' : 'crystal', { pass: true })],
  optics: (p) => {
    const f = FILTERS[S(p, 'type', 'BP515')]
    return [{ t: 'filter', c: [0, 0, 0], n: X, r: 10.5, band: f.band, T: f.T, ng: 1.5, thick: 4, label: S(p, 'type') }]
  },
  bom: (p) => [{ name: `滤光片 ${FILTERS[S(p, 'type', 'BP515')].l}`, thorlabs: FILTERS[S(p, 'type', 'BP515')].pn, qty: 1 }],
}

const bbo: PartDef = {
  id: 'bbo',
  kind: 'optic',
  cat: 'polar',
  name: 'BBO 倍频晶体',
  sub: 'I 类 · 1030→515 / 1064→532 nm',
  icon: 'crystal',
  fits: 'd25',
  desc: 'I 类相位匹配：倍频光偏振与基频垂直。输出同时含残余基频，需二向色镜/滤光片分离。纳秒脉冲倍频效率取决于峰值功率密度，一般需要把光聚焦到晶体附近 (注意损伤阈值)。',
  params: [
    sel('cut', '切割 (基频)', 1030, [
      [1030, '1030 → 515 nm (θ≈23.4°)'],
      [1064, '1064 → 532 nm (θ≈22.8°)'],
    ]),
    num('eff', '转换效率', 0.3, 0.001, 0.6, 0.001, ''),
    num('L', '晶体厚度', 1, 0.1, 5, 0.1, 'mm'),
  ],
  build: () => [ring(12.7, 4, 6, [0, 0, 0], 'x', 'alu', { pass: true }), box([1, 7, 7], [0, 0, 0], 'crystal', { pass: true, nocol: true })],
  optics: (p) => [{ t: 'shg', c: [0, 0, 0], n: X, r: 3.4, eff: N(p, 'eff'), ng: 1.68, thick: N(p, 'L'), label: 'SHG' }],
  bom: (p) => [
    N(p, 'cut', 1030) === 1064
      ? { name: 'BBO 晶体 I 类 θ≈22.8° (1064→532) 6×6×1 mm (带安装)', other: 'EKSMA / CASTECH 同规格 (麓邦无倍频晶体，仅有晶体温控炉 TC-N-102050)', qty: 1 }
      : { name: 'BBO 晶体 I 类 θ=23.4° 6×6×1 mm (带安装)', other: 'EKSMA BBO-652H / CASTECH 同规格', qty: 1 },
    
  ],
}

const diffuser: PartDef = {
  id: 'diffuser',
  kind: 'optic',
  cat: 'filter',
  name: '毛玻璃散射片',
  sub: '降低相干性 · 消干涉条纹',
  icon: 'diffuser',
  fits: 'd25',
  params: [sel('grit', '目数', 1500, [[220, '220'], [600, '600'], [1500, '1500']])],
  build: () => [cyl(12.7, 2, [0, 0, 0], 'x', 'white', { pass: true })],
  optics: (p) => [{ t: 'diffuser', c: [0, 0, 0], n: X, r: 11, diffAngle: N(p, 'grit') === 220 ? 20 : N(p, 'grit') === 600 ? 10 : 5, ng: 1.46, thick: 2, label: 'Diffuser' }],
  bom: (p) => [{ name: `N-BK7 毛玻璃 ${p.grit} 目`, thorlabs: `DG10-${p.grit}`, qty: 1 }],
}

// ---------------------------------------------------------------------------
// SOURCES / DETECTORS (heads + free)
// ---------------------------------------------------------------------------
const laserNs: PartDef = {
  id: 'laserNs',
  kind: 'head',
  cat: 'source',
  name: '纳秒光纤激光器输出头',
  sub: '1064 nm · 脉宽 30–240 ns',
  icon: 'laser',
  pn: { other: 'IPG YLPN-1-30×240-100-R' },
  desc: '主机放在台下/机柜，台面上只有准直输出头 (V 型座 + 接杆)。参数可按实际激光器修改。',
  params: [
    num('lam', '波长', 1064, 300, 2000, 1, 'nm'),
    num('E', '单脉冲能量', 0.32, 0.001, 10, 0.001, 'mJ'),
    num('rep', '重频', 51, 0.001, 2000, 0.1, 'kHz'),
    num('tau', '脉宽', 60, 1, 500, 1, 'ns'),
    num('dia', '光斑直径 1/e²', 7, 0.5, 20, 0.1, 'mm'),
    num('m2', 'M²', 1.5, 1, 20, 0.1, ''),
    sel('pol', '偏振', 'none', [
      ['none', '随机偏振'],
      ['h', '水平线偏'],
      ['v', '竖直线偏'],
    ]),
    num('t0', '电子延时', 0, -1e6, 1e6, 1, 'ns'),
  ],
  head: () => [
    cyl(16, 140, [-70, 0, 0], 'x', 'laser'),
    cyl(18, 22, [-11, 0, 0], 'x', 'laserAccent'),
    ring(10, 4, 3, [1.5, 0, 0], 'x', 'anod', { nocol: true }),
    box([60, 44, 16], [-70, 0, -22], 'anod'),
    cyl(6, 120, [-200, 0, 0], 'x', 'cable', { nocol: true }),
  ],
  drop: () => 30,
  axisX: () => 70,
  source: (p) => ({
    c: [0.5, 0, 0],
    dir: X,
    up: UPZ,
    lambda: N(p, 'lam'),
    power: N(p, 'E') * 1e-3 * N(p, 'rep') * 1e3,
    rep: N(p, 'rep') * 1e3,
    tau: N(p, 'tau') * 1e-9,
    w0: N(p, 'dia') / 2,
    m2: N(p, 'm2'),
    pol: S(p, 'pol') as 'h' | 'v' | 'none',
    label: 'ns pump',
  }),
  bom: () => [
    { name: '纳秒脉冲光纤激光器 (输出头)', other: 'IPG YLPN 系列 / 国产 MOPA 纳秒', qty: 1 },
    { name: '准直头 V 型夹持座', thorlabs: 'C1513/M 或 VC1/M', qty: 1 },
  ],
}

const laserFs: PartDef = {
  id: 'laserFs',
  kind: 'free',
  cat: 'source',
  name: '飞秒激光器',
  sub: '1030 nm · 180 fs · 一体化机箱',
  icon: 'laserbox',
  pn: { other: 'Light Conversion PHAROS 类' },
  desc: '一体化飞秒激光器，直接置于光学平台；输出口在 +X 端面。默认外形按 PHAROS PH2-10W (730×419×230 mm)；出光高度厂家未公开，请按实物测量修改。',
  params: [
    num('h', '出光高度', 125, 60, 300, 0.5, 'mm'),
    num('oy', '出光口横向偏移', 0, -150, 150, 1, 'mm'),
    num('Lb', '机箱长', 730, 300, 1000, 1, 'mm'),
    num('Wb', '机箱宽', 419, 150, 600, 1, 'mm'),
    num('Hb', '机箱高', 230, 100, 400, 1, 'mm'),
    num('lam', '波长', 1030, 300, 2000, 1, 'nm'),
    num('E', '单脉冲能量', 20, 0.01, 5000, 0.01, 'µJ'),
    num('rep', '重频', 51, 0.001, 2000, 0.1, 'kHz'),
    num('tau', '脉宽', 180, 10, 10000, 1, 'fs'),
    num('dia', '光斑直径 1/e²', 4, 0.5, 20, 0.1, 'mm'),
    num('m2', 'M²', 1.2, 1, 5, 0.05, ''),
    sel('pol', '偏振', 'h', [
      ['h', '水平线偏'],
      ['v', '竖直线偏'],
    ]),
    num('t0', '电子延时', 0, -1e6, 1e6, 1, 'ns'),
  ],
  build: (p) => {
    const L = N(p, 'Lb'),
      W = N(p, 'Wb'),
      h = N(p, 'h')
    const H = Math.max(N(p, 'Hb'), h + 30)
    return [
      box([L, W, H - 10], [0, 0, 10 + (H - 10) / 2], 'laser'),
      box([L + 2, W + 2, 8], [0, 0, H - 14], 'laserAccent', { nocol: true }),
      box([L - 40, W - 40, 10], [0, 0, 5], 'anod'),
      ring(14, 5, 10, [L / 2 + 5, N(p, 'oy'), h], 'x', 'anod', { nocol: true }),
      box([50, W * 0.5, 6], [-L / 2 - 25, 0, 50], 'cable', { nocol: true }),
    ]
  },
  source: (p) => ({
    c: [N(p, 'Lb') / 2 + 10.5, N(p, 'oy'), N(p, 'h')],
    dir: X,
    up: UPZ,
    lambda: N(p, 'lam'),
    power: N(p, 'E') * 1e-6 * N(p, 'rep') * 1e3,
    rep: N(p, 'rep') * 1e3,
    tau: N(p, 'tau') * 1e-15,
    w0: N(p, 'dia') / 2,
    m2: N(p, 'm2'),
    pol: S(p, 'pol') as 'h' | 'v',
    label: 'fs',
  }),
  bom: () => [{ name: '飞秒激光器 1030 nm', other: 'Light Conversion PHAROS / 国产工业飞秒', qty: 1 }],
}

const laserCw: PartDef = {
  id: 'laserCw',
  kind: 'head',
  cat: 'source',
  name: '准直指示激光',
  sub: '635 nm 半导体 · 调光路用',
  icon: 'laser',
  pn: { thorlabs: 'CPS635R' },
  params: [num('lam', '波长', 635, 400, 1100, 1, 'nm'), num('mw', '功率', 1.2, 0.1, 5, 0.1, 'mW')],
  head: () => [cyl(5.5, 40, [-20, 0, 0], 'x', 'steel'), box([30, 20, 12], [-20, 0, -11], 'anod')],
  drop: () => 17,
  axisX: () => 20,
  source: (p) => ({ c: [0.5, 0, 0], dir: X, up: UPZ, lambda: N(p, 'lam'), power: N(p, 'mw') * 1e-3, rep: 0, tau: 0, w0: 1.5, m2: 1.3, pol: 'h', label: 'align' }),
  bom: () => [{ name: '准直半导体激光 635 nm', thorlabs: 'CPS635R', qty: 1 }],
}

const sinkHead = (
  id: string,
  name: string,
  sub: string,
  icon: string,
  kind: OpticDef['kind'],
  head: (p: Params) => Prim[],
  drop: number,
  axisX: number,
  opt: (p: Params) => Partial<OpticDef>,
  bom: (p: Params) => BomLine[],
  params: ParamDef[] = [],
  fits?: string,
  extra: Partial<PartDef> = {},
): PartDef => ({
  id,
  kind: 'head',
  cat: 'detector',
  name,
  sub,
  icon,
  params,
  fits,
  head,
  drop: () => drop,
  axisX: () => axisX,
  optics: (p) => [{ t: 'sink', c: [0, 0, 0], n: [-1, 0, 0], up: UPZ, kind, label: name, ...opt(p) }],
  bom,
  ...extra,
})

const SENSORS: Record<string, { w: number; h: number; px: number; l: string }> = {
  CS165: { w: 4.97, h: 3.73, px: 3.45, l: '1.6 MP 1/2.9" (CS165MU)' },
  CS505: { w: 8.45, h: 7.07, px: 3.45, l: '5 MP 2/3" (CS505MU)' },
  CCD23: { w: 8.8, h: 6.6, px: 6.45, l: '2/3" 制冷 CCD' },
  ICCD18: { w: 12.8, h: 9.6, px: 13, l: 'Ø18 mm 像增强器' },
}

const camera = sinkHead(
  'camera',
  '科学相机 (CMOS)',
  'C 接口 · 像元 3.45 µm',
  'camera',
  'camera',
  () => [ring(14, 11, 12, [-6, 0, 0], 'x', 'anod'), box([42, 48, 48], [21, 0, 0], 'camera'), cyl(3, 20, [52, 10, 0], 'x', 'cable', { nocol: true })],
  24,
  -21,
  (p) => {
    const s = SENSORS[S(p, 'sensor', 'CS165')]
    return { rect: [s.w / 2, s.h / 2] }
  },
  (p) => [{ name: `科学相机 ${SENSORS[S(p, 'sensor', 'CS165')].l}`, thorlabs: S(p, 'sensor') === 'CS505' ? 'CS505MU' : 'CS165MU', qty: 1 }],
  [sel('sensor', '传感器', 'CS165', Object.entries(SENSORS).slice(0, 2).map(([k, v]) => [k, v.l]))],
  'camera',
)

const ccd = sinkHead(
  'ccd',
  '制冷 CCD / ICCD',
  '门控 ≥10 ns · 像增强',
  'ccd',
  'camera',
  (p) => {
    const icc = B(p, 'intens')
    const ext = icc ? 90 : 0
    return [
      ring(16, 12, 14, [-7, 0, 0], 'x', 'anod'),
      ...(icc ? [cyl(32, ext, [ext / 2, 0, 0], 'x', 'camera')] : []),
      box([120, 100, 100], [ext + 60, 0, 0], 'camera'),
      box([30, 80, 80], [ext + 135, 0, 0], 'anod', { nocol: true }),
    ]
  },
  52,
  -100,
  (p) => {
    const s = SENSORS[B(p, 'intens') ? 'ICCD18' : 'CCD23']
    return { rect: [s.w / 2, s.h / 2] }
  },
  (p) => [
    { name: '制冷 CCD 相机', other: 'Bitran BU-55 / 国产制冷相机', qty: 1 },
    ...(B(p, 'intens') ? [{ name: '门控像增强器 (≥10 ns 门宽)', other: 'Hamamatsu / Photonis / 国产 ICCD', qty: 1 }] : []),
  ],
  [bool('intens', '加装像增强器', true)],
  'camera',
  { postStyle: 'pedestal' },
)

const pd = sinkHead(
  'pd',
  '高速光电探测器',
  'Si · 1 ns 上升 · 测延时',
  'pd',
  'pd',
  () => [ring(6, 3, 6, [-3, 0, 0], 'x', 'anod'), box([26, 52, 64], [13, 0, 12], 'anodSoft'), cyl(2.5, 14, [33, 0, 30], 'x', 'cable', { nocol: true })],
  20,
  -13,
  () => ({ r: 6 }),
  () => [{ name: '高速 Si 光电探测器 350–1100 nm', thorlabs: 'DET10A2', qty: 1 }],
)

const powerMeter = sinkHead(
  'power',
  '功率计探头',
  '热电堆 · 高功率',
  'power',
  'power',
  () => [cyl(26, 22, [11, 0, 0], 'x', 'alu'), ring(26, 12, 3, [1.5, 0, 0], 'x', 'anod', { nocol: true }), box([10, 30, 26], [11, 0, -38], 'anod')],
  44,
  -11,
  () => ({ r: 12.5 }),
  () => [
    { name: '热电堆功率探头 Ø25 mm', thorlabs: 'S425C', qty: 1 },
    { name: '功率计表头', thorlabs: 'PM100D', qty: 1 },
  ],
)

const dump = sinkHead(
  'dump',
  '光束收集器',
  '吸收杂散光 · 安全必备',
  'dump',
  'dump',
  () => [cyl(20, 46, [23, 0, 0], 'x', 'anod'), ring(20, 7, 3, [1.5, 0, 0], 'x', 'anodSoft', { nocol: true })],
  20,
  -23,
  () => ({ r: 7 }),
  () => [{ name: '光束收集器 (陷阱)', thorlabs: 'BT610/M', qty: 1 }],
)

const profiler = sinkHead(
  'profiler',
  '光斑分析仪',
  '测量光斑 / M²',
  'profiler',
  'profiler',
  () => [box([30, 60, 50], [15, 0, 0], 'camera'), ring(10, 6, 6, [-3, 0, 0], 'x', 'anod', { nocol: true })],
  25,
  -15,
  () => ({ rect: [5.6, 4.2] }),
  () => [{ name: 'CMOS 光斑分析仪', thorlabs: 'BC207VIS/M', qty: 1 }],
)

const fiberIn: PartDef = {
  id: 'fiberIn',
  kind: 'head',
  cat: 'fiber',
  name: '光纤耦合输入端',
  sub: '透镜 + SMA905 · 多模',
  icon: 'fiberin',
  pn: { thorlabs: 'PAF2-A / SM1SMA + 透镜' },
  desc: '把自由空间光耦合进多模光纤。在检查器中“连接到”一个光纤输出端，光线会从输出端继续传播。多模光纤可消除相干性(论文中用于去除干涉条纹)，但会引入模式色散，飞秒探测时要慎用。',
  params: [
    num('fc', '耦合透镜焦距', 25, 4, 100, 0.5, 'mm'),
    sel('core', '纤芯直径', 200, [[50, '50 µm'], [105, '105 µm'], [200, '200 µm'], [400, '400 µm'], [600, '600 µm']]),
    sel('na', 'NA', 0.22, [[0.22, '0.22'], [0.39, '0.39'], [0.5, '0.50']]),
    num('len', '光纤长度', 1000, 100, 50000, 10, 'mm'),
  ],
  head: () => [ring(12, 6, 30, [15, 0, 0], 'x', 'anod'), box([24, 41, 41], [42, 0, 0], 'anod'), cyl(4, 30, [69, 0, 0], 'x', 'cable', { nocol: true })],
  drop: () => 20.5,
  axisX: () => -42,
  optics: (p) => [
    {
      t: 'fiberIn',
      c: [0, 0, 0],
      n: [-1, 0, 0],
      r: 10,
      fc: N(p, 'fc'),
      fiber: { core: N(p, 'core') / 1000, na: N(p, 'na'), length: N(p, 'len'), ng: 1.46 },
      label: '光纤入口',
    },
  ],
  bom: (p) => [
    { name: `多模光纤跳线 Ø${p.core} µm NA ${p.na} SMA905 ${N(p, 'len') / 1000} m`, thorlabs: 'M25 系列 (Ø200 µm, 0.22 NA)', qty: 1 },
    { name: `光纤耦合器 (f=${p.fc} mm 透镜 + SMA 适配)`, thorlabs: 'SM1SMA + 透镜', qty: 1 },
  ],
}

const fiberOut: PartDef = {
  id: 'fiberOut',
  kind: 'head',
  cat: 'fiber',
  name: '光纤准直输出端',
  sub: 'SMA905 准直器',
  icon: 'fiberout',
  pn: { thorlabs: 'F220SMA 系列' },
  params: [num('f', '准直焦距', 11, 4, 100, 0.5, 'mm')],
  // the patch cable is flexible and routed out of the beam: it neither collides nor blocks
  head: () => [ring(12, 4, 28, [-14, 0, 0], 'x', 'anod'), box([28, 41, 41], [-28 - 14, 0, 0], 'anod', { pass: true }), cyl(4, 40, [-76, 0, 0], 'x', 'cable', { nocol: true, pass: true })],
  drop: () => 20.5,
  axisX: () => 40,
  emitter: (p) => ({ c: [0.5, 0, 0], dir: X, up: UPZ, f: N(p, 'f') }),
  bom: (p) => [{ name: `SMA 光纤准直器 f≈${p.f} mm`, thorlabs: 'F220SMA 系列 (按波长选膜)', qty: 1 }],
}

const led: PartDef = {
  id: 'led',
  kind: 'head',
  cat: 'detector',
  name: '白光 LED 照明',
  sub: '同轴照明 · 观察靶面',
  icon: 'led',
  fits: 'camera',
  pn: { thorlabs: 'MWWHLP1' },
  head: () => [ring(13, 9, 10, [-5, 0, 0], 'x', 'anod'), cyl(15, 30, [15, 0, 0], 'x', 'anodSoft'), cyl(3, 18, [38, 0, 0], 'x', 'cable', { nocol: true })],
  drop: () => 20,
  axisX: () => -15,
  bom: () => [{ name: '白光 LED (SM1 接口)', thorlabs: 'MWWHLP1', qty: 1, note: '准直透镜按管路选配' }],
}

const specIn = sinkHead(
  'specIn',
  '光谱仪光纤探头',
  '等离子体发射光谱 · SMA905',
  'fiberin',
  'spectrometer',
  () => [ring(6, 0.3, 14, [7, 0, 0], 'x', 'anod'), box([20, 30, 30], [24, 0, 0], 'anod'), cyl(3, 40, [54, 0, 0], 'x', 'cable', { nocol: true })],
  20,
  -24,
  () => ({ r: 0.2 }),
  () => [
    { name: '光纤光谱仪 (200–1100 nm)', other: 'Ocean Optics / 复享 / 如海 同类', qty: 1 },
    { name: '多模光纤 Ø400 µm SMA905 2 m', thorlabs: 'M28L02', qty: 1 },
    { name: 'SMA 光纤接头座 (SM1)', thorlabs: 'SM1SMA', qty: 1 },
  ],
)

const sample: PartDef = {
  id: 'sample',
  kind: 'free',
  cat: 'misc',
  name: '靶材夹具 (铜靶)',
  sub: '0.5 mm 薄片 · 侧向 / 朝上',
  icon: 'sample',
  desc: '论文样品：抛光铜片，探测光掠过 0.5 mm 厚度方向。face=side 时靶面朝 -X (水平泵浦)，face=up 时靶面朝上 (竖直泵浦)。',
  params: [
    sel('face', '靶面朝向', 'side', [
      ['side', '朝 -X (水平入射)'],
      ['up', '朝上 (竖直入射)'],
    ]),
    num('fh', '靶点高度', 60, 15, 300, 0.1, 'mm'),
    num('t', '靶片厚度', 0.5, 0.1, 5, 0.1, 'mm'),
  ],
  build: (p) => {
    const fh = N(p, 'fh'),
      t = N(p, 't')
    if (S(p, 'face') === 'up') {
      return [
        box([40, 30, fh - 14], [0, 0, (fh - 14) / 2], 'alu'),
        box([14, t, 12], [0, 0, fh - 6], 'copper', { pass: true }),
        box([14, 6, 8], [0, -t / 2 - 3, fh - 18], 'alu', { nocol: true }),
        box([14, 6, 8], [0, t / 2 + 3, fh - 18], 'alu', { nocol: true }),
      ]
    }
    return [
      box([30, 30, fh - 8], [12, 0, (fh - 8) / 2], 'alu'),
      box([10, t, 14], [5, 0, fh], 'copper', { pass: true }),
      box([8, 6, 10], [12, -t / 2 - 3, fh - 4], 'alu', { nocol: true }),
      box([8, 6, 10], [12, t / 2 + 3, fh - 4], 'alu', { nocol: true }),
    ]
  },
  optics: (p) => {
    const fh = N(p, 'fh'),
      t = N(p, 't')
    if (S(p, 'face') === 'up') return [{ t: 'sink', c: [0, 0, fh], n: [0, 0, 1], up: [1, 0, 0], rect: [t / 2, 7], kind: 'sample', label: '靶面' }]
    return [{ t: 'sink', c: [0, 0, fh], n: [-1, 0, 0], up: UPZ, rect: [t / 2, 7], kind: 'sample', label: '靶面' }]
  },
  bom: () => [
    { name: '抛光铜靶 0.5 mm', other: '自制 / 定制', qty: 1 },
    { name: '靶材夹具 (铝)', other: '自制', qty: 1 },
  ],
}

// ---------------------------------------------------------------------------
// COMPOSITES
// ---------------------------------------------------------------------------
const tower: PartDef = {
  id: 'tower',
  kind: 'free',
  cat: 'cage',
  name: '竖直物镜调焦塔',
  sub: '30 mm 笼式 · 45° 转折 · Z 调焦 · 同轴相机',
  icon: 'tower',
  desc:
    '水平光沿 +X 进入顶部 45° 镜位，被转折向下穿过物镜聚焦到下方靶面。物镜装在 Z 向位移台上（无限远空间，调焦不影响光路准直）。上方为同轴观察：分光立方（LED 照明）+ 管镜 + 相机。立柱位于 +Y 侧，不遮挡光路。',
  params: [
    num('hc', '转折镜高度', 260, 120, 500, 0.5, 'mm'),
    num('dObj', '转折镜→物镜肩面', 70, 45, 200, 0.5, 'mm'),
    num('focus', 'Z 调焦', 0, -12.5, 12.5, 0.005, 'mm', { live: true }),
    num('tubeOff', '立方→管镜', 70, 40, 200, 0.5, 'mm'),
    num('tubeF', '管镜→相机', 100, 50, 300, 0.5, 'mm'),
    num('py', '立柱距离', 150, 60, 250, 1, 'mm'),
    num('pa', '立柱方位角', 90, -180, 180, 5, '°'),
  ],
  build: (p) => {
    const hc = N(p, 'hc'),
      dObj = N(p, 'dObj'),
      f = N(p, 'focus'),
      tOff = N(p, 'tubeOff'),
      tF = N(p, 'tubeF'),
      py = N(p, 'py'),
      pa = N(p, 'pa')
    const a = (pa * Math.PI) / 180
    const ux = Math.cos(a),
      uy = Math.sin(a)
    const P = (d: number, z: number): V3 => [ux * d, uy * d, z]
    const zObj = hc - dObj + f
    const zTube = hc + tOff
    const zCam = zTube + tF
    const top = zCam + 30
    const rz: V3 = [0, 0, pa - 90]
    const arm = (z: number, h: number, w = 30, carriage = false): Prim =>
      box([w, py - 20, h], P(py / 2 + 10, z), 'anod', { rot: rz, carriage })
    const prims: Prim[] = [
      box([90, 90, 12], P(py, 6), 'anod', { rot: rz }),
      cyl(19, top - 12, P(py, 12 + (top - 12) / 2), 'z', 'steel'),
      arm(hc, 22),
      box([40, 40, 40], [0, 0, hc], 'anod', { pass: true }),
      box([40, 40, 40], [0, 0, hc + 45], 'anod', { pass: true }),
      ...[1, -1].flatMap((sx) =>
        [1, -1].map((sy) => cyl(3, zCam - hc - 20, [sx * 15, sy * 15, hc + 20 + (zCam - hc - 20) / 2], 'z', 'steel', { pass: true })),
      ),
      box([41, 41, 9], [0, 0, zTube], 'anod', { pass: true }),
      box([41, 41, 9], [0, 0, zCam - 8], 'anod', { pass: true }),
      arm(zCam - 8, 18),
      // vertical Z stage on the pillar, carrying the objective arm
      box([60, 26, 70], P(py - 34, zObj + 12), 'anod', { rot: rz, carriage: true }),
      box([50, 24, 60], P(py - 6, hc - dObj + 12), 'anodSoft', { rot: rz }),
      cyl(5, 30, P(py - 6, hc - dObj + 58), 'z', 'steel', { nocol: true }),
      box([30, py - 40, 14], P((py - 40) / 2 + 20, zObj + 7), 'anod', { rot: rz, carriage: true }),
      ring(20.5, 12, 10, [0, 0, zObj + 5], 'z', 'anod', { carriage: true }),
      ...[1, -1].flatMap((sx) => [1, -1].map((sy) => cyl(3, dObj - 30, [sx * 15, sy * 15, hc - 20 - (dObj - 30) / 2], 'z', 'steel', { pass: true }))),
    ]
    return prims
  },
  slots: (p) => {
    const hc = N(p, 'hc'),
      dObj = N(p, 'dObj'),
      f = N(p, 'focus'),
      tOff = N(p, 'tubeOff'),
      tF = N(p, 'tubeF')
    const s: SlotDef[] = [
      { id: 'turn', label: '45° 转折镜 / 二向色镜', frame: { p: [0, 0, hc], r: [0, 135, 0] }, accepts: ['d25'] },
      { id: 'obj', label: '物镜 (朝下)', frame: { p: [0, 0, hc - dObj + f], r: [0, 90, 0] }, accepts: ['obj'] },
      { id: 'bs', label: '照明分光立方', frame: { p: [0, 0, hc + 45], r: [0, -90, 0] }, accepts: ['cube25'] },
      { id: 'tube', label: '管镜', frame: { p: [0, 0, hc + tOff], r: [0, -90, 0] }, accepts: ['d25'] },
      { id: 'cam', label: '相机', frame: { p: [0, 0, hc + tOff + tF], r: [0, -90, 0] }, accepts: ['camera'] },
      { id: 'led', label: 'LED', frame: { p: [0, 34, hc + 45], r: [0, 0, 90] }, accepts: ['camera'] },
    ]
    return s
  },
  bom: (p) => [
    { name: 'Ø38.1 mm 重型立杆 + 底座', thorlabs: 'P-series + PB2/M', qty: 1 },
    { name: '30 mm 笼式 45° 立方 (二向色镜座)', thorlabs: 'CM1-DCH/M', qty: 1 },
    { name: '30 mm 笼式分光立方座', thorlabs: 'CM1-BS013 类空座 C4W', qty: 1 },
    { name: '30 mm 笼式板 SM1', thorlabs: 'CP33/M', qty: 3 },
    { name: 'Ø6 mm 笼杆', thorlabs: 'ER-series', qty: 8 },
    { name: '物镜螺纹转接 W26×0.706 → SM1', thorlabs: 'M1W26S', qty: 1 },
    { name: 'Z 向手动平移台 (竖装) 25 mm', thorlabs: 'PT1/M + AP90/M', qty: 1 },
    { name: '立杆夹持臂', thorlabs: 'C1511/M 类', qty: 3 },
  ],
}

const periscope: PartDef = {
  id: 'periscope',
  kind: 'free',
  cat: 'mirror',
  name: '潜望镜 (升降光轴)',
  sub: '两块 45° 镜 · 改变光轴高度',
  icon: 'periscope',
  pn: { thorlabs: 'RS99/M' },
  desc: '光沿 +X 进入下镜，竖直上升后由上镜转出；“出射方位角”决定上镜出射方向 (0° = 继续 +X，90° = +Y)。',
  params: [
    num('h1', '下镜高度', 125, 40, 400, 0.5, 'mm'),
    num('h2', '上镜高度', 260, 60, 600, 0.5, 'mm'),
    num('az', '出射方位角', 0, -180, 180, 90, '°'),
  ],
  build: (p) => {
    const h1 = N(p, 'h1'),
      h2 = N(p, 'h2'),
      az = (N(p, 'az') * Math.PI) / 180
    // post goes behind the lower mirror (+X) unless the output points that way
    const pAng = Math.abs(Math.cos(az) - 1) < 0.3 ? -90 : 0
    const pa = (pAng * Math.PI) / 180
    const px = 42 * Math.cos(pa),
      py = 42 * Math.sin(pa)
    const cx = 25 * Math.cos(pa),
      cy = 25 * Math.sin(pa)
    return [
      box([60, 60, 12], [px, py, 6], 'anod'),
      cyl(12.7, h2 + 25, [px, py, (h2 + 25) / 2 + 6], 'z', 'steel'),
      box([24, 24, 22], [cx, cy, h1 - 6], 'anod', { rot: [0, 0, pAng] }),
      box([24, 24, 22], [cx, cy, h2 + 6], 'anod', { rot: [0, 0, pAng] }),
      box([5, 34, 34], [2.8, 0, h1 - 2.8], 'mirror', { rot: [0, 45, 0], pass: true }),
      box([5, 34, 34], [-2.8 * Math.cos(az), -2.8 * Math.sin(az), h2 + 2.8], 'mirror', { rot: [0, 45, N(p, 'az')], pass: true }),
    ]
  },
  optics: (p) => {
    const h1 = N(p, 'h1'),
      h2 = N(p, 'h2'),
      az = (N(p, 'az') * Math.PI) / 180
    const out: V3 = [Math.cos(az), Math.sin(az), 0]
    const nTop = norm([out[0], out[1], -1])
    return [
      { t: 'mirror', c: [0, 0, h1], n: [-SQ, 0, SQ], r: 12, label: '下镜', coat: [450, 2000], oneSided: true },
      { t: 'mirror', c: [0, 0, h2], n: nTop, r: 12, label: '上镜', coat: [450, 2000], oneSided: true },
    ]
  },
  bom: () => [
    { name: '潜望镜组件 (含 2 个镜架)', thorlabs: 'RS99/M', qty: 1 },
    { name: '保护银反射镜 Ø25.4', thorlabs: 'PF10-03-P01', qty: 2 },
  ],
}

const expander: PartDef = {
  id: 'expander',
  kind: 'head',
  cat: 'lens',
  name: '伽利略扩束镜',
  sub: '2× / 3× / 5× 固定倍率',
  icon: 'expander',
  pn: { thorlabs: 'GBE02-C / GBE05-C' },
  desc: '扩大入射光束 → 物镜焦斑更小、聚焦更锐利；或反向使用缩束。',
  params: [
    sel('mag', '倍率', 2, [[2, '2×'], [3, '3×'], [5, '5×']]),
    sel('coat', '增透膜', 'C', [
      ['A', 'A: 400–650 nm'],
      ['B', 'B: 650–1050 nm'],
      ['C', 'C: 1050–1650 nm'],
    ]),
  ],
  head: (p) => {
    const m = N(p, 'mag')
    const L = 25 * (m - 1) + 30
    return [ring(16, 11, L, [L / 2 - 10, 0, 0], 'x', 'anod'), box([20, 30, 12], [L / 2 - 10, 0, -20], 'anod')]
  },
  drop: () => 26,
  axisX: (p) => -(25 * (N(p, 'mag') - 1) + 30) / 2 + 10,
  optics: (p) => {
    const m = N(p, 'mag')
    return [
      { t: 'lens', c: [0, 0, 0], n: X, r: 4, f: -25, ng: 1.5, thick: 3, label: 'f1' },
      { t: 'lens', c: [25 * (m - 1), 0, 0], n: X, r: 10, f: 25 * m, ng: 1.5, thick: 4, label: 'f2' },
    ]
  },
  bom: (p) => [{ name: `伽利略扩束镜 ${p.mag}×`, thorlabs: `GBE0${p.mag}-${p.coat ?? 'C'}`, qty: 1 }],
}

// ---------------------------------------------------------------------------
function norm(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

export const PARTS: PartDef[] = [
  breadboard,
  vbb,
  riser,
  bracket,
  stage1,
  stage3,
  rotStage,
  stageLong,
  rail100,
  carrier100,
  labjack,
  km1,
  kmT,
  km05,
  flipMount,
  flipS05,
  flipS,
  flipS2,
  flipM,
  flipM2,
  txy,
  km2,
  lm1,
  lm2,
  rot1,
  cubeMount,
  iris,
  objMount,
  cagePlate,
  cageCube,
  tower,
  periscope,
  retroMount,
  mirAg,
  mirE03,
  mirE02,
  mirNd,
  mirAg2,
  mirAgH,
  lens,
  lensNeg,
  ach,
  ach2,
  expander,
  objective,
  bsCube,
  pbsCube,
  sampler,
  bsPlate,
  dichroic,
  waveplate,
  bbo,
  filter,
  filterWheel,
  diffuser,
  laserNs,
  laserFs,
  laserCw,
  camera,
  ccd,
  pd,
  powerMeter,
  dump,
  profiler,
  specIn,
  led,
  fiberIn,
  fiberOut,
  sample,
  screen,
  delayGen,
]

export const PART_MAP: Record<string, PartDef> = Object.fromEntries(PARTS.map((p) => [p.id, p]))

/** Common params every head part receives when post-mounted. */
export const HEAD_PARAMS: ParamDef[] = [
  { ...num('h', '光轴高度', 125, 20, 600, 0.5, 'mm'), hint: '光轴到安装面的距离：台面 / 面包板上即光轴高度；竖直面包板上即光轴离板面的距离' },
  sel('post', '支撑方式', 'post', [
    ['post', 'Ø12.7 接杆 + 接杆架'],
    ['pedestal', 'Ø25 立柱 + 压块'],
    ['pillar', 'Ø38 重型立杆'],
    ['none', '直接安装 (无接杆)'],
  ]),
]

export function getPart(id: string): PartDef {
  const p = PART_MAP[id]
  if (!p) throw new Error(`unknown part ${id}`)
  return p
}

export function paramDefs(def: PartDef): ParamDef[] {
  return def.kind === 'head' ? [...HEAD_PARAMS, ...(def.params ?? [])] : (def.params ?? [])
}

export function defaultParams(def: PartDef): Params {
  const out: Params = {}
  for (const d of paramDefs(def)) out[d.key] = d.def
  if (def.kind === 'head' && def.postStyle) out.post = def.postStyle
  return out
}

export const CATEGORIES: { key: string; label: string }[] = [
  { key: 'platform', label: '平台 / 面包板' },
  { key: 'stage', label: '位移台' },
  { key: 'mount', label: '镜架 / 光机械' },
  { key: 'cage', label: '笼式系统' },
  { key: 'mirror', label: '反射镜' },
  { key: 'lens', label: '透镜' },
  { key: 'objective', label: '物镜' },
  { key: 'splitter', label: '分光 / 二向色' },
  { key: 'polar', label: '偏振 / 非线性' },
  { key: 'filter', label: '滤光 / 散射' },
  { key: 'source', label: '激光器' },
  { key: 'detector', label: '探测 / 成像' },
  { key: 'fiber', label: '光纤' },
  { key: 'misc', label: '样品 / 其它' },
]

// ---------------------------------------------------------------------------
// Automatic mount matching: placing a bare optic on a surface puts it in a
// suitable mount (the user can pick another compatible one, or none).
// ---------------------------------------------------------------------------
const DEFAULT_MOUNT: Record<string, string> = {
  mirAg: 'km1',
  mirE03: 'km1',
  mirE02: 'km1',
  mirNd: 'km1',
  mirAg2: 'km2',
  mirAgH: 'km05',
  lens: 'lm1',
  lensNeg: 'lm1',
  ach: 'lm1',
  ach2: 'lm2',
  objective: 'objMount',
  bsCube: 'cubeMount',
  pbsCube: 'cubeMount',
  sampler: 'kmT',
  bsPlate: 'kmT',
  dichroic: 'kmT',
  hwp: 'rot1',
  bbo: 'lm1',
  filter: 'lm1',
  diffuser: 'lm1',
}

/** Surface-mounted heads that can hold this optic (default first). */
export function mountsFor(opticId: string): PartDef[] {
  const o = PART_MAP[opticId]
  if (!o?.fits) return []
  const out = PARTS.filter((p) => p.kind === 'head' && p.slots?.(defaultParams(p)).some((s) => s.id === 'optic' && s.accepts.includes(o.fits!)))
  const d = DEFAULT_MOUNT[opticId]
  return d ? [...out.filter((p) => p.id === d), ...out.filter((p) => p.id !== d)] : out
}

export function defaultMountFor(opticId: string): string | undefined {
  return mountsFor(opticId)[0]?.id
}

/** Part numbers of a part (or of an item with params): Thorlabs reference + LBTEK equivalent. */
export function partPns(def: PartDef, params?: Params): { thorlabs?: string; lbtek?: string; other?: string } {
  const line = def.bom?.(params ?? defaultParams(def))?.[0]
  const thorlabs = line?.thorlabs ?? def.pn?.thorlabs
  const lbtek = line?.lbtek ?? def.pn?.lbtek ?? (thorlabs ? vendorFor(thorlabs)?.lbtek : undefined)
  return { thorlabs, lbtek, other: line?.other ?? def.pn?.other }
}
/** Compact form for narrow places: drop the explanatory parenthesis. */
export const shortPn = (s?: string) => (s ? s.replace(/\s*[(（].*$/, '').trim() : '')
