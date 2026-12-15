// Installation sheet: one row per part that is fixed to a surface.
import { Vector3 } from 'three'
import { dirText, guideText, holeName, type MountGuide } from './mounting'
import type { Scene } from './scene'

export interface InstallRow {
  id: string
  label: string
  name: string
  surface: string
  hole: string
  dx: number | null
  dy: number | null
  dir: string
  axisH: number | null
  support: string
  x: number
  y: number
  yaw: number
  text: string
  guide: MountGuide
}

export function installRows(scene: Scene): InstallRow[] {
  const out: InstallRow[] = []
  for (const id of scene.order) {
    const r = scene.items.get(id)!
    const g = r.mount
    if (!r.onSurface || !g) continue
    const O = new Vector3().setFromMatrixPosition(r.O)
    out.push({
      id,
      label: r.item.label ?? '',
      name: r.def.name,
      surface: r.parent ? (scene.items.get(r.parent)?.item.label ?? g.surface) + ' · ' + g.surface : g.surface,
      hole: g.hole ? holeName(g.hole) : '—',
      dx: g.hole ? g.dx : null,
      dy: g.hole ? g.dy : null,
      dir: g.ang !== undefined ? dirText(g.ang) : '',
      axisH: r.def.kind === 'head' ? Math.round((O.z - r.surfaceZ) * 10) / 10 : null,
      support: r.post?.bom.map((b) => b.thorlabs).join(' + ') ?? '',
      x: r.item.x,
      y: r.item.y,
      yaw: r.item.yaw,
      text: guideText(g),
      guide: g,
    })
  }
  // install order: things on the table first, then things on platforms
  return out.sort((a, b) => (a.surface === b.surface ? a.y - b.y || a.x - b.x : a.surface === '光学平台' ? -1 : b.surface === '光学平台' ? 1 : a.surface < b.surface ? -1 : 1))
}

export function installCsv(rows: InstallRow[]): string {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const head = ['标签', '元件', '安装面', '螺丝孔 (列,行)', 'ΔX 相对孔 (mm)', 'ΔY 相对孔 (mm)', '底座槽朝向', '光轴高度 (mm)', '支撑件', 'X (mm)', 'Y (mm)', '朝向 (°)', '说明']
  const lines = [head.join(',')]
  for (const r of rows) lines.push([r.label, r.name, r.surface, r.hole, r.dx, r.dy, r.dir, r.axisH, r.support, r.x, r.y, r.yaw, r.text].map(esc).join(','))
  return '﻿' + lines.join('\n')
}
