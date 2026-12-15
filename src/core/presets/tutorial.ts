import type { Project } from '../types'
import { Builder, TABLE_STD } from './builder'

/** Where the tutorial asks for the first mirror (post position, world mm). */
export const TUT_MIRROR: [number, number] = [700, 600]

/**
 * Practice project for the beginner tutorial: an alignment laser whose beam runs
 * along +X at 125 mm, and a beam dump D1 off to the side. The user adds a mirror
 * to send the beam into D1.
 */
export function tutorialProject(): Project {
  const b = new Builder({ ...TABLE_STD }, 125)
  b.head('laserCw', { label: 'LD', at: [380, 600], yaw: 0, note: '635 nm 准直激光，光束沿 +X 方向，光轴高 125 mm' })
  b.head('dump', { label: 'D1', at: [TUT_MIRROR[0], 860], yaw: 90, note: '目标：让激光进入这个光束收集器' })
  return {
    ...b.build({
      id: `tut${Date.now().toString(36)}`,
      name: '新手教程 · 第一条光路',
      desc: '跟着左下角的教程卡片操作：放一片反射镜，把激光转 90° 打进光束收集器 D1。',
      scheme: '教程',
    }),
  }
}
