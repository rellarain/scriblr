import { useEffect, useSyncExternalStore } from 'react'
import { getDictionary, type Dictionary } from '../api/dictionaryApi'

// The dictionary, shared by what reads it (Review's choosing of a word, its phrase and its clause) and what edits it (AUI > Configuration >
// Dictionary, which hands each saved dictionary straight in: `setDictionary`). Loaded once when something that needs it appears; a load that
// fails leaves none (a word then has no part of speech, and the choosing skips to the sentence's clauses and the sentence). An external store,
// like the channel list (channels/channelStore.ts).

export type DictionaryStatus = 'idle' | 'loading' | 'ready' | 'error'
let dictionary: Dictionary | null = null
let status: DictionaryStatus = 'idle' as DictionaryStatus
let version = 0
const listeners = new Set<() => void>()

const emit = () => { version += 1; for (const l of listeners) l() }

export async function loadDictionary(force = false): Promise<void> {
  if (!force && status !== 'idle') return
  status = 'loading'
  try {
    dictionary = await getDictionary()
    status = 'ready'
  } catch {
    status = 'error'
  }
  emit()
}

export function setDictionary(next: Dictionary) {
  dictionary = next
  status = 'ready'
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export interface DictionaryView { dictionary: Dictionary | null; status: DictionaryStatus }
let cached: { version: number; view: DictionaryView } = { version: -1, view: { dictionary, status } }

export function useDictionary(): DictionaryView {
  useSyncExternalStore(subscribe, () => version)
  useEffect(() => { void loadDictionary() }, [])
  if (cached.version !== version) cached = { version, view: { dictionary, status } }
  return cached.view
}

export function __resetDictionaryForTests() {
  dictionary = null
  status = 'idle'
  version = 0
  cached = { version: -1, view: { dictionary, status } }
  listeners.clear()
}
