import { api } from './client'
import type { BookProgress, Measure } from './types'
import type { PlotlineBar } from '../assets/Interfaces/writer/bookcase/shelfBars'

// Per book id: the progress bars of its spine on the shelf.
export function getBookProgress(projectId: string): Promise<Record<string, BookProgress>> {
  return api.get<Record<string, BookProgress>>(`/projects/${encodeURIComponent(projectId)}/book-progress`)
}

// What a project's shelf shows (the Writer as a bookcase): its books' bars, the words of the whole project, and its plotlines.
export interface ProjectShelf { progress: Record<string, BookProgress>; words: Measure; plotlines: PlotlineBar[] }
export function getProjectShelf(projectId: string): Promise<ProjectShelf> {
  return api.get<ProjectShelf>(`/projects/${encodeURIComponent(projectId)}/shelf`)
}
