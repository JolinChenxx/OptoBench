// Core data model for OptoBench. All lengths in millimetres, angles in degrees,
// wavelengths in nanometres, power in watts, time in seconds unless noted.

export type V3 = [number, number, number]

export type MatKey =
  | 'anod' // black anodised aluminium (Thorlabs/LBTEK style)
  | 'anodSoft'
  | 'steel' // stainless posts / table skin
  | 'alu' // bare / clear anodised aluminium
  | 'brass'
  | 'glass'
  | 'mirror'
  | 'gold'
  | 'copper'
  | 'rubber'
  | 'board'
  | 'laser' // laser housing paint
  | 'laserAccent'
  | 'camera'
  | 'white'
  | 'cable'
  | 'crystal'
  | 'objective'
  | 'objectiveBand'
  | 'red'
  | 'blue'
  | 'sensor'
  | 'led'

export type PrimKind = 'box' | 'cyl' | 'ring'

/** A geometric primitive in a part's local frame. Cylinders/rings default to axis z. */
export interface Prim {
  k: PrimKind
  size?: V3 // box full size
  r?: number // cyl / ring outer radius
  ri?: number // ring inner radius
  h?: number // cyl / ring length along axis
  axis?: 'x' | 'y' | 'z'
  pos: V3 // centre
  rot?: V3 // extra euler (deg) about the centre
  mat: MatKey
  /** beam passes through this primitive (ignored for beam blocking) */
  pass?: boolean
  /** excluded from part-to-part collision */
  nocol?: boolean
  /** belongs to a moving carriage: excluded from collisions with own children */
  carriage?: boolean
  /** not rendered (beam-blocking helper geometry) */
  hidden?: boolean
}

export interface Frame {
  p: V3
  r?: V3 // euler XYZ deg
}

export interface SurfaceDef {
  id: string
  label: string
  frame: Frame
  size: [number, number] // usable extents along local x / y
  holes?: { pitch: number; offset?: [number, number] }
}

export interface SlotDef {
  id: string
  label: string
  frame: Frame // optic local frame: +X is the optical axis / mirror normal
  accepts: string[]
}

export type OpticType =
  | 'mirror'
  | 'splitter' // plate BS, beam sampler, dichroic, PBS cube
  | 'lens'
  | 'waveplate'
  | 'filter'
  | 'iris'
  | 'retro'
  | 'sink'
  | 'fiberIn'
  | 'shg'
  | 'diffuser'
  | 'window'

export interface OpticDef {
  t: OpticType
  c: V3
  n: V3 // normal (mirror/splitter) or axis (lens, filter...)
  up?: V3 // reference "up" in the optic plane
  r?: number // clear aperture radius
  rect?: [number, number] // rectangular half extents (side, up)
  cube?: number // cube edge length for cube splitters
  R?: number // reflectance for splitters
  f?: number // focal length
  edge?: number // dichroic cut-on/cut-off (nm)
  pass?: 'short' | 'long'
  band?: [number, number] // filter transmission band (nm)
  T?: number // in-band transmission
  od?: number // ND optical density (attenuation everywhere)
  pbs?: boolean
  ng?: number // group index of glass
  thick?: number // glass thickness traversed (mm)
  wp?: 'hwp' | 'qwp'
  wpAngle?: number // fast-axis angle (deg) from optic 'up'
  eff?: number // SHG efficiency
  kind?: SinkKind
  label?: string
  fiber?: { core: number; na: number; length: number; ng: number }
  fc?: number // fibre coupling lens focal length
  na?: number
  wd?: number
  fieldR?: number // objective: object-side field radius (mm)
  diffAngle?: number // diffuser full scattering angle (deg)
  oneSided?: boolean // mirror: back side blocks
  coat?: [number, number] // usable coating range (nm)
}

export type SinkKind =
  | 'camera'
  | 'pd'
  | 'dump'
  | 'power'
  | 'sample'
  | 'profiler'
  | 'spectrometer'
  | 'screen'
  | 'fiberOut'

export interface SourceDef {
  c: V3
  dir: V3
  up: V3
  lambda: number // nm
  power: number // W (average)
  rep: number // Hz
  tau: number // s pulse duration
  w0: number // mm waist radius (1/e^2) at output
  m2: number
  pol: 'h' | 'v' | 'none'
  label: string
}

export type ParamValue = number | string | boolean

export interface ParamDef {
  key: string
  label: string
  type: 'number' | 'select' | 'bool'
  def: ParamValue
  min?: number
  max?: number
  step?: number
  unit?: string
  options?: { v: ParamValue; l: string }[]
  hint?: string
  /** shown as a big slider in the inspector (e.g. stage position, focus) */
  live?: boolean
}

export type Params = Record<string, ParamValue>

export interface BomLine {
  name: string
  thorlabs?: string
  lbtek?: string
  daheng?: string
  other?: string
  qty: number
  note?: string
}

export type CatKey =
  | 'platform'
  | 'stage'
  | 'mount'
  | 'cage'
  | 'mirror'
  | 'lens'
  | 'splitter'
  | 'polar'
  | 'filter'
  | 'objective'
  | 'source'
  | 'detector'
  | 'fiber'
  | 'misc'

/**
 * kind:
 *  - 'platform': sits on a surface, exposes surfaces (breadboards, stages, risers)
 *  - 'head': a functional head (mount / device) that is post-mounted when placed on
 *            a surface, or bolted directly when placed into a slot. Its head(), slots(),
 *            optics() and source() are expressed in the *optic frame* (origin = optic
 *            centre, +X = optical axis / mirror normal, +Z = up).
 *  - 'optic': an optical element that lives in a slot; everything in the slot frame.
 *  - 'free': sits on a surface, geometry/optics in its local frame (lasers, towers...).
 */
export type PartKind = 'platform' | 'head' | 'optic' | 'free'

export interface PartDef {
  id: string
  kind: PartKind
  cat: CatKey
  name: string
  sub?: string
  desc?: string
  icon: string
  pn?: { thorlabs?: string; lbtek?: string; daheng?: string; other?: string }
  params?: ParamDef[]
  /** optic / head parts: slot class they fit */
  fits?: string
  /** platform / free: geometry in local frame */
  build?: (p: Params) => Prim[]
  /** head: geometry around the optic origin */
  head?: (p: Params) => Prim[]
  /** head: optical axis to mount bottom distance */
  drop?: (p: Params) => number
  /** head: optic origin offset (+X) from the post axis */
  axisX?: (p: Params) => number
  /** head: default post style */
  postStyle?: string
  surfaces?: (p: Params) => SurfaceDef[]
  slots?: (p: Params) => SlotDef[]
  optics?: (p: Params) => OpticDef[]
  source?: (p: Params) => SourceDef | null
  /** fibre output: emits whatever its linked fibre input receives */
  emitter?: (p: Params) => { c: V3; dir: V3; up: V3; f: number }
  bom?: (p: Params) => BomLine[]
}

export interface Item {
  id: string
  part: string
  label?: string
  parent?: string // undefined => optical table
  attach?: string // surface id / slot id on the parent
  x: number
  y: number
  z?: number
  yaw: number
  tilt?: [number, number] // advanced: rotation about local x then y (deg)
  p: Params
  link?: string // fibre: id of the output item this input feeds
  locked?: boolean
  note?: string
}

export interface TableSpec {
  L: number // along X
  W: number // along Y
  pitch: number
  offset: number // first hole from edge
  thick: number
  legH: number
}

export interface Project {
  id: string
  name: string
  desc: string
  table: TableSpec
  beamH: number
  items: Item[]
  notes?: { title: string; body: string }[]
  scheme?: string
  /** electronic delay (s) per source item id: pulse emission time offset */
  timing?: Record<string, number>
}
