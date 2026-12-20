import { ApiError, api } from './client'
import type { DraftChapter, DraftMoment, ProjectAnalytics } from '../types'

// Plain-fetch counterparts of the React Query hooks in draft.ts, for the
// Writer interface (which has no QueryClientProvider): read a whole
// chapter's moment bodies in one call, and save one moment's body.

export async function getChapterDraft(projectId: string, chapterId: string): Promise<DraftChapter> {
  try {
    return await api.get<DraftChapter>(`/projects/${encodeURIComponent(projectId)}/draft/chapter/${encodeURIComponent(chapterId)}`)
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return { schemaVersion: 2, chapterId, updatedAt: new Date().toISOString(), moments: {} }
    }
    throw err
  }
}

// The drafts of several chapters at once, in the order asked for (one with no text yet is empty), for a book on one page.
export const getDrafts = (projectId: string, chapterIds: string[]): Promise<DraftChapter[]> =>
  api.get<DraftChapter[]>(`/projects/${encodeURIComponent(projectId)}/drafts?${chapterIds.map(id => `chapter=${encodeURIComponent(id)}`).join('&')}`)

// Written text cut or joined (backend storage/draft_arrange.py): each target's text is made of the pieces named, in order. What is neither in a piece nor said to
// be left out (a heading that became a title) is refused, so no words are lost; what is on the text goes with it. Answers with the chapters that changed.
export interface DraftPiece { chapterId: string; momentId: string; start: number; end: number }
export interface DraftTarget { chapterId: string; momentId: string; pieces: DraftPiece[] }
export const arrangeDrafts = (projectId: string, targets: DraftTarget[], leftOut: DraftPiece[] = []): Promise<DraftChapter[]> =>
  api.post<DraftChapter[]>(`/projects/${encodeURIComponent(projectId)}/drafts/arrange`, { targets, leftOut })

export interface WordCounts {
  chapters: Record<string, number>
  books: Record<string, number>
  // Every outline node's count (moments, scenes, acts, arcs too); a node with no draft text is absent.
  nodes: Record<string, number>
}

// Every node's total draft word count in one call (from the analytics roll-up),
// keyed by node id.
export async function getWordCounts(projectId: string): Promise<WordCounts> {
  const analytics = await api.get<ProjectAnalytics>(`/projects/${encodeURIComponent(projectId)}/analytics`)
  return {
    chapters: Object.fromEntries(analytics.perChapter.map(c => [c.nodeId, c.wordCount])),
    books: Object.fromEntries(analytics.perBook.map(b => [b.nodeId, b.wordCount])),
    nodes: analytics.nodeWordCounts ?? {},
  }
}

export function putMomentDraft(projectId: string, chapterId: string, momentId: string, body: string): Promise<DraftMoment> {
  return api.put<DraftMoment>(
    `/projects/${encodeURIComponent(projectId)}/draft/chapter/${encodeURIComponent(chapterId)}/moment/${encodeURIComponent(momentId)}`,
    { outlineNodeId: momentId, body },
  )
}
