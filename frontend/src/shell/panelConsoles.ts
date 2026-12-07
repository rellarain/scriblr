import { useStoredState } from '../assets/Interfaces/writer/storage'

// The consoles open in HUI's or AUI's panel (the shell round, SH3: shell-v1.md, Several consoles at once), in the order they were opened, at
// most one to a column: in a panel wider than one column, a second rail button opens its console beside the first; once every column holds
// one, the next closes the one opened longest ago. Remembered per panel (`scriblr.panel.<key>`).

export function withOpened(open: readonly string[], id: string, room: number): string[] {
  return [...open.filter(x => x !== id), id].slice(-Math.max(1, room))
}
export const withClosed = (open: readonly string[], id: string): string[] => open.filter(x => x !== id)

// The open consoles a saved list holds: only known ones, at most `room` (the latest).
export function openConsoles(saved: unknown, ids: readonly string[], room: number): string[] {
  const list = Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string' && ids.includes(id)) : []
  return list.slice(-Math.max(1, room))
}

export interface PanelConsoles {
  open: string[]
  set: (id: string, open: boolean) => void
  toggle: (id: string) => void
}

export function usePanelConsoles(key: string, ids: readonly string[], room: number): PanelConsoles {
  const [saved, setSaved] = useStoredState<string[]>(`scriblr.panel.${key}`, [])
  const open = openConsoles(saved, ids, room)
  const set = (id: string, on: boolean) => setSaved(prev => {
    const cur = openConsoles(prev, ids, room)
    return on ? withOpened(cur, id, room) : withClosed(cur, id)
  })
  return { open, set, toggle: id => set(id, !open.includes(id)) }
}
