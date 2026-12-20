import { createContext, useContext, useEffect, useMemo, useRef, type MutableRefObject, type ReactNode } from 'react'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { useRevisionFlags } from '../../useRevisionFlags'
import type { Flags } from '../NodeFlags'
import { useNotes, type Notes } from '../scratch/useNotes'
import { passagesByText, passagesOf, type Passage } from './passages'
import { useDrafts, type Drafts } from './useDrafts'
import { useMarks, type Marks } from './useMarks'

// The open project's texts, what is marked on them, and the Scratchpad's notes: for the Draft, the Scratchpad, the search, the shelf's Save and the Outline (which
// asks whether a node has been written in). They are a part of their own so that typing draws again only what reads the texts, not the whole shelf.
const Live = createContext<Drafts | null>(null)
const Still = createContext<MutableRefObject<Drafts> | null>(null)
export interface ShelfMarks {
  marks: Marks
  flags: Flags
  // Notes, footnotes, reactions and the revisions on passages, all of them and, by text, those that show there.
  passages: Passage[]
  byText: Map<string, Passage[]>
}
const Marked = createContext<ShelfMarks | null>(null)
const Jotted = createContext<Notes | null>(null)

export function DraftsProvider({ w, children }: { w: WriterWorkspace; children: ReactNode }) {
  const drafts = useDrafts(w)
  const still = useRef(drafts)
  still.current = drafts
  const { lastSavedAt } = drafts, { refreshBars } = w, refresh = useRef(refreshBars)
  refresh.current = refreshBars
  const marks = useMarks(w.activeProjectId, lastSavedAt)
  const flags = useRevisionFlags(w.activeProjectId, true)
  const again = useRef(flags.reload)
  again.current = flags.reload
  // After each save the words on the shelf's bar are counted again, and the flags have followed their words.
  useEffect(() => { if (lastSavedAt !== null) { refresh.current(); void again.current() } }, [lastSavedAt])
  const passages = useMemo(() => passagesOf(marks.list, flags.flags), [marks.list, flags.flags])
  const byText = useMemo(() => passagesByText(passages), [passages])
  // (The same things until something in them changes, so typing does not draw the Scratchpad again. What they do reads what is there now.)
  const marked = useMemo(() => ({ marks, flags, passages, byText }), [marks.list, marks.error, flags.flags, flags.error, passages, byText, w.activeProjectId]) // eslint-disable-line react-hooks/exhaustive-deps
  const n = useNotes(w.activeProjectId)
  const notes = useMemo(() => n, [n.list, n.status, n.error, n.dirty, n.saving, n.saveError, n.lastSavedAt, n.nextSaveAt, n.wait, w.activeProjectId]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Still.Provider value={still}><Live.Provider value={drafts}><Marked.Provider value={marked}><Jotted.Provider value={notes}>{children}</Jotted.Provider></Marked.Provider></Live.Provider></Still.Provider>
  )
}
// The texts as they are, drawn again with each change; or only a hold on them, for what asks when something is pressed.
export const useDraftsHere = (): Drafts => useContext(Live)!
export const useDraftsHold = (): MutableRefObject<Drafts> => useContext(Still)!
export const useShelfMarks = (): ShelfMarks => useContext(Marked)!
export const useNotesHere = (): Notes => useContext(Jotted)!
