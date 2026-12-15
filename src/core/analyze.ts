import { collisionIssues, placementIssues } from './checks'
import { resolveScene, type Scene } from './scene'
import { imagingAnalysis, traceScene, type ImagingInfo, type Issue, type TraceResult } from './trace'
import type { Project } from './types'

export interface Analysis {
  scene: Scene
  trace: TraceResult
  issues: Issue[]
  imaging: ImagingInfo[]
}

export function analyze(project: Project, opts: { imaging?: boolean; collisions?: boolean } = {}): Analysis {
  const scene = resolveScene(project)
  const trace = traceScene(scene)
  const issues = [...trace.issues]
  if (opts.collisions !== false) issues.push(...collisionIssues(scene))
  issues.push(...placementIssues(scene))
  const imaging = opts.imaging === false ? [] : imagingAnalysis(scene, trace)
  for (const im of imaging) {
    if (im.defocus !== undefined && im.dof !== undefined && Math.abs(im.defocus) > Math.max(im.dof, 0.005)) {
      issues.push({
        level: 'warn',
        code: 'defocus',
        msg: `成像离焦：相机 ${scene.items.get(im.cameraId)?.item.label ?? ''} 的物面距靶点 ${im.defocus.toFixed(3)} mm (景深 ±${(im.dof * 1000).toFixed(1)} µm)`,
        items: [im.cameraId],
      })
    }
  }
  const rank = { error: 0, warn: 1, info: 2 }
  issues.sort((a, b) => rank[a.level] - rank[b.level])
  return { scene, trace, issues, imaging }
}
