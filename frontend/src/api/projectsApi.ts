import { api } from './client'
import type { CreateProjectRequest, MapLevel, OutlineNodeKind, PreviewFormat, ProjectIndex, ProjectOverview, ProjectSummaryResponse, TimeSystem } from './types'

// Every project with its outline and book progress, in one request.
export function getProjectsOverview(): Promise<ProjectOverview[]> {
  return api.get<ProjectOverview[]>('/projects/overview')
}

export function createProject(title: string, templateId?: string): Promise<ProjectIndex> {
  const body: CreateProjectRequest = templateId ? { title, templateId } : { title }
  return api.post<ProjectIndex>('/projects', body)
}

export function getProject(projectId: string): Promise<ProjectSummaryResponse> {
  return api.get<ProjectSummaryResponse>(`/projects/${encodeURIComponent(projectId)}`)
}

// Changes project settings (only the fields given are changed).
export interface ProjectPatch {
  title?: string; description?: string; timeSystems?: TimeSystem[]; themeHue?: number; hueInherit?: boolean; hueRange?: number
  outlineLevels?: OutlineNodeKind[]; draftFormat?: PreviewFormat; smartTyping?: boolean; spelling?: boolean
  // The Setting element's levels in use and the hue each starts a new place with (ST3).
  settingLevels?: MapLevel[]; settingLevelHues?: Partial<Record<MapLevel, number>>
  // The desk's structure guide (empty: none).
  guideId?: string
  // (R3) The areas of a character this project does not use (the whole list).
  characterAreasOff?: string[]
}
export function updateProject(projectId: string, patch: ProjectPatch): Promise<ProjectIndex> {
  return api.patch<ProjectIndex>(`/projects/${encodeURIComponent(projectId)}`, patch)
}

// A project made or deleted outside the Writer (UUI Portfolio's course shelf): the Writer reads its shelves again.
export const PROJECTS_CHANGED = 'scriblr:projects-changed'
export const announceProjectsChanged = (): void => { window.dispatchEvent(new Event(PROJECTS_CHANGED)) }

// Puts a Learning course's project on a shelf (it needs a free one).
export function shelveProject(projectId: string): Promise<ProjectIndex> {
  return api.post<ProjectIndex>(`/projects/${encodeURIComponent(projectId)}/shelve`, {})
}

export function deleteProject(projectId: string): Promise<void> {
  return api.delete<void>(`/projects/${encodeURIComponent(projectId)}`)
}
