import { api } from './client'

// The dictionary (the four consoles, R7; backend/app/api/dictionary.py): one for the whole install, kept by an admin on AUI > Configuration >
// Dictionary, read by Review to choose a word, its phrase and its clause in a sentence (lib/sentenceParts.ts).

export interface PartOfSpeech { id: string; name: string }
// How many times a slot's parts come: once, once or not at all (?), any number (*).
export type SlotRepeat = 'one' | 'optional' | 'many'
export interface PhraseSlot { parts: string[]; repeat: SlotRepeat }
// Where a phrase stands in its clause: anywhere, before the clause's verb (a subject) or after it (an object).
export type PhrasePosition = 'any' | 'beforeVerb' | 'afterVerb'
export interface PhraseType { id: string; name: string; position: PhrasePosition; slots: PhraseSlot[] }
export interface ClauseRules { punctuation: string[]; conjunctions: string[] }
export interface Dictionary {
  schemaVersion: number
  parts: PartOfSpeech[]
  // Each word (lower case) and the parts of speech it can be, the likeliest first.
  words: Record<string, string[]>
  phrases: PhraseType[]
  clauses: ClauseRules
  updatedAt: string | null
}
export interface DictionaryRules { parts: PartOfSpeech[]; phrases: PhraseType[]; clauses: ClauseRules }

export function getDictionary(): Promise<Dictionary> {
  return api.get<Dictionary>('/dictionary')
}

// A word's parts of speech; with none, the word is taken out.
export function putWord(word: string, parts: string[]): Promise<Dictionary> {
  return api.put<Dictionary>(`/dictionary/words/${encodeURIComponent(word)}`, { parts })
}

export function deleteWord(word: string): Promise<Dictionary> {
  return api.delete<Dictionary>(`/dictionary/words/${encodeURIComponent(word)}`)
}

export function putRules(rules: DictionaryRules): Promise<Dictionary> {
  return api.put<Dictionary>('/dictionary/rules', rules)
}

export function resetDictionary(): Promise<Dictionary> {
  return api.post<Dictionary>('/dictionary/reset')
}
