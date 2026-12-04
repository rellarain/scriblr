import { useEffect, useRef, useSyncExternalStore } from 'react'

// A request to show a tab of a level (the level's storage key, such as "scriblr.writer.project", and the tab's id), from a link elsewhere: the Draft's "Open in Items"
// asks the Project level for its Items tab. The level takes it the next time it is drawn and opens the tab (at Max, its tile too).

let pending: { level: string; tab: string } | null = null
let version = 0
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

export function requestTab(level: string, tab: string) {
  pending = { level, tab }
  version += 1
  for (const l of listeners) l()
}

// In a level: show the tab asked for.
export function useTabRequest(level: string, handle: (tab: string) => void) {
  const seen = useSyncExternalStore(subscribe, () => version)
  const latest = useRef(handle)
  latest.current = handle
  useEffect(() => {
    if (!pending || pending.level !== level) return
    const { tab } = pending
    pending = null
    latest.current(tab)
  }, [seen, level])
}

export function __resetLevelNavForTests() { pending = null; version = 0; listeners.clear() }
