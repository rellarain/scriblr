import { getKv, setKv } from '../../../../settings/settingsStore'

// Where Review keeps its pick (one per project) and each level's tab (the four consoles, R6), and a way for elsewhere to point it: the Draft's
// Review button opens the chapter's formatted copy.
export type ReviewLevel = 'project' | 'book' | 'chapter'
export interface ReviewPick { kind: ReviewLevel; id: string }

export const reviewPickKey = (projectId: string | null) => `scriblr.writer.review.pick.${projectId ?? 'none'}`
export const REVIEW_TABS_KEY = 'scriblr.writer.review.tabs'

export function reviewChapterCopy(projectId: string | null, chapterId: string) {
  setKv(reviewPickKey(projectId), { kind: 'chapter', id: chapterId } satisfies ReviewPick)
  setKv(REVIEW_TABS_KEY, { ...(getKv<Partial<Record<ReviewLevel, string>>>(REVIEW_TABS_KEY) ?? {}), chapter: 'copy' })
}

// A passage to show in a chapter's formatted copy (a Draft note opened from Review's notes tabs, R8): Review moves to the chapter's copy, and the copy
// selects the passage's sentence once its text is in (PreviewPane), with its flags shown.
export interface PassageTarget { chapterId: string; momentId: string; start: number; end: number }
let pendingPassage: PassageTarget | null = null
const passageListeners = new Set<() => void>()

export function reviewPassage(projectId: string | null, target: PassageTarget) {
  pendingPassage = target
  reviewChapterCopy(projectId, target.chapterId)
  for (const l of passageListeners) l()
}

// The passage waiting for this chapter's copy, looked at (the copy takes it once its text is in).
export function peekPendingPassage(chapterId: string): PassageTarget | null {
  return pendingPassage && pendingPassage.chapterId === chapterId ? pendingPassage : null
}

// The passage waiting for this chapter's copy, taken once (null when there is none).
export function takePendingPassage(chapterId: string): PassageTarget | null {
  if (!pendingPassage || pendingPassage.chapterId !== chapterId) return null
  const target = pendingPassage
  pendingPassage = null
  return target
}

export function subscribePendingPassage(listener: () => void): () => void {
  passageListeners.add(listener)
  return () => { passageListeners.delete(listener) }
}
