import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../../../../../api/client'
import { arrangeDrafts, getDrafts } from '../../../../../api/draftFetch'
import type { DraftChapter } from '../../../../../types'

// The texts whose row was taken out of the outline (backend storage/scrap.py): kept, with where they were, until they are put at the end of another text or deleted.
export interface RemovedText { momentId: string; chapterId: string; title: string; where: string; body: string; at: string }
interface Entry { momentId: string; title: string; orphanedAt: string; lastChapterId: string | null; lastChapterTitle: string | null; lastBookTitle: string | null }

export interface Removed {
  list: RemovedText[]
  error: string | undefined
  reload: () => void
  // Put at the end of a text; gives back the chapters that changed.
  putIn: (text: RemovedText, to: { chapterId: string; momentId: string; length: number }) => Promise<DraftChapter[]>
  drop: (text: RemovedText) => Promise<void>
}

const base = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/scrap`
// `after`: changes when something of the project was saved.
export function useRemoved(projectId: string | null, after: unknown): Removed {
  const [list, setList] = useState<RemovedText[]>([])
  const [error, setError] = useState<string | undefined>(undefined)
  const now = useRef(projectId)
  now.current = projectId
  const reload = useCallback(() => {
    const id = now.current
    if (!id) return
    void (async () => {
      const entries = (await api.get<{ entries?: Entry[] }>(base(id)))?.entries ?? []
      const from = [...new Set(entries.flatMap(e => e.lastChapterId ?? []))]
      const chapters = from.length ? await getDrafts(id, from) : []
      if (now.current !== id) return
      setList(entries.flatMap(e => {
        const body = chapters.find(c => c.chapterId === e.lastChapterId)?.moments[e.momentId]?.body ?? ''
        return body.trim() && e.lastChapterId ? [{ momentId: e.momentId, chapterId: e.lastChapterId, title: e.title, where: [e.lastChapterTitle, e.lastBookTitle].filter(Boolean).join(', '), body, at: e.orphanedAt }] : []
      }).sort((a, b) => b.at.localeCompare(a.at)))
      setError(undefined)
    })().catch(err => { if (now.current === id) setError(err instanceof Error && err.message ? err.message : 'What was removed could not be read.') })
  }, [])
  useEffect(() => { setList([]) }, [projectId])
  useEffect(reload, [reload, projectId, after])
  const forget = async (text: RemovedText) => { await api.delete<void>(`${base(projectId!)}/${encodeURIComponent(text.momentId)}`); setList(prev => prev.filter(t => t.momentId !== text.momentId)) }
  return {
    list, error, reload, drop: forget,
    putIn: async (text, to) => {
      const changed = await arrangeDrafts(projectId!, [{
        chapterId: to.chapterId, momentId: to.momentId,
        pieces: [...(to.length ? [{ chapterId: to.chapterId, momentId: to.momentId, start: 0, end: to.length }] : []), { chapterId: text.chapterId, momentId: text.momentId, start: 0, end: text.body.length }],
      }])
      await forget(text)
      return changed
    },
  }
}
