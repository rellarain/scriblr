import { useCallback, useEffect, useState } from 'react'
import {
  createRevisionFlag, deleteRevisionFlag, getRevisionFlags, reopenRevisionFlag, resolveRevisionFlag, updateRevisionFlag,
  type NewRevisionFlag, type RevisionFlag, type RevisionFlagType,
} from './schedule/scheduleApi'
import { publishFlagChange, subscribeFlagChanges } from './review/flagChanges'

// A project's revision flags (the open ones and the resolved), read while `active`; the flags follow the text as it is edited, so they are read again when it
// is saved (`reload`). A change is made on the backend and then shown in every list of the project's flags (review/flagChanges.ts).
export function useRevisionFlags(projectId: string | null, active: boolean) {
  const [flags, setFlags] = useState<RevisionFlag[]>([])
  const [error, setError] = useState<string | undefined>(undefined)

  const reload = useCallback(async () => {
    if (!projectId) { setFlags([]); return }
    try { const found = await getRevisionFlags(projectId, true); setFlags(Array.isArray(found) ? found : []); setError(undefined) } catch (e) { setError(e instanceof Error ? e.message : 'Could not load the flags.') }
  }, [projectId])
  useEffect(() => { if (active) void reload() }, [active, reload])

  // Each change to the project's flags, made here or in another list.
  useEffect(() => subscribeFlagChanges(change => {
    if (change.projectId !== projectId) return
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
  // A change that answers with the flag as it is now.
  const saved = (save: (id: string) => Promise<RevisionFlag>) => change(async id => { publishFlagChange({ projectId: id, flag: await save(id) }) })

  return {
    flags, error, reload,
    add: (body: NewRevisionFlag) => saved(id => createRevisionFlag(id, body)),
    update: (flagId: string, body: { type?: RevisionFlagType; note?: string; title?: string; became?: string }) => saved(id => updateRevisionFlag(id, flagId, body)),
    resolve: (flagId: string, outcome: string) => saved(id => resolveRevisionFlag(id, flagId, outcome)),
    reopen: (flagId: string) => saved(id => reopenRevisionFlag(id, flagId)),
    remove: (flagId: string) => change(async id => {
      await deleteRevisionFlag(id, flagId)
      publishFlagChange({ projectId: id, gone: flagId })
    }),
  }
}
