import { api } from './client'
import type { CharacterLibrary } from './types'

// The character creator's library (app-level): the base body, the parts, the palettes, the poses and the expressions the creator draws with.
export function getCharacterLibrary(): Promise<CharacterLibrary> {
  return api.get<CharacterLibrary>('/character-library')
}
