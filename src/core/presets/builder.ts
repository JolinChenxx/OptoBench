import { Matrix4, Vector3 } from 'three'
import { defaultParams, getPart } from '../catalog/parts'
import { resolveScene } from '../scene'
import type { Item, Params, Project, TableSpec } from '../types'

let seq = 0
export const uid = (p = 'i') => `${p}${Date.now().toString(36).slice(-4)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`

export interface HeadOpts {
  label?: string
  at: [number, number] // world XY of the optic origin
  H?: number // world beam height
  yaw: number // world yaw of the optic +X axis
  p?: Params
  parent?: string
  attach?: string
  note?: string
}

export class Builder {
  items: Item[] = []
  constructor(
    public table: TableSpec,
    public beamH: number,
  ) {}

  private project(): Project {
    return { id: 'tmp', name: 'tmp', desc: '', table: this.table, beamH: this.beamH, items: this.items }
  }

  /** World matrix of a parent's surface (or the table). */
  surface(parent?: string, attach = 'top'): Matrix4 {
    if (!parent) return new Matrix4()
    const sc = resolveScene(this.project())
    const r = sc.items.get(parent)
    if (!r) throw new Error('no parent ' + parent)
    const s = r.surfaces.find((s) => s.def.id === attach) ?? r.surfaces[0]
    return s.M.clone()
  }

  add(part: string, o: { label?: string; x: number; y: number; z?: number; yaw?: number; p?: Params; parent?: string; attach?: string; note?: string; link?: string }): string {
    const def = getPart(part)
    const id = uid(part.slice(0, 2))
    this.items.push({
      id,
      part,
      label: o.label,
      parent: o.parent,
      attach: o.attach ?? (o.parent ? 'top' : undefined),
      x: o.x,
      y: o.y,
      z: o.z,
      yaw: o.yaw ?? 0,
      p: { ...defaultParams(def), ...(o.p ?? {}) },
      note: o.note,
      link: o.link,
    })
    return id
  }

  /** Place a platform / free part so that its local origin is at world XY (yaw world). */
  place(part: string, o: { label?: string; at: [number, number]; yaw?: number; p?: Params; parent?: string; attach?: string; z?: number; note?: string }): string {
    const S = this.surface(o.parent, o.attach)
    const inv = S.clone().invert()
    const sz = new Vector3().setFromMatrixPosition(S).z
    const lp = new Vector3(o.at[0], o.at[1], sz).applyMatrix4(inv)
    const syaw = (Math.atan2(S.elements[1], S.elements[0]) * 180) / Math.PI
    return this.add(part, { label: o.label, x: r2(lp.x), y: r2(lp.y), z: o.z, yaw: norm180((o.yaw ?? 0) - syaw), p: o.p, parent: o.parent, attach: o.attach, note: o.note })
  }

  /** Place a head part so that its optic origin lands at `at`, beam height H (world). */
  head(part: string, o: HeadOpts): string {
    const def = getPart(part)
    const S = this.surface(o.parent, o.attach)
    const sz = new Vector3().setFromMatrixPosition(S).z
    const H = o.H ?? this.beamH
    const p = { ...defaultParams(def), ...(o.p ?? {}), h: r2(H - sz) }
    const ax = def.axisX ? def.axisX(p) : 0
    const yr = (o.yaw * Math.PI) / 180
    const wx = o.at[0] - ax * Math.cos(yr),
      wy = o.at[1] - ax * Math.sin(yr)
    const inv = S.clone().invert()
    const lp = new Vector3(wx, wy, sz).applyMatrix4(inv)
    const syaw = (Math.atan2(S.elements[1], S.elements[0]) * 180) / Math.PI
    return this.add(part, { label: o.label, x: r2(lp.x), y: r2(lp.y), yaw: norm180(o.yaw - syaw), p, parent: o.parent, attach: o.attach, note: o.note })
  }

  optic(part: string, mount: string, p: Params = {}, label?: string, slot = 'optic', note?: string): string {
    return this.add(part, { label, x: 0, y: 0, p, parent: mount, attach: slot, note })
  }

  /** Mount + optic in one go, optic origin at `at`. */
  mounted(mount: string, optic: string, o: HeadOpts & { op?: Params; opLabel?: string }): { mount: string; optic: string } {
    const m = this.head(mount, { ...o, label: o.label ? `${o.label}座` : undefined })
    const op = this.optic(optic, m, o.op ?? {}, o.label, 'optic', o.note)
    return { mount: m, optic: op }
  }

  /** A folding mirror at `at` taking a beam travelling along dIn into dOut (2D, horizontal). */
  mirror(label: string, at: [number, number], dIn: [number, number], dOut: [number, number], o: Partial<HeadOpts> & { part?: string; mount?: string; op?: Params } = {}) {
    const a = nrm(dIn),
      b = nrm(dOut)
    const n = nrm([b[0] - a[0], b[1] - a[1]])
    const yaw = (Math.atan2(n[1], n[0]) * 180) / Math.PI
    return this.mounted(o.mount ?? 'km1', o.part ?? 'mirAg', { ...o, label, at, yaw: r2(yaw, 1e4) })
  }

  build(meta: Omit<Project, 'items' | 'table' | 'beamH'>): Project {
    return { ...meta, table: this.table, beamH: this.beamH, items: this.items }
  }
}

export const dirs = {
  px: [1, 0] as [number, number],
  nx: [-1, 0] as [number, number],
  py: [0, 1] as [number, number],
  ny: [0, -1] as [number, number],
}

function nrm(v: [number, number]): [number, number] {
  const l = Math.hypot(v[0], v[1]) || 1
  return [v[0] / l, v[1] / l]
}
const r2 = (v: number, k = 1000) => Math.round(v * k) / k
const norm180 = (a: number) => {
  let x = ((a + 180) % 360 + 360) % 360 - 180
  if (Math.abs(x + 180) < 1e-9) x = 180
  return Math.round(x * 1e4) / 1e4
}

export const TABLE_STD: TableSpec = { L: 2400, W: 1200, pitch: 25, offset: 25, thick: 300, legH: 500 }
