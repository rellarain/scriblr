import { useCallback, useEffect, useRef, useState } from 'react'
import { deleteMark, getMarks, patchMark, postMark, type DraftMark, type NewMark } from '../../../../../api/marksApi'

// The marks on the project's draft (pins, notes, footnotes, reactions). They follow their words on the server as the text is saved, so they are read again after
// each save (`after`: when the last was).
export interface Marks {
  list: DraftMark[]
  error: string | undefined
  reload: () => Promise<DraftMark[]>
  add: (mark: NewMark) => Promise<DraftMark | null>
  patch: (id: string, patch: Parameters<typeof patchMark>[2]) => Promise<void>
  // A set-up and a payoff made a pair (`otherId` empty: taken apart). Both marks change, so the list is read again.
  pair: (id: string, otherId: string) => Promise<void>
  remove: (id: string) => Promise<void>
}

export function useMarks(projectId: string | null, after: unknown): Marks {
  const [list, setList] = useState<DraftMark[]>([])
  const [error, setError] = useState<string | undefined>(undefined)
  const now = useRef(projectId)
  now.current = projectId
  const run = useCallback(async <T,>(work: (id: string) => Promise<T>, fail: string): Promise<T | null> => {
    const id = now.current
    if (!id) return null
    try {
      const out = await work(id)
      if (now.current !== id) return null
      setError(undefined)
      return out
    } catch (err) {
      if (now.current === id) setError(err instanceof Error && err.message ? err.message : fail)
      return null
    }
  }, [])
  const reload = useCallback(async () => {
    const found = await run(getMarks, 'The marks could not be read.')
    const next = Array.isArray(found) ? found : []
    if (found) setList(next)
    return next
  }, [run])
  useEffect(() => { setList([]) }, [projectId])
  useEffect(() => { void reload() }, [reload, projectId, after])
  return {
    list, error, reload,
    add: async mark => {
      const made = await run(id => postMark(id, mark), 'The mark could not be kept.')
      if (made) setList(prev => [...prev.filter(m => m.id !== made.id), made])
      return made
    },
    pair: async (id, otherId) => { const next = await run(pid => patchMark(pid, id, { pairId: otherId }), 'The pair could not be made.'); if (next) await reload() },
    patch: async (id, patch) => { const next = await run(pid => patchMark(pid, id, patch), 'The mark could not be changed.'); if (next) setList(prev => prev.map(m => (m.id === id ? next : m))) },
    remove: async id => { if (await run(async pid => { await deleteMark(pid, id); return true }, 'The mark could not be taken away.')) setList(prev => prev.filter(m => m.id !== id)) },
  }
}
