import { api } from './client'
import type { CharacterLibrary, CreatorLayer, LibraryEditor, LibraryPick } from './types'

// The character creator's library (app-level): the base body, the parts, the palettes, the poses, the expressions and the item pictures the creator draws with.
export function getCharacterLibrary(): Promise<CharacterLibrary> {
  return api.get<CharacterLibrary>('/character-library')
}

// The admin's editor (AUI > Designer): the library as published and the draft's changes over it.
export function getLibraryEditor(): Promise<LibraryEditor> {
  return api.get<LibraryEditor>('/character-library/editor')
}

// Keep the draft (the changes not published yet); the server gives it back without the changes that change nothing.
export function putLibraryDraft(draft: CreatorLayer): Promise<CreatorLayer> {
  return api.put<CreatorLayer>('/character-library/draft', draft)
}

export function publishLibrary(pick: LibraryPick = {}): Promise<LibraryEditor> {
  return api.post<LibraryEditor>('/character-library/publish', pick)
}

export function discardLibraryChanges(pick: LibraryPick = {}): Promise<LibraryEditor> {
  return api.post<LibraryEditor>('/character-library/discard', pick)
}
