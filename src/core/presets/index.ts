import type { Project } from '../types'
import { scheme1 } from './scheme1'
import { scheme2 } from './scheme2'
import { scheme3 } from './scheme3'
import { scheme4 } from './scheme4'
import { scheme5 } from './scheme5'
import { scheme6 } from './scheme6'

export interface PresetEntry {
  id: string
  tag: string
  title: string
  make: () => Project
}

export const PRESETS: PresetEntry[] = [
  { id: 'scheme-1', tag: '1', title: '论文原方案复刻 (水平)', make: scheme1 },
  { id: 'scheme-2', tag: '2', title: 'Z 轴下打 (纳秒泵浦)', make: scheme2 },
  { id: 'scheme-3', tag: '3', title: '飞秒泵浦–探测 (光学延迟线)', make: () => scheme3() },
  { id: 'scheme-4', tag: '4', title: '全功能超快诊断 (满台面)', make: () => scheme4() },
  { id: 'scheme-5', tag: '5', title: '纳秒泵浦 + 干涉/光谱', make: scheme5 },
  { id: 'scheme-6', tag: '6', title: '竖直面包板 (潜望升降)', make: scheme6 },
]
