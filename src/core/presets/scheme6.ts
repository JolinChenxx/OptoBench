import type { Project } from '../types'
import { Builder, TABLE_STD } from './builder'

/**
 * Example 6 — vertical breadboard. A beam at table height (125 mm) is lifted by a
 * two-mirror periscope built on the front face of a vertical breadboard, then runs
 * horizontally along the board at 425 mm through an iris and a lens onto a camera,
 * all mounted on the board face (posts stick out of the board, "光轴高度" = distance
 * of the beam from the face).
 *
 * Face coordinates: X along the board, Y = height relative to the board centre.
 */
export function scheme6(): Project {
  const b = new Builder({ ...TABLE_STD }, 125)
  const L = 600,
    H = 600,
    STAND = 75 // beam distance from the board face
  const BX = 900 // board centre X
  const FACE_Y = 600 + STAND // world Y of the front face (beam runs along Y = 600)
  const ZC = H / 2 // world Z of the face origin
  const vb = b.add('vbb', { label: 'VB', x: BX, y: FACE_Y + 6.35, yaw: 0, p: { L, H, z0: 0 }, note: '竖直面包板 600×600：正面朝 −Y，镜架接杆垂直板面伸出 75 mm' })

  // a part on the face whose optical centre is at world (x, z); kinematic mounts sit axisX off the post
  const onFace = (part: string, label: string, x: number, z: number, yaw: number, ax: number, p: Record<string, number | string> = {}, note?: string) => {
    const r = (yaw * Math.PI) / 180
    return b.add(part, { label, x: +(x - BX - ax * Math.cos(r)).toFixed(3), y: +(z - ZC - ax * Math.sin(r)).toFixed(3), yaw, p: { h: STAND, ...p }, parent: vb, attach: 'front', note })
  }

  // ---- on the table: alignment laser + iris at 125 mm
  b.head('laserCw', { label: 'LD', at: [380, 600], yaw: 0, note: '635 nm 准直激光 (演示用，可换成实际光源)' })
  b.head('iris', { label: 'IR1', at: [560, 600], yaw: 0, p: { ap: 6 } })

  // ---- periscope on the board face: up 300 mm, then along the board
  const P1 = onFace('km1', 'P1座', 700, 125, 135, 9)
  b.optic('mirE02', P1, {}, 'P1', 'optic', '水平 → 竖直向上 (镜面法线在板面内 135°)')
  const P2 = onFace('km1', 'P2座', 700, 425, -45, 9)
  b.optic('mirE02', P2, {}, 'P2', 'optic', '竖直 → 水平，沿板面 +X')

  // ---- horizontal path at 425 mm along the board
  onFace('iris', 'IR2', 800, 425, 0, 0, { ap: 6 })
  const L1 = onFace('lm1', 'L1座', 950, 425, 0, 0)
  b.optic('lens', L1, { f: 100, coat: 'A' }, 'L1')
  onFace('camera', 'CAM', 1071.1, 425, 0, 0, {}, '透镜焦面上的相机 (看聚焦光斑)')

  return b.build({
    id: 'scheme-6',
    name: '方案 6 · 竖直面包板 (潜望升降 + 竖直面光路)',
    desc: '竖直面包板的用法示例：台面 125 mm 的光束经板面上的两片 45° 反射镜升到 425 mm，再沿板面水平经过光阑、透镜聚焦到相机。板面上的元件接杆垂直于板面，“光轴高度”是光轴到板面的距离；选中板面元件可在检查器里直接改“离台面高度”。',
    scheme: '竖直面包板',
  })
}
