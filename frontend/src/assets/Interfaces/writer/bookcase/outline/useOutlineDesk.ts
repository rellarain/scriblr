import { useEffect, useMemo, useState } from 'react'
import type { ChapterStatus, OutlineNode } from '../../../../../api/types'
import { chapterGoal, wordGoals, type WordGoals } from '../../../../../lib/wordGoals'
import type { WordCounts } from '../../../../../api/draftFetch'
import { pointsByTarget } from '../../plotPlacement'
import type { PlacedPoint } from '../../plotTree'
import { useRevisionFlags } from '../../useRevisionFlags'
import { fetchWordCounts } from '../../useWordCounts'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import type { Flags } from '../NodeFlags'
import { chaptersOf, type OutlineIndex } from '../plot/assigning'
import { chapterStatus } from './chapterStatus'
import { usedLevels } from './levels'
import { pointsIn } from './settingsUp'

// What the Outline tile's parts share: the outline by node, the levels used, every node's words (read again a moment after anything is saved), the books' word
// goals, the plotpoints on each node, and the revision flags.

const NONE: WordCounts = { chapters: {}, books: {}, nodes: {} }
const AGAIN_MS = 900
export function useLiveWords(projectId: string | null): WordCounts {
  const [counts, setCounts] = useState<WordCounts>(NONE)
  useEffect(() => {
    if (!projectId) return undefined
    let gone = false, timer: ReturnType<typeof setTimeout> | null = null
    const read = () => { fetchWordCounts(projectId).then(next => { if (!gone && next?.nodes) setCounts(next) }, () => {}) }
    const soon = () => { if (timer) clearTimeout(timer); timer = setTimeout(read, AGAIN_MS) }
    read()
    window.addEventListener('scriblr:changed', soon)
    return () => { gone = true; if (timer) clearTimeout(timer); window.removeEventListener('scriblr:changed', soon) }
  }, [projectId])
  return counts
}

export interface OutlineDesk {
  w: WriterWorkspace
  ix: OutlineIndex
  used: ReturnType<typeof usedLevels>
  words: (id: string) => number
  goals: (bookId: string) => WordGoals
  // The words a chapter or an arc is to have (its own goal, the estimate, or the sum; 0 = none).
  goalOf: (node: OutlineNode) => number
  status: (chapter: OutlineNode) => { status: ChapterStatus; byHand: boolean }
  points: Map<string, PlacedPoint[]>
  flags: Flags
  openPlot: (id: string) => void
}

export function useOutlineDesk(w: WriterWorkspace, ix: OutlineIndex, openPlot: (id: string) => void): OutlineDesk {
  const counts = useLiveWords(w.activeProjectId)
  const flags = useRevisionFlags(w.activeProjectId, true)
  const levels = w.activeProject?.settings.outlineLevels
  const used = useMemo(() => usedLevels(levels, w.outlineNodes), [levels, w.outlineNodes])
  const points = useMemo(() => pointsByTarget(w.plotNodes), [w.plotNodes])
  const words = (id: string) => counts.nodes[id] ?? 0
  const goals = (bookId: string) => wordGoals(ix.byId.get(bookId) ?? { wordCountGoal: null, chapterCountTarget: null }, chaptersOf(ix, bookId))
  const bookOf = (node: OutlineNode) => ix.chain(node.id).find(n => n.kind === 'book')
  const goalOf = (node: OutlineNode): number => {
    const book = bookOf(node)
    if (!book) return 0
    const g = goals(book.id)
    if (node.kind === 'book') return g.total
    return node.kind === 'chapter' ? chapterGoal(node, g) : node.kind === 'arc' ? chaptersOf(ix, node.id).reduce((a, c) => a + chapterGoal(c, g), 0) : 0
  }
  return {
    w, ix, used, words, goals, goalOf, points, flags, openPlot,
    status: chapter => chapterStatus(ix, chapter, { points: pointsIn(ix, w.plotNodes, chapter.id).length, words: words(chapter.id), goal: goalOf(chapter), flags: flags.flags }),
  }
}
