import { useCallback, useMemo } from 'react'
import { useStoredState } from '../../storage'

// What the Draft's View menu has chosen (the Writer as a desk, D4 and D5): which parts of a container's head show, whether the text does (without it the page is
// the chapter's outline: its cards), and for writing: draft only (`plain`: nothing drawn on the words) and whether the counts show. Kept for the writer, not for a project. Which containers are folded is kept for each project.

export interface DraftView { summary: boolean; points: boolean; where: boolean; named: boolean; text: boolean; plain: boolean; counts: boolean }
export const FIRST_VIEW: DraftView = { summary: true, points: true, where: false, named: true, text: true, plain: false, counts: true }
export const VIEW_PARTS: Array<['summary' | 'points' | 'where' | 'named', string]> = [['summary', 'Summary'], ['points', 'Plotpoints'], ['where', 'Place and time'], ['named', 'Who is named']]

export function useDraftView(): [DraftView, (patch: Partial<DraftView>) => void] {
  const [kept, setKept] = useStoredState<Partial<DraftView>>('scriblr.writer.desk.draft.view', FIRST_VIEW)
  const view = useMemo(() => ({ ...FIRST_VIEW, ...kept }), [kept])
  const set = useCallback((patch: Partial<DraftView>) => setKept(prev => ({ ...FIRST_VIEW, ...prev, ...patch })), [setKept])
  return [view, set]
}

export interface Folds { has: (id: string) => boolean; toggle: (id: string) => void; open: (ids: string[]) => void; all: (ids: string[], shut: boolean) => void }
export function useFolds(projectId: string): Folds {
  const [list, setList] = useStoredState<string[]>(`scriblr.writer.desk.draft.folded.${projectId}`, [])
  const set = useMemo(() => new Set(list), [list])
  return useMemo<Folds>(() => ({
    has: id => set.has(id),
    toggle: id => setList(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])),
    // (Shown again: what words are asked for in, or the caret goes to.)
    open: ids => setList(prev => (prev.some(x => ids.includes(x)) ? prev.filter(x => !ids.includes(x)) : prev)),
    all: (ids, shut) => setList(prev => (shut ? [...new Set([...prev, ...ids])] : prev.filter(x => !ids.includes(x)))),
  }), [set, setList])
}
