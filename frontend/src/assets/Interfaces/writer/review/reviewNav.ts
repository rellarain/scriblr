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
