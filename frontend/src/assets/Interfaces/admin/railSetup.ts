import { useStoredState } from '../writer/storage'

// AUI's rail as the admin sets it up (the shell round, SH4: AUI's Settings console): which consoles show, in what order, and which pages
// the Inbox shows. Settings is always last and always shown (it is not in the list). The Organizer starts hidden: it is not on the 12/6
// drawing's rail.

export interface RailSetup { order: string[]; hidden: string[] }
export const RAIL_SETUP_KEY = 'scriblr.aui.rail'
export const DEFAULT_HIDDEN = ['organizer']

const known = (list: unknown, ids: readonly string[]): string[] | null =>
  Array.isArray(list) ? [...new Set(list.filter((id): id is string => typeof id === 'string' && ids.includes(id)))] : null

// A saved setup, read against the consoles there are: every console once, the saved order first and any new console after it.
export function railSetupOf(saved: unknown, ids: readonly string[]): RailSetup {
  const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<RailSetup>
  const kept = known(s.order, ids) ?? []
  return { order: [...kept, ...ids.filter(id => !kept.includes(id))], hidden: known(s.hidden, ids) ?? DEFAULT_HIDDEN.filter(id => ids.includes(id)) }
}

// The consoles the rail shows, in order.
export const shownInRail = (setup: RailSetup): string[] => setup.order.filter(id => !setup.hidden.includes(id))

// One place up or down the list.
export function moveInRail(setup: RailSetup, id: string, by: -1 | 1): RailSetup {
  const at = setup.order.indexOf(id)
  const to = at + by
  if (at < 0 || to < 0 || to >= setup.order.length) return setup
  const order = [...setup.order]
  order.splice(at, 1)
  order.splice(to, 0, id)
  return { ...setup, order }
}

// Dragged in the rail to sit before another (null: last).
export function moveBefore(setup: RailSetup, id: string, beforeId: string | null): RailSetup {
  if (!setup.order.includes(id) || id === beforeId) return setup
  const order = setup.order.filter(x => x !== id)
  const at = beforeId === null ? -1 : order.indexOf(beforeId)
  order.splice(at < 0 ? order.length : at, 0, id)
  return { ...setup, order }
}

export const setShown = (setup: RailSetup, id: string, shown: boolean): RailSetup =>
  ({ ...setup, hidden: shown ? setup.hidden.filter(x => x !== id) : [...setup.hidden.filter(x => x !== id), id] })

export function useRailSetup(ids: readonly string[]): [RailSetup, (change: (setup: RailSetup) => RailSetup) => void] {
  const [saved, setSaved] = useStoredState<Partial<RailSetup> | null>(RAIL_SETUP_KEY, null)
  const setup = railSetupOf(saved, ids)
  return [setup, change => setSaved(prev => change(railSetupOf(prev, ids)))]
}

// The Inbox's pages, and which the admin has turned off (its filters).
export const INBOX_PAGES = ['feedback', 'claim', 'done'] as const
export type InboxPage = typeof INBOX_PAGES[number]
export const INBOX_KEY = 'scriblr.aui.inbox'

export function inboxHiddenOf(saved: unknown): InboxPage[] {
  const list = saved && typeof saved === 'object' ? (saved as { hidden?: unknown }).hidden : null
  return Array.isArray(list) ? INBOX_PAGES.filter(p => list.includes(p)) : []
}

export function useInboxPages(): [InboxPage[], (page: InboxPage, shown: boolean) => void] {
  const [saved, setSaved] = useStoredState<{ hidden?: string[] } | null>(INBOX_KEY, null)
  const hidden = inboxHiddenOf(saved)
  const shown = INBOX_PAGES.filter(p => !hidden.includes(p))
  return [shown, (page, on) => setSaved(prev => {
    const cur = inboxHiddenOf(prev)
    return { hidden: on ? cur.filter(p => p !== page) : [...cur.filter(p => p !== page), page] }
  })]
}
