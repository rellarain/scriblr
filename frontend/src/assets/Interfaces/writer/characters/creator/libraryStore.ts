import { useEffect, useSyncExternalStore } from 'react'
import { getCharacterLibrary } from '../../../../../api/characterLibraryApi'
import type { CharacterLibrary } from '../../../../../api/types'

// The character creator's library, read once (it changes only when the admin publishes, C4: the editor then reads it again) and shared by whatever draws a character.
// Null until it has come; a read that fails is tried again the next time something asks.

let library: CharacterLibrary | null = null
let state: 'idle' | 'loading' | 'ready' = 'idle'
const listeners = new Set<() => void>()
const emit = () => { for (const l of listeners) l() }
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

async function load(): Promise<void> {
  state = 'loading'
  try {
    const lib = await getCharacterLibrary()
    if (lib && lib.body && Array.isArray(lib.parts)) { library = lib; state = 'ready' } else state = 'idle'
  } catch {
    state = 'idle'
  }
  emit()
}

export function useCharacterLibrary(): CharacterLibrary | null {
  const current = useSyncExternalStore(subscribe, () => library)
  useEffect(() => { if (state === 'idle') void load() }, [])
  return current
}

// The library as it is now, for what is not drawn (a new character's first roll): null until it has come.
export const characterLibraryNow = (): CharacterLibrary | null => library

// Read it again (after the admin publishes): what is drawn keeps the library it has until the new one comes.
export function reloadCharacterLibrary(): Promise<void> {
  return load()
}

export function __resetCharacterLibraryForTests() { library = null; state = 'idle'; listeners.clear() }
