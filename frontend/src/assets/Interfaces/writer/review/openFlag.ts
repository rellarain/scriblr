import type { WriterWorkspace } from '../useWriterWorkspace'
import type { RevisionFlag } from '../schedule/scheduleApi'
import { requestTab } from '../levels/levelNav'
import { nearestOfKind } from '../outlineTree'
import { reviewPassage } from './reviewNav'

const PROJECT_LEVEL = 'scriblr.writer.project'

// Opens what a revision flag is on, where it is (Review's notes tabs, the four consoles R8): a passage in its chapter's formatted copy (Review moves
// there and selects it); a plot node in the Plot console; an outline node in the Outline console (a book opened; a chapter, or a node in one,
// chosen); the project's own flags are not opened anywhere.
export function openFlag(w: WriterWorkspace, f: RevisionFlag) {
  if (f.scope === 'passage' && f.chapterId && f.momentId) {
    reviewPassage(w.activeProjectId, { chapterId: f.chapterId, momentId: f.momentId, start: f.start, end: f.end })
    requestTab(PROJECT_LEVEL, 'review')
    return
  }
  if (f.scope !== 'node' || !f.nodeId) return
  if (f.tree === 'plot') {
    w.focusPlotNode(f.nodeId)
    requestTab(PROJECT_LEVEL, 'plot')
    return
  }
  const node = w.outlineNodes.find(n => n.id === f.nodeId)
  if (!node) return
  const book = node.kind === 'book' ? node : nearestOfKind(w.outlineNodes, node.id, 'book')
  const chapter = node.kind === 'chapter' ? node : nearestOfKind(w.outlineNodes, node.id, 'chapter')
  if (chapter) w.selectChapter(chapter.id)
  else if (book) { w.openBook(book.id); return }
  requestTab(PROJECT_LEVEL, 'outline')
}

// Whether a flag has somewhere to open.
export const canOpen = (f: RevisionFlag) => (f.scope === 'passage' ? !!f.chapterId && !!f.momentId && !f.stale : f.scope === 'node' && !!f.nodeId)
