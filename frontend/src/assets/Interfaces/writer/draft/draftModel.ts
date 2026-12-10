import type { OutlineNode } from '../../../../api/types'
import type { ChildIndex } from '../outlineTree'

// Every moment in the chapter that has any draft text.
export function chapterHasDraft(bodies: Record<string, string>): boolean {
  return Object.values(bodies).some(body => body.trim() !== '')
}

// The titles stacked above a chapter on the left page: its series, book and arc, outermost first.
export function parentTrail(chapterId: string, nodeById: Map<string, OutlineNode>): OutlineNode[] {
  const trail: OutlineNode[] = []
  let current = nodeById.get(chapterId)
  for (let guard = 0; current && guard < 16; guard += 1) {
    current = current.parentId ? nodeById.get(current.parentId) : undefined
    if (current && (current.kind === 'series' || current.kind === 'book' || current.kind === 'arc')) trail.unshift(current)
  }
  return trail
}

