import { api } from './client'
import type { ProjectNote } from './notesApi'
import type { Planner } from '../lib/facets'

// The writer's project templates and the timed writing exercises (backend/app/api/templates.py, exercises.py).

export type TemplatePart = 'plan' | 'plot' | 'outline' | 'format' | 'settings'
export const TEMPLATE_PARTS: Array<{ id: TemplatePart; label: string; says: string }> = [
  { id: 'plan', label: 'Plan', says: 'Phases, checklists, routines, sessions and goals, with nothing done yet' },
  { id: 'plot', label: 'Plot tree', says: 'Your categories with their fields, and your own plotlines, without plotpoints' },
  { id: 'outline', label: 'Outline shape', says: 'Books down to moments, with their titles and goals, without descriptions or text' },
  { id: 'format', label: 'Formatting', says: 'How the draft looks and behaves as you write' },
  { id: 'settings', label: 'Settings', says: 'The levels used, time systems and goals' },
]
export interface TemplateSummary { id: string; name: string; source: string; createdAt: string; parts: TemplatePart[] }

const url = (id: string) => `/project-templates/${encodeURIComponent(id)}`
export const getTemplates = () => api.get<TemplateSummary[]>('/project-templates')
export const saveTemplate = (projectId: string, name: string, parts: TemplatePart[]) => api.post<TemplateSummary>('/project-templates', { projectId, name, parts })
export const updateTemplate = (id: string, patch: { name?: string; parts?: TemplatePart[]; projectId?: string }) => api.patch<TemplateSummary>(url(id), patch)
export const deleteTemplate = (id: string) => api.delete<void>(url(id))

// An exercise that was written: it comes back as a note, with the plan it was counted in.
export const exerciseDone = (projectId: string, body: { prompt: string; body: string; itemId: string | null }) =>
  api.post<{ note: ProjectNote; planner: Planner }>(`/projects/${encodeURIComponent(projectId)}/exercises`, body)
