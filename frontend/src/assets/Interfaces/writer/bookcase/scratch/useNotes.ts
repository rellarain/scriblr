import { useCallback, useEffect, useRef, useState } from 'react'
import { getNotes, putNotes, type ProjectNote } from '../../../../../api/notesApi'
import { useAutosave } from '../../../../../lib/useAutosave'
import { newId } from '../../useWriterWorkspace'

// The open project's Scratchpad notes: one list, in its order, saved as the project's other work is.
export interface Notes {
  list: ProjectNote[]
  status: 'loading' | 'ready' | 'error'
  error: string | undefined
  add: (title: string, body?: string) => ProjectNote
  edit: (id: string, patch: Partial<Pick<ProjectNote, 'title' | 'body' | 'became'>>) => void
  remove: (id: string) => void
  // Puts back one that was deleted, where it was.
  restore: (note: ProjectNote, at: number) => void
  reload: () => void
  flush: () => Promise<void>
  dirty: boolean
  saving: boolean
  saveError: string | undefined
  lastSavedAt: number | null
  nextSaveAt: number | null
  wait: number | null
}

export function useNotes(projectId: string | null): Notes {
  const [list, setList] = useState<ProjectNote[]>([])
  const [status, setStatus] = useState<Notes['status']>('loading')
  const [error, setError] = useState<string | undefined>(undefined)
  const now = useRef({ projectId, list })
  now.current.projectId = projectId
  const autosave = useAutosave<{ projectId: string; notes: ProjectNote[] }>({ save: async ({ projectId: id, notes }) => { await putNotes(id, notes) } })
  const { flush, isPending } = autosave

  const read = useCallback(() => {
    const id = now.current.projectId
    if (!id) return
    getNotes(id).then(
      found => { if (now.current.projectId !== id || isPending()) return; now.current.list = Array.isArray(found) ? found : []; setList(now.current.list); setStatus('ready'); setError(undefined) },
      err => { if (now.current.projectId !== id) return; setStatus('error'); setError(err instanceof Error && err.message ? err.message : 'The notes could not be read.') },
    )
  }, [isPending])
  useEffect(() => {
    now.current.list = []
    setList([])
    setStatus('loading')
    read()
    return () => { void flush() }
  }, [projectId, read, flush])

  const change = (next: ProjectNote[]) => {
    now.current.list = next
    setList(next)
    if (projectId) autosave.schedule({ projectId, notes: next })
  }
  return {
    list, status, error, reload: read,
    add: (title, body = '') => {
      const at = new Date().toISOString(), note: ProjectNote = { id: newId('note'), title, body, order: 0, createdAt: at, updatedAt: at, became: '' }
      change([note, ...now.current.list])
      return note
    },
    edit: (id, patch) => change(now.current.list.map(n => (n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n))),
    remove: id => change(now.current.list.filter(n => n.id !== id)),
    restore: (note, at) => change([...now.current.list.slice(0, at), note, ...now.current.list.slice(at)]),
    flush, dirty: autosave.dirty, saving: autosave.saving, saveError: autosave.error, lastSavedAt: autosave.lastSavedAt, nextSaveAt: autosave.nextSaveAt, wait: autosave.wait,
  }
}
