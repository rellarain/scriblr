import { useSyncExternalStore } from 'react'
import {
  deleteRevisionFlag, restoreRevisionFlag, updateRevisionFlag, type FlagPatch, type RevisionFlag,
} from '../schedule/scheduleApi'

// Review's Undo and Redo (the four consoles): the changes made to the revision flags in Review (the formatted copy's flag pane and the notes tabs),
// one project at a time, undone and done again on the backend. Each step is a way back and a way forward: the flag's fields as they were (an
// edit), its deletion, or putting it back as it was (restore: its id, dates and outcome kept, so the steps after it still find it).
// Every list of the project's flags hears each change (useRevisionFlags), so what Undo does shows wherever the flag is.

export type FlagMove = { kind: 'patch'; id: string; body: FlagPatch } | { kind: 'delete'; id: string } | { kind: 'restore'; flag: RevisionFlag }
export interface FlagStep { undo: FlagMove; redo: FlagMove }

// A change to a project's flags: a flag as it is now, one gone, or what went wrong.
export type FlagChange =
  | { projectId: string; flag: RevisionFlag }
  | { projectId: string; gone: string }
  | { projectId: string; error: string }

const MAX_STEPS = 100

interface History { undo: FlagStep[]; redo: FlagStep[]; busy: boolean }
const EMPTY: History = { undo: [], redo: [], busy: false }

let histories: Record<string, History> = {}
const historyListeners = new Set<() => void>()
const changeListeners = new Set<(change: FlagChange) => void>()

const historyOf = (projectId: string | null) => (projectId ? histories[projectId] ?? EMPTY : EMPTY)
function setHistory(projectId: string, next: History) {
  histories = { ...histories, [projectId]: next }
  historyListeners.forEach(l => l())
}

export function subscribeFlagChanges(listener: (change: FlagChange) => void): () => void {
  changeListeners.add(listener)
  return () => { changeListeners.delete(listener) }
}
export function publishFlagChange(change: FlagChange) {
  changeListeners.forEach(l => l(change))
}

// A change made in Review, to undo: it takes away what was undone (Redo).
export function recordFlagStep(projectId: string, step: FlagStep) {
  const h = historyOf(projectId)
  setHistory(projectId, { ...h, undo: [...h.undo, step].slice(-MAX_STEPS), redo: [] })
}

// A move made on the backend, told to every list; a deletion answers with the flag as it was, for the move that puts it back.
async function run(projectId: string, move: FlagMove): Promise<RevisionFlag | null> {
  if (move.kind === 'patch') {
    const flag = await updateRevisionFlag(projectId, move.id, move.body)
    publishFlagChange({ projectId, flag })
    return flag
  }
  if (move.kind === 'restore') {
    const flag = await restoreRevisionFlag(projectId, move.flag)
    publishFlagChange({ projectId, flag })
    return flag
  }
  const was = await deleteRevisionFlag(projectId, move.id)
  publishFlagChange({ projectId, gone: move.id })
  return was ?? null
}

// Undo (back) or Redo (forward) the last step: on success it goes to the other list; a step that can no longer be made (the flag changed or
// deleted outside Review) is dropped, with what went wrong.
async function step(projectId: string | null, back: boolean) {
  if (!projectId) return
  const h = historyOf(projectId)
  const from = back ? h.undo : h.redo
  const last = from[from.length - 1]
  if (!last || h.busy) return
  setHistory(projectId, { ...h, busy: true, ...(back ? { undo: from.slice(0, -1) } : { redo: from.slice(0, -1) }) })
  try {
    const move = back ? last.undo : last.redo
    const was = await run(projectId, move)
    // A deletion's flag, as it was then, is what the other way puts back.
    let done = last
    if (move.kind === 'delete' && was) done = back ? { ...last, redo: { kind: 'restore', flag: was } } : { ...last, undo: { kind: 'restore', flag: was } }
    const now = historyOf(projectId)
    setHistory(projectId, back ? { ...now, busy: false, redo: [...now.redo, done] } : { ...now, busy: false, undo: [...now.undo, done] })
  } catch (e) {
    setHistory(projectId, { ...historyOf(projectId), busy: false })
    publishFlagChange({ projectId, error: `Could not ${back ? 'undo' : 'redo'} that: ${e instanceof Error ? e.message : 'the flag has changed.'}` })
  }
}

export const undoFlags = (projectId: string | null) => step(projectId, true)
export const redoFlags = (projectId: string | null) => step(projectId, false)

// Review's Undo and Redo for the header (levels/WorkspaceSaveCluster.tsx).
export function useFlagHistory(projectId: string | null) {
  const h = useSyncExternalStore(
    listener => { historyListeners.add(listener); return () => { historyListeners.delete(listener) } },
    () => historyOf(projectId),
  )
  return {
    canUndo: !h.busy && h.undo.length > 0,
    canRedo: !h.busy && h.redo.length > 0,
    undo: () => { void undoFlags(projectId) },
    redo: () => { void redoFlags(projectId) },
  }
}

// For tests: no history.
export function __resetFlagHistoryForTests() {
  histories = {}
  historyListeners.forEach(l => l())
}
