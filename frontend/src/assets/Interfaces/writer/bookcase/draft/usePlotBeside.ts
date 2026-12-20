import { useMemo } from 'react'
import { textOf } from '../../plotFields'
import { pointsByTarget } from '../../plotPlacement'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { relevantLines, type OutlineIndex } from '../plot/assigning'
import { nodeLook } from '../plot/plotLook'
import type { RowLine, RowPoint } from './DraftRow'
import type { DraftRow } from './pages'

// What of the plot is beside the rows of the Draft's page, by outline node: the plotpoints assigned to each, and the plotlines that matter in each chapter.
export function usePlotBeside(w: WriterWorkspace, ix: OutlineIndex, rows: DraftRow[]): { points: Map<string, RowPoint[]>; lines: Map<string, RowLine[]> } {
  const { plotNodes, plotNodeById: byId, projectHue } = w
  const points = useMemo(() => {
    const out = new Map<string, RowPoint[]>()
    for (const [id, list] of pointsByTarget(plotNodes)) {
      out.set(id, list.map(p => ({
        ...p, title: textOf(p.point, byId).title.trim() || 'Untitled plotpoint', line: byId.get(p.point.parentId ?? '')?.title.trim() || 'Untitled plotline', look: nodeLook(p.point, byId, projectHue),
      })))
    }
    return out
  }, [plotNodes, byId, projectHue])
  const lines = useMemo(() => {
    const out = new Map<string, RowLine[]>()
    for (const { node } of rows) {
      if (node?.kind !== 'chapter' || out.has(node.id)) continue
      const list = relevantLines(ix, node.id).flatMap(id => { const n = byId.get(id); return n ? [{ id, title: n.title.trim() || 'Untitled plotline', look: nodeLook(n, byId, projectHue) }] : [] })
      if (list.length) out.set(node.id, list)
    }
    return out
  }, [ix, rows, byId, projectHue])
  return { points, lines }
}
