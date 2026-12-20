import { api } from './client'
import type { DraftChapter } from '../types'
import type { OutlineNodeKind, OutlineTree, PlotTree, ProjectIndex } from './types'

export function getOutline(projectId: string): Promise<OutlineTree> {
  return api.get<OutlineTree>(`/projects/${encodeURIComponent(projectId)}/outline`)
}

export function putOutline(projectId: string, tree: OutlineTree): Promise<OutlineTree> {
  return api.put<OutlineTree>(`/projects/${encodeURIComponent(projectId)}/outline`, tree)
}

// A level of the outline switched off (Project settings): the server moves what is in it up into what it was in, in one change (backend
// storage/outline_levels.py). Answers with the project as it is then, and the chapters whose texts were joined or moved.
export interface LevelOff { outline: OutlineTree; plot: PlotTree; project: ProjectIndex; drafts: DraftChapter[] }
export const switchLevelOff = (projectId: string, kind: OutlineNodeKind): Promise<LevelOff> =>
  api.post<LevelOff>(`/projects/${encodeURIComponent(projectId)}/outline/levels/${kind}/off`, {})
