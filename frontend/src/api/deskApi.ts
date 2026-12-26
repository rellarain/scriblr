import { api } from './client'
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
