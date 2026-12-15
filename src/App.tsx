import { useEffect } from 'react'
import { useStore } from './store/useStore'
import { viewHandle, Viewport } from './three/Viewport'
import { anchorOf, captureStart, groupPatches, selectionRoots } from './three/group'
import { Vector3 } from 'three'
import { BomDialog, Compass, Help, StatusBar, TopBar, ViewDock } from './ui/Chrome'
import { GroupPanel, Inspector } from './ui/Inspector'
import { Library, Tree } from './ui/Library'
import { Overview } from './ui/Overview'
import { LabelLayer } from './ui/LabelLayer'
import { Tutorial } from './ui/Tutorial'

/** current selection as a list (multi-selection, or the single selected part) */
const sel = (s: ReturnType<typeof useStore.getState>) => (s.multi.length > 1 ? s.multi : s.selected ? [s.selected] : [])

export function App() {
  const st = useStore()
  const { selected, panel, showBom, showHelp, toast, placing } = st

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const s = useStore.getState()
      const mod = e.ctrlKey || e.metaKey
      // look-only mode: keys that would move / rotate / delete / duplicate are ignored
      const editKey = e.key.startsWith('Arrow') || e.key === 'PageUp' || e.key === 'PageDown' || e.key === 'Delete' || e.key === 'Backspace' || ((e.key === 'r' || e.key === 'R') && !mod) || (mod && e.key.toLowerCase() === 'd')
      if (s.tool === 'view' && editKey && s.selected) {
        e.preventDefault()
        s.notify('观看模式：元件已锁定，按 V 或点底部“编辑”后才能移动 / 删除')
        return
      }
      if ((e.key === 'v' || e.key === 'V') && !mod) {
        s.set({ tool: s.tool === 'view' ? 'select' : 'view', measureA: null, placing: null })
        s.notify(s.tool === 'view' ? '编辑模式：可以拖动元件' : '观看模式：只看不动，点元件只会选中查看')
        return
      }
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) s.redo()
        else s.undo()
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        s.redo()
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        const ids = sel(s)
        if (ids.length > 1) s.duplicateMany(ids)
        else if (s.selected) s.duplicate(s.selected)
      } else if (mod && e.key.toLowerCase() === 'a') {
        // select every part standing on the table
        e.preventDefault()
        s.setSelection(s.analysis.scene.order.filter((id) => !s.analysis.scene.items.get(id)!.parent))
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        const ids = sel(s)
        if (ids.length > 1) s.removeMany(ids)
        else if (s.selected) s.removeItem(s.selected)
      } else if (e.key === 'Escape') {
        if (s.placing) s.setPlacing(null)
        else if (s.tool === 'measure') s.set(s.measureA ? { measureA: null } : { tool: 'select' })
        else if (s.tool === 'box') s.set({ tool: 'select' })
        else s.select(null)
        s.set({ showBom: false, showHelp: false, showProjects: false })
      } else if (e.key.startsWith('Arrow') || e.key === 'PageUp' || e.key === 'PageDown') {
        // nudge the selection: arrows follow the screen, PageUp/Down change the axis height
        const sc = s.analysis.scene
        const starts = captureStart(sc, selectionRoots(sc, sel(s)))
        if (!starts.length) return
        e.preventDefault()
        const step = e.altKey ? 0.1 : e.shiftKey ? 12.5 : 1
        s.commit()
        if (e.key === 'PageUp' || e.key === 'PageDown') {
          s.applyPatches(groupPatches(starts, { dh: e.key === 'PageUp' ? step : -step }))
          return
        }
        const th = viewHandle.theta
        const up = [-Math.cos(th), -Math.sin(th)],
          right = [-Math.sin(th), Math.cos(th)]
        const v = e.key === 'ArrowUp' ? up : e.key === 'ArrowDown' ? [-up[0], -up[1]] : e.key === 'ArrowRight' ? right : [-right[0], -right[1]]
        // move along whichever axis of the (first) part's mounting surface is closest to the screen direction
        const S = starts[0].S
        const ax = new Vector3(1, 0, 0).transformDirection(S),
          ay = new Vector3(0, 1, 0).transformDirection(S)
        const px = v[0] * ax.x + v[1] * ax.y,
          py = v[0] * ay.x + v[1] * ay.y
        const d = Math.abs(px) >= Math.abs(py) ? ax.multiplyScalar(Math.sign(px) * step) : ay.multiplyScalar(Math.sign(py) * step)
        s.applyPatches(groupPatches(starts, { d }))
      } else if ((e.key === 'b' || e.key === 'B') && !mod) {
        s.set({ tool: s.tool === 'box' ? 'select' : 'box', measureA: null, placing: null })
      } else if ((e.key === 'm' || e.key === 'M') && !mod) {
        s.set({ tool: s.tool === 'measure' ? 'select' : 'measure', measureA: null, placing: null })
      } else if ((e.key === 'r' || e.key === 'R') && !s.placing && s.selected) {
        // rotate the selection: a single part about its post, a group about its centre
        const sc = s.analysis.scene
        const roots = selectionRoots(sc, sel(s))
        if (!roots.length) return
        const starts = captureStart(sc, roots)
        const pivot = roots.length === 1 ? starts[0].P.clone() : roots.reduce((a, r) => a.add(anchorOf(r)), new Vector3()).divideScalar(roots.length)
        const ang = ((e.shiftKey ? 15 : 90) * Math.PI) / 180
        s.commit()
        s.applyPatches(groupPatches(starts, { rot: { angle: ang, axis: starts[0].n, pivot } }))
      } else if (e.key === 'f' || e.key === 'F') {
        if (s.selected) s.focus(s.selected)
      } else if (e.key === 't' || e.key === 'T') s.setView({ cam: 'top' })
      else if ((e.key === 'q' || e.key === 'Q') && s.view.cam === 'top') viewHandle.spin?.(-90)
      else if ((e.key === 'e' || e.key === 'E') && s.view.cam === 'top') viewHandle.spin?.(90)
      else if (e.key === 'p' || e.key === 'P') s.setView({ cam: 'persp' })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className={`app ${placing ? 'is-placing' : ''} ${st.tool === 'measure' || st.tool === 'box' ? 'is-measuring' : ''} ${st.tool === 'view' ? 'is-viewing' : ''}`}>
      <TopBar />
      <div className="main">
        <aside className="panel left">
          <div className="tabs">
            <button className={panel === 'library' ? 'on' : ''} onClick={() => st.set({ panel: 'library' })}>
              元件库
            </button>
            <button className={panel === 'tree' ? 'on' : ''} onClick={() => st.set({ panel: 'tree' })}>
              结构树 <span className="count">{st.project.items.length}</span>
            </button>
          </div>
          {panel === 'library' ? <Library /> : <Tree />}
        </aside>
        <section className="stage">
          <Viewport />
          <LabelLayer />
          <ViewDock />
          <Compass />
          <Tutorial />
          {toast && <div className="toast">{toast}</div>}
        </section>
        <aside className="panel right">{st.multi.length > 1 ? <GroupPanel /> : selected ? <Inspector id={selected} /> : <Overview />}</aside>
      </div>
      <StatusBar />
      {showBom && <BomDialog />}
      {showHelp && <Help />}
    </div>
  )
}
