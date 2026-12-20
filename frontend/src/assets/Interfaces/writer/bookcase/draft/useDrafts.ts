import { useCallback, useEffect, useReducer, useRef } from 'react'
import { getDrafts, putMomentDraft } from '../../../../../api/draftFetch'
import type { DraftChapter } from '../../../../../types'
import { useAutosave } from '../../../../../lib/useAutosave'
import { countWords } from '../../wordCount'
import { registerOpenDraft } from '../../draftInserts'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import type { EditorHandle } from './editor/createEditor'
import type { TextAt } from './pages'

// The texts the Draft's page shows, of one chapter or of all of a book's: read when they are first needed, kept while the project is open, and saved as the
// Writer's other work is (by Save, by autosave when it is on, and on leaving). A text is known by its moment.

interface Change { chapterId: string; body: string }
type Status = 'loading' | 'ready' | 'error'
export interface Drafts {
  need: (chapterIds: string[]) => void
  status: (chapterId: string) => Status | undefined
  error: string | undefined
  body: (momentId: string | null) => string
  // The text as it was last read or saved, which is what a mark's characters are counted in.
  saved: (momentId: string | null) => string
  // Goes up when a text was changed from elsewhere, so an editor showing it takes it over.
  version: (momentId: string | null) => number
  // What was typed into a text (made, when it is the first). Returns its moment.
  type: (at: TextAt, body: string) => string
  // A change made by the page, not in the editor (Replace all): the editors showing it follow.
  put: (at: TextAt, body: string) => void
  // Texts changed on the server (cut, joined, restored).
  take: (chapters: DraftChapter[]) => void
  reload: (chapterId: string) => void
  flush: () => Promise<void>
  dirty: boolean
  saving: boolean
  saveError: string | undefined
  lastSavedAt: number | null
  nextSaveAt: number | null
  wait: number | null
  // A text's words, and the words written since the project was opened.
  words: (momentId: string | null) => number
  session: number
  // The editor last written in (null: it is gone), and Undo and Redo of it.
  editing: (handle: EditorHandle | null, gone?: EditorHandle) => void
  history: { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void } | undefined
}

export function useDrafts(w: WriterWorkspace): Drafts {
  const projectId = w.activeProjectId
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const bodies = useRef(new Map<string, Change>())
  const onServer = useRef(new Map<string, string>())
  const editor = useRef<EditorHandle | null>(null)
  const versions = useRef(new Map<string, number>())
  const statuses = useRef(new Map<string, Status>())
  const unsaved = useRef(new Map<string, Change>())
  // Each text's words: as it was read, and now.
  const atFirst = useRef(new Map<string, number>())
  const counts = useRef(new Map<string, number>())
  const made = useRef(new Map<string | null, string>())
  const problem = useRef<string | undefined>(undefined)
  const current = useRef(projectId)
  const space = useRef(w)
  space.current = w

  const autosave = useAutosave<{ projectId: string; changes: Map<string, Change> }>({
    save: async ({ projectId: pid, changes }) => {
      // One after the other: each is a write of the whole project file.
      for (const [momentId, change] of changes) {
        await putMomentDraft(pid, change.chapterId, momentId, change.body)
        if (current.current === pid) onServer.current.set(momentId, change.body)
        if (unsaved.current.get(momentId)?.body === change.body) unsaved.current.delete(momentId)
      }
    },
  })
  const flushRef = useRef(autosave.flush)
  flushRef.current = autosave.flush
  if (current.current !== projectId) {
    current.current = projectId
    for (const m of [bodies, onServer, versions, statuses, atFirst, counts]) m.current = new Map()
    made.current = new Map()
    unsaved.current = new Map()
    problem.current = undefined
  }
  useEffect(() => () => { void flushRef.current() }, [projectId])

  const keep = (chapters: DraftChapter[], outside: boolean) => {
    for (const chapter of chapters) {
      const there = new Set(Object.keys(chapter.moments))
      for (const [id, text] of bodies.current) if (text.chapterId === chapter.chapterId && !there.has(id) && !unsaved.current.has(id)) { bodies.current.delete(id); onServer.current.delete(id); counts.current.delete(id); atFirst.current.delete(id); versions.current.set(id, (versions.current.get(id) ?? 0) + 1) }
      for (const [id, m] of Object.entries(chapter.moments)) {
        if (unsaved.current.has(id)) continue
        onServer.current.set(id, m.body)
        if (outside && bodies.current.get(id)?.body !== m.body) versions.current.set(id, (versions.current.get(id) ?? 0) + 1)
        const words = countWords(m.body)
        bodies.current.set(id, { chapterId: chapter.chapterId, body: m.body })
        // (What changes on the server, cut or joined or brought back, is not written now.)
        atFirst.current.set(id, words - (outside ? (counts.current.get(id) ?? 0) - (atFirst.current.get(id) ?? 0) : 0))
        counts.current.set(id, words)
      }
      statuses.current.set(chapter.chapterId, 'ready')
    }
    redraw()
  }
  const read = useCallback((ids: string[], outside = false) => {
    const pid = current.current
    if (!pid || ids.length === 0) return
    for (const id of ids) if (!outside) statuses.current.set(id, 'loading')
    getDrafts(pid, ids).then(
      found => { if (current.current === pid) { problem.current = undefined; keep(Array.isArray(found) ? found : [], outside); for (const id of ids) if (statuses.current.get(id) === 'loading') statuses.current.set(id, 'ready') } },
      err => { if (current.current !== pid) return; for (const id of ids) statuses.current.set(id, 'error'); problem.current = err instanceof Error ? err.message : 'The draft could not be read.'; redraw() },
    )
    // `keep` only uses refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const need = useCallback((ids: string[]) => read(ids.filter(id => id && !statuses.current.has(id))), [read])

  const write = (at: TextAt, body: string, outside: boolean): string => {
    const momentId = at.momentId ?? made.current.get(at.ownerId) ?? space.current.addFreeDraft(at.ownerId)
    made.current.set(at.ownerId, momentId)
    // (The project's own text is kept under its own id.)
    const chapterId = at.chapterId || momentId
    const change = { chapterId, body }
    if (!statuses.current.has(chapterId)) statuses.current.set(chapterId, 'ready')
    bodies.current.set(momentId, change)
    counts.current.set(momentId, countWords(body))
    unsaved.current.set(momentId, change)
    if (!atFirst.current.has(momentId)) atFirst.current.set(momentId, 0)
    if (outside) versions.current.set(momentId, (versions.current.get(momentId) ?? 0) + 1)
    if (current.current) autosave.schedule({ projectId: current.current, changes: new Map(unsaved.current) })
    redraw()
    return momentId
  }

  // A chapter shown takes what is written into it from elsewhere (a Scratchpad note made into draft text, History's Restore).
  const shown = [...statuses.current].filter(([, s]) => s === 'ready').map(([id]) => id).join(' ')
  const writeRef = useRef(write)
  writeRef.current = write
  useEffect(() => {
    if (!projectId || !shown) return undefined
    const closers = shown.split(' ').map(chapterId => registerOpenDraft(projectId, chapterId, {
      take: (momentId, change) => { writeRef.current({ ownerId: momentId, chapterId, momentId }, change(bodies.current.get(momentId)?.body ?? ''), true) },
      save: () => flushRef.current(),
      reload: () => read([chapterId], true),
    }))
    return () => closers.forEach(close => close())
  }, [projectId, shown, read])

  let session = 0
  for (const [id, n] of counts.current) session += n - (atFirst.current.get(id) ?? 0)
  return {
    need, reload: id => read([id], true), take: chapters => keep(chapters, true),
    status: id => statuses.current.get(id), error: problem.current,
    body: id => (id ? bodies.current.get(id)?.body ?? '' : ''), saved: id => (id ? onServer.current.get(id) ?? '' : ''), version: id => (id ? versions.current.get(id) ?? 0 : 0), words: id => (id ? counts.current.get(id) ?? 0 : 0),
    type: (at, body) => write(at, body, false), put: (at, body) => { write(at, body, true) },
    flush: autosave.flush, dirty: autosave.dirty, saving: autosave.saving, saveError: autosave.error, lastSavedAt: autosave.lastSavedAt, nextSaveAt: autosave.nextSaveAt, wait: autosave.wait, session,
    editing: (handle, gone) => { if (gone && editor.current !== gone) return; if (editor.current !== handle) { editor.current = handle; redraw() } },
    history: editor.current ? { canUndo: editor.current.canUndo(), canRedo: editor.current.canRedo(), onUndo: () => { editor.current?.undo() }, onRedo: () => { editor.current?.redo() } } : undefined,
  }
}
