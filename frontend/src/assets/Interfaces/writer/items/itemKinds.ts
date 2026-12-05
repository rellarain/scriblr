import { useEffect, useSyncExternalStore } from 'react'
import { getItemKinds } from '../../../../api/itemsApi'
import type { ItemKind } from '../../../../api/types'
import { DEFAULT_KINDS } from './itemModel'

// The kinds of item writers choose from: the admin's list (`/api/item-kinds`), read once; the starting eight until it has come, or when it cannot be read.

let kinds: ItemKind[] = DEFAULT_KINDS
let state: 'idle' | 'loading' | 'ready' = 'idle'
const listeners = new Set<() => void>()

async function load(): Promise<void> {
  state = 'loading'
  try {
    const answer = await getItemKinds()
    const list = Array.isArray(answer?.kinds) ? answer.kinds.filter(k => typeof k?.id === 'string' && typeof k?.name === 'string') : []
    if (list.length > 0) kinds = list
  } catch {
    // The starting eight stay.
  }
  state = 'ready'
  for (const l of listeners) l()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

// Read the list again (the admin published a new one in the Designer).
export function reloadItemKinds(): Promise<void> {
  return load()
}

export function useItemKinds(): ItemKind[] {
  const current = useSyncExternalStore(subscribe, () => kinds)
  useEffect(() => { if (state === 'idle') void load() }, [])
  return current
}

export function __resetItemKindsForTests() {
  kinds = DEFAULT_KINDS
  state = 'idle'
  listeners.clear()
}
