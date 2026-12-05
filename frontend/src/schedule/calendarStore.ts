import { useSyncExternalStore } from 'react'
import { api } from '../api/client'
import type { RoleBlock } from './roleCalendar'

// The user's own blocks for reading, learning and admin work (UUI U5; backend calendar_store.py, /api/calendar), read once and replaced whole
// on each change, as a planner is.

interface Data { status: 'idle' | 'loading' | 'ready' | 'error'; blocks: RoleBlock[]; error: string | null }
const EMPTY: Data = { status: 'idle', blocks: [], error: null }
let data: Data = EMPTY
const listeners = new Set<() => void>()
const set = (next: Partial<Data>) => {
  data = { ...data, ...next }
  for (const l of listeners) l()
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => { listeners.delete(l) }
}
const message = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)

export const useCalendar = (): Data => useSyncExternalStore(subscribe, () => data, () => data)

export async function loadCalendar(force = false): Promise<void> {
  if (!force && data.status !== 'idle') return
  set({ status: 'loading' })
  try {
    const file = await api.get<{ blocks: RoleBlock[] }>('/calendar')
    set({ status: 'ready', blocks: Array.isArray(file?.blocks) ? file.blocks : [], error: null })
  } catch (err) {
    set({ status: 'error', error: message(err, 'Your own blocks could not be read.') })
  }
}

// Replace the blocks; on a refusal the list stays as it was and the reason is given back.
export async function saveBlocks(blocks: RoleBlock[]): Promise<string | null> {
  const before = data.blocks
  set({ blocks })
  try {
    const file = await api.put<{ blocks: RoleBlock[] }>('/calendar', { blocks })
    set({ blocks: file.blocks, status: 'ready', error: null })
    return null
  } catch (err) {
    const why = message(err, 'The schedule could not be saved.')
    set({ blocks: before, error: why })
    return why
  }
}

export function __resetCalendarForTests(): void {
  data = EMPTY
  for (const l of listeners) l()
}
