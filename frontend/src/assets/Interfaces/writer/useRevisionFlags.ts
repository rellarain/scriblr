import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createRevisionFlag, deleteRevisionFlag, getRevisionFlags, reopenRevisionFlag, resolveRevisionFlag, updateRevisionFlag,
  type FlagPatch, type NewRevisionFlag, type RevisionFlag, type RevisionFlagType,
} from './schedule/scheduleApi'
import { publishFlagChange, recordFlagStep, subscribeFlagChanges, type FlagStep } from './review/flagHistory'

// A project's revision flags (the open ones and the resolved), looked at while `active` (the formatted copy's Flag tool, a Review notes tab; the flags
// follow the text as it is edited, so they are read again each time one opens). A change is made on the backend and then shown in every list of
// the project's flags (review/flagHistory.ts). With `undoable` (Review's own lists) each change is a step for Review's Undo and Redo.
export function useRevisionFlags(projectId: string | null, active: boolean, { undoable = false }: { undoable?: boolean } = {}) {
  const [flags, setFlags] = useState<RevisionFlag[]>([])
  const [error, setError] = useState<string | undefined>(undefined)
  const latest = useRef(flags)
  latest.current = flags

  const reload = useCallback(async () => {
    if (!projectId) { setFlags([]); return }
    try { const found = await getRevisionFlags(projectId, true); setFlags(Array.isArray(found) ? found : []); setError(undefined) } catch (e) { setError(e instanceof Error ? e.message : 'Could not load the flags.') }
  }, [projectId])
  useEffect(() => { if (active) void reload() }, [active, reload])

  // Each change to the project's flags, made here or anywhere else (another list, Review's Undo).
  useEffect(() => subscribeFlagChanges(change => {
    if (change.projectId !== projectId) return
    if ('error' in change) { setError(change.error); return }
    setError(undefined)
    if ('gone' in change) { setFlags(prev => prev.filter(f => f.id !== change.gone)); return }
    const next = change.flag
    setFlags(prev => (prev.some(f => f.id === next.id) ? prev.map(f => (f.id === next.id ? next : f)) : [...prev, next]))
  }), [projectId])

  const change = useCallback(async (run: (id: string) => Promise<void>) => {
    if (!projectId) return
    setError(undefined)
    try { await run(projectId) } catch (e) { setError(e instanceof Error ? e.message : 'Could not save the flag.') }
  }, [projectId])
  const record = (id: string, step: FlagStep) => { if (undoable) recordFlagStep(id, step) }
  const before = (flagId: string) => latest.current.find(f => f.id === flagId)
  // An edit made: shown everywhere, and (in Review) undone by putting back what it changed.
  const edited = (id: string, flag: RevisionFlag, back: FlagPatch | null, forward: FlagPatch) => {
    publishFlagChange({ projectId: id, flag })
    if (back) record(id, { undo: { kind: 'patch', id: flag.id, body: back }, redo: { kind: 'patch', id: flag.id, body: forward } })
  }

  return {
    flags, error, reload,
    add: (body: NewRevisionFlag) => change(async id => {
      const made = await createRevisionFlag(id, body)
      publishFlagChange({ projectId: id, flag: made })
      record(id, { undo: { kind: 'delete', id: made.id }, redo: { kind: 'restore', flag: made } })
    }),
    update: (flagId: string, body: { type?: RevisionFlagType; note?: string }) => change(async id => {
      const was = before(flagId)
      const back: FlagPatch | null = was ? {} : null
      if (was && back) {
        if (body.type !== undefined) {
          back.type = was.type
          // Another kind drops a merge's second passage: the way back brings it again.
          if (was.mergeWith && body.type !== 'merge') back.mergeWith = was.mergeWith
        }
        if (body.note !== undefined) back.note = was.note
      }
      edited(id, await updateRevisionFlag(id, flagId, body), back, body)
    }),
    resolve: (flagId: string, outcome: string) => change(async id => {
      const done = await resolveRevisionFlag(id, flagId, outcome)
      edited(id, done, { resolvedAt: null }, { resolvedAt: done.resolvedAt, outcome: done.outcome })
    }),
    reopen: (flagId: string) => change(async id => {
      const was = before(flagId)
      edited(id, await reopenRevisionFlag(id, flagId), was ? { resolvedAt: was.resolvedAt, outcome: was.outcome } : null, { resolvedAt: null })
    }),
    remove: (flagId: string) => change(async id => {
      const was = (await deleteRevisionFlag(id, flagId)) ?? before(flagId)
      publishFlagChange({ projectId: id, gone: flagId })
      if (was) record(id, { undo: { kind: 'restore', flag: was }, redo: { kind: 'delete', id: flagId } })
    }),
  }
}
