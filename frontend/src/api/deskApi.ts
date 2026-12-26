import { api } from './client'
import type { RevisionPass } from '../lib/revisionPasses'
import type { DeskState, StoppedAt } from './types'

// The desk's memory of a project (backend api/desk.py; the Writer as a desk, D2): where the writing stopped, and the line left for next time.
// A change names only what it changes; `stoppedAt: null` forgets the place.
export interface DeskChange {
  stoppedAt?: { nodeId: string | null; offset: number } | null
  next?: string
}

const base = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/desk`
export const getDesk = (projectId: string) => api.get<DeskState>(base(projectId))
export const patchDesk = (projectId: string, change: DeskChange) => api.patchQuiet<DeskState>(base(projectId), change)

// A closed project at a glance (D10: the bookcase's look inside and a shelf's Continue line): where the writing stopped, the line left, and how
// much is left that the outline does not say.
export interface DeskGlance { stoppedAt: StoppedAt | null; next: string; placeholders: number; openNotes: number; unpaidSetups: number; looseScenes: number }
export const getGlance = (projectId: string) => api.get<DeskGlance>(`${base(projectId)}/glance`)

// The desk's passes (D8): each a named filter over the project's notes with a done mark for each scene. They are the project's revision passes,
// read and replaced as one list.
export const getPasses = (projectId: string) => api.get<RevisionPass[]>(`${base(projectId)}/passes`)
export const putPasses = (projectId: string, passes: RevisionPass[]) => api.put<RevisionPass[]>(`${base(projectId)}/passes`, { passes })
