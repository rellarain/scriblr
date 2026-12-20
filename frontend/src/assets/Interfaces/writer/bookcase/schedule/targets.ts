import type { ProjectFacts } from '../../../../../lib/goalFacts'
import type { QuickTarget } from '../../../../../lib/quickAdd'

// What of a project a session or an item can be about: its books down to scenes, and its categories and plotlines.
const OUTLINE = new Set(['book', 'arc', 'chapter', 'act', 'scene'])
const PLOT = new Set(['category', 'plotline'])
export function targetsOf(facts: ProjectFacts | undefined): QuickTarget[] {
  if (!facts) return []
  return [
    ...facts.outline.filter(n => OUTLINE.has(n.kind)).map(n => ({ id: n.id, title: n.title || `Untitled ${n.kind}`, tree: 'outline' as const, kind: n.kind })),
    ...facts.plot.filter(n => PLOT.has(n.kind)).map(n => ({ id: n.id, title: n.title || `Untitled ${n.kind}`, tree: 'plot' as const, kind: n.kind })),
  ]
}
