import { api } from './client'
import type { RevisionPass } from '../lib/revisionPasses'
import type { DeskState } from './types'

// The desk's memory of a project (backend api/desk.py; the Writer as a desk, D2): where the writing stopped, and the line left for next time.
// A change names only what it changes; `stoppedAt: null` forgets the place.
export interface DeskChange {
  stoppedAt?: { nodeId: string | null; offset: number } | null
  next?: string
}

const base = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/desk`
export const getDesk = (projectId: string) => api.get<DeskState>(base(projectId))
export const patchDesk = (projectId: string, change: DeskChange) => api.patchQuiet<DeskState>(base(projectId), change)

// The desk's passes (D8): each a named filter over the project's notes with a done mark for each scene. They are the project's revision passes,
// read and replaced as one list.
export const getPasses = (projectId: string) => api.get<RevisionPass[]>(`${base(projectId)}/passes`)
export const putPasses = (projectId: string, passes: RevisionPass[]) => api.put<RevisionPass[]>(`${base(projectId)}/passes`, { passes })
