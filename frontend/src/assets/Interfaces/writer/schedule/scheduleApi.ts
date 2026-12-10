import { api } from '../../../../api/client'
import type { FacetActivityData, Planner, RibbonData } from '../../../../lib/facets'
import type { FlagType } from '../../../../api/types'

// The Schedule console's endpoints (backend/app/api/facets.py, revision_flags.py, schedule.py).

const p = (id: string) => encodeURIComponent(id)

export const getFacetActivity = (projectId: string) => api.get<FacetActivityData>(`/projects/${p(projectId)}/activity/facets`)
export const getPlanner = (projectId: string) => api.get<Planner>(`/projects/${p(projectId)}/planner`)
export const putPlanner = (projectId: string, planner: Planner) => api.put<Planner>(`/projects/${p(projectId)}/planner`, planner)
export const getRibbon = () => api.get<RibbonData>('/activity/ribbon')
// A chapter read in the Preview, for a revision pass's reading goal.
export const recordRead = (projectId: string, chapterId: string) => api.post<void>(`/projects/${p(projectId)}/activity/read`, { chapterId })
export const getTicks = (projectId: string, date: string) => api.get<string[]>(`/projects/${p(projectId)}/schedule/${date}`)
export const putTicks = (projectId: string, date: string, ids: string[]) => api.put<string[]>(`/projects/${p(projectId)}/schedule/${date}`, { completedItemIds: ids })

export interface FlagPassage { momentId: string; start: number; end: number; snippet: string; stale: boolean }
// A flag is on a passage of a moment's draft, on the whole project, or on a plot or outline node (`tree` and `nodeId`; the four consoles' Review).
export type RevisionFlagScope = 'passage' | 'project' | 'node'
export interface RevisionFlag {
  id: string
  scope: RevisionFlagScope
  type: FlagType
  note: string
  chapterId: string | null
  momentId: string | null
  start: number
  end: number
  snippet: string
  stale: boolean
  // A merge flag's passage to merge it with, in the same chapter (null for any other flag, or a merge with none named).
  mergeWith: FlagPassage | null
  createdAt: string
  resolvedAt: string | null
  outcome: string
  tree?: 'plot' | 'outline' | null
  nodeId?: string | null
}
export const getRevisionFlags = (projectId: string, includeResolved = false) =>
  api.get<RevisionFlag[]>(`/projects/${p(projectId)}/revision-flags${includeResolved ? '?includeResolved=true' : ''}`)

export type RevisionFlagType = RevisionFlag['type']
export interface NewRevisionFlag {
  scope: RevisionFlagScope; type: RevisionFlagType; note?: string; chapterId?: string; momentId?: string; start?: number; end?: number
  tree?: 'plot' | 'outline'; nodeId?: string
  mergeWith?: { momentId: string; start: number; end: number }
}
export const createRevisionFlag = (projectId: string, body: NewRevisionFlag) => api.post<RevisionFlag>(`/projects/${p(projectId)}/revision-flags`, body)
// An edit of a flag: its kind and note; for Review's Undo and Redo also a merge's second passage and the resolution as they were (resolvedAt null
// opens it again).
export interface FlagPatch { type?: RevisionFlagType; note?: string; mergeWith?: FlagPassage | null; resolvedAt?: string | null; outcome?: string }
export const updateRevisionFlag = (projectId: string, id: string, body: FlagPatch) => api.patch<RevisionFlag>(`/projects/${p(projectId)}/revision-flags/${p(id)}`, body)
export const resolveRevisionFlag = (projectId: string, id: string, outcome: string) => api.post<RevisionFlag>(`/projects/${p(projectId)}/revision-flags/${p(id)}/resolve`, { outcome })
export const reopenRevisionFlag = (projectId: string, id: string) => api.post<RevisionFlag>(`/projects/${p(projectId)}/revision-flags/${p(id)}/reopen`)
// Deleted, the flag as it was (to put back with restoreRevisionFlag: its id, dates and outcome kept).
export const deleteRevisionFlag = (projectId: string, id: string) => api.delete<RevisionFlag | undefined>(`/projects/${p(projectId)}/revision-flags/${p(id)}`)
export const restoreRevisionFlag = (projectId: string, flag: RevisionFlag) => api.post<RevisionFlag>(`/projects/${p(projectId)}/revision-flags/restore`, flag)
