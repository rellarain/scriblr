import { api } from './client'

// The notes of a project's Scratchpad (backend api/notes.py), kept and sent as one list, in their order.
export interface ProjectNote { id: string; title: string; body: string; order: number; createdAt: string; updatedAt: string; became: string }

const url = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/notes`
export const getNotes = async (projectId: string) => (await api.get<{ notes: ProjectNote[] }>(url(projectId))).notes
export const putNotes = async (projectId: string, notes: ProjectNote[]) => (await api.put<{ notes: ProjectNote[] }>(url(projectId), { notes })).notes
