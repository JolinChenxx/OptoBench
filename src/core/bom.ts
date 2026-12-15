import { vendorFor } from './catalog/vendors'
import type { Scene } from './scene'
import type { BomLine } from './types'

export interface BomRow extends BomLine {
  key: string
  items: string[]
}

export function buildBom(scene: Scene): BomRow[] {
  const map = new Map<string, BomRow>()
  const add = (l: BomLine, itemId: string) => {
    const key = `${l.thorlabs ?? ''}|${l.other ?? ''}|${l.name}`
    const v = l.thorlabs ? vendorFor(l.thorlabs) : undefined
    const row = map.get(key)
    if (row) {
      row.qty += l.qty
      if (!row.items.includes(itemId)) row.items.push(itemId)
    } else
      map.set(key, {
        ...l,
        lbtek: l.lbtek ?? v?.lbtek,
        daheng: l.daheng ?? v?.daheng,
        key,
        items: [itemId],
      })
  }
  for (const id of scene.order) {
    const r = scene.items.get(id)!
    for (const l of r.def.bom?.(r.params) ?? []) add(l, id)
    if (r.post) for (const l of r.post.bom) add(l, id)
  }
  const order = ['platform', 'stage', 'mount', 'cage', 'mirror', 'lens', 'objective', 'splitter', 'polar', 'filter', 'source', 'detector', 'fiber', 'misc']
  const catOf = (row: BomRow) => {
    const r = scene.items.get(row.items[0])
    return r ? order.indexOf(r.def.cat) : 99
  }
  return [...map.values()].sort((a, b) => catOf(a) - catOf(b) || a.name.localeCompare(b.name))
}

export function bomCsv(rows: BomRow[]): string {
  const esc = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`
  const head = ['名称', '数量', 'Thorlabs', '麓邦 LBTEK', '大恒 Daheng', '其它/品牌', '备注']
  const lines = rows.map((r) => [r.name, r.qty, r.thorlabs, r.lbtek, r.daheng, r.other, r.note].map(esc).join(','))
  return '﻿' + [head.map(esc).join(','), ...lines].join('\n')
}
