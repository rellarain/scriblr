import { useCallback, useEffect, useRef, useState } from 'react'
import { getPasses, putPasses } from '../../../../../api/deskApi'
import type { RevisionPass } from '../../../../../lib/revisionPasses'

// The open project's passes (the desk, D8): read once, and replaced as one list at each change, one save after the other.
export interface Passes {
  list: RevisionPass[]
  status: 'loading' | 'ready' | 'error'
  error: string | undefined
  set: (next: RevisionPass[]) => void
  change: (id: string, patch: Partial<RevisionPass>) => void
}

export function usePasses(projectId: string | null): Passes {
  const [list, setList] = useState<RevisionPass[]>([])
  const [status, setStatus] = useState<Passes['status']>('loading')
  const [error, setError] = useState<string | undefined>(undefined)
  const now = useRef({ projectId, list, queue: Promise.resolve() })
  now.current.projectId = projectId
  useEffect(() => {
    now.current.list = []
    setList([])
    setStatus('loading')
    if (!projectId) return
    getPasses(projectId).then(
      found => { if (now.current.projectId !== projectId) return; now.current.list = Array.isArray(found) ? found : []; setList(now.current.list); setStatus('ready'); setError(undefined) },
      err => { if (now.current.projectId !== projectId) return; setStatus('error'); setError(err instanceof Error && err.message ? err.message : 'The passes could not be read.') },
    )
  }, [projectId])
  const set = useCallback((next: RevisionPass[]) => {
    const id = now.current.projectId
    if (!id) return
    now.current.list = next
    setList(next)
    // (Each save sends the list as it is by then, so a quick run of ticks ends with the last.)
    now.current.queue = now.current.queue.then(() => putPasses(id, now.current.list)).then(
      () => { if (now.current.projectId === id) setError(undefined) },
      err => { if (now.current.projectId === id) setError(err instanceof Error && err.message ? err.message : 'The passes could not be saved.') },
    )
  }, [])
  const change = useCallback((id: string, patch: Partial<RevisionPass>) => set(now.current.list.map(p => (p.id === id ? { ...p, ...patch } : p))), [set])
  return { list, status, error, set, change }
}
