import { api } from './client'

// The marks on a project's draft (backend api/marks.py): plotpoints pinned to sentences, notes, footnotes and reactions. Each is on the characters
// [start, end) of a moment's text and follows it as it is edited; `stale` says the text is gone (its words are in `snippet`).
// The desk (D1) adds a placeholder (words to come back to), and a set-up and its payoff (each with the other's id in `pairId`); nothing makes them yet.
export type MarkKind = 'pin' | 'note' | 'footnote' | 'reaction' | 'placeholder' | 'setup' | 'payoff'
export interface DraftMark {
  id: string
  kind: MarkKind
  chapterId: string
  momentId: string
  start: number
  end: number
  snippet: string
  stale: boolean
  text: string
  // A reaction: 1 to 3 liked, -1 to -3 disliked.
  value: number
  plotpointId: string | null
  pairId?: string | null
  published: boolean
  createdAt: string
  resolvedAt: string | null
}
export type NewMark = Pick<DraftMark, 'kind' | 'chapterId' | 'momentId' | 'start' | 'end'> & Partial<Pick<DraftMark, 'text' | 'value' | 'plotpointId'>>

const base = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/marks`
export const getMarks = (projectId: string) => api.get<DraftMark[]>(base(projectId))
export const postMark = (projectId: string, mark: NewMark) => api.post<DraftMark>(base(projectId), mark)
// (`pairId`: a set-up's payoff or a payoff's set-up; empty takes the pair apart. The other mark is changed with it.)
export const patchMark = (projectId: string, id: string, patch: { text?: string; value?: number; published?: boolean; resolved?: boolean; pairId?: string }) =>
  api.patch<DraftMark>(`${base(projectId)}/${encodeURIComponent(id)}`, patch)
export const deleteMark = (projectId: string, id: string) => api.delete<void>(`${base(projectId)}/${encodeURIComponent(id)}`)
