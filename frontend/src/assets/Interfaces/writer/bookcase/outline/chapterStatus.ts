import type { ChapterStatus, OutlineNode } from '../../../../../api/types'
import type { RevisionFlag } from '../../schedule/scheduleApi'
import type { OutlineIndex } from '../plot/assigning'
import { toChapterStatus } from '../../../../../lib/desk/unitStatus'
import { insideOf } from './settingsUp'

// How far a chapter has come: an idea; outlined, with a plotpoint or a lower level; drafted, at its word goal; revised, when it has been drafted and every revision
// on it is resolved. Said by hand, it stays that until it is cleared.

export const STATUSES: ChapterStatus[] = ['idea', 'outlined', 'drafted', 'revised']
export const STATUS_NAME: Record<ChapterStatus, string> = { idea: 'Idea', outlined: 'Outlined', drafted: 'Drafted', revised: 'Revised' }

export function chapterStatus(ix: OutlineIndex, chapter: OutlineNode, has: { points: number; words: number; goal: number; flags: RevisionFlag[] }): { status: ChapterStatus; byHand: boolean } {
  // (One said in the desk's words is read as the bookcase's.)
  const said = toChapterStatus(chapter.status)
  if (said) return { status: said, byHand: true }
  const worked = (status: ChapterStatus) => ({ status, byHand: false })
  if (has.goal > 0 && has.words >= has.goal) {
    const inside = new Set([chapter.id, ...insideOf(ix, chapter.id).map(n => n.id)])
    const mine = has.flags.filter(f => f.chapterId === chapter.id || (f.tree === 'outline' && !!f.nodeId && inside.has(f.nodeId)))
    return worked(mine.length > 0 && mine.every(f => f.resolvedAt) ? 'revised' : 'drafted')
  }
  return worked(has.points > 0 || ix.kids(chapter.id).length > 0 ? 'outlined' : 'idea')
}
