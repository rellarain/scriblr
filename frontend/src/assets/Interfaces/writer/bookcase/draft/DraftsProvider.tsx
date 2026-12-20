import { createContext, useContext, useEffect, useRef, type MutableRefObject, type ReactNode } from 'react'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { useDrafts, type Drafts } from './useDrafts'

// The open project's texts, for the Draft tile, the shelf's Save and the Outline (which asks whether a node has been written in). It is a part of its own so that
// typing draws again only what reads the texts, not the whole shelf.
const Live = createContext<Drafts | null>(null)
const Still = createContext<MutableRefObject<Drafts> | null>(null)

export function DraftsProvider({ w, children }: { w: WriterWorkspace; children: ReactNode }) {
  const drafts = useDrafts(w)
  const still = useRef(drafts)
  still.current = drafts
  // The words on the shelf's bar follow each save.
  const { lastSavedAt } = drafts, { refreshBars } = w, refresh = useRef(refreshBars)
  refresh.current = refreshBars
  useEffect(() => { if (lastSavedAt !== null) refresh.current() }, [lastSavedAt])
  return <Still.Provider value={still}><Live.Provider value={drafts}>{children}</Live.Provider></Still.Provider>
}
// The texts as they are, drawn again with each change; or only a hold on them, for what asks when something is pressed.
export const useDraftsHere = (): Drafts => useContext(Live)!
export const useDraftsHold = (): MutableRefObject<Drafts> => useContext(Still)!
