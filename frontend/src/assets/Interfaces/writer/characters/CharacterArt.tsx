import { useMemo } from 'react'
import type { CharacterPortrait, CreatorLook } from '../../../../api/types'
import { CreatorArt } from './creator/CreatorArt'
import { useCharacterLibrary } from './creator/libraryStore'
import { DEFAULT_TILE, lookOfPortrait } from './creator/look'
import { normalizePortrait } from './portrait/defaults'

// The one component every place that shows a character uses. It draws the character's look from the character creator (C3); a character whose look has not been made
// yet is drawn in the look its portrait becomes (the portrait builder's choices, which the creator's starter set was drawn from). `crop` is the card (the head and
// shoulders on the character's tile; `bust` is the same, for a small card), the head (a scene's small head) or the whole figure. Until the creator's library has come,
// the tile is drawn alone.
export type ArtCrop = 'card' | 'bust' | 'head' | 'figure'

// The look a character is drawn in.
export function lookOf(c: { portrait?: CharacterPortrait | null; creatorLook?: CreatorLook | null }): CreatorLook {
  return c.creatorLook ?? lookOfPortrait(normalizePortrait(c.portrait))
}

// The colour of a character's tile (their card in the cast list is that colour).
export const tileOf = (c: { portrait?: CharacterPortrait | null; creatorLook?: CreatorLook | null }): string =>
  (c.creatorLook ? c.creatorLook.tile : c.portrait?.tileColor) || DEFAULT_TILE

export function CharacterArt({ portrait, look, crop = 'card', label, className }: {
  portrait?: CharacterPortrait | null
  look?: CreatorLook | null
  crop?: ArtCrop
  label: string
  className?: string
}) {
  const library = useCharacterLibrary()
  const drawn = useMemo(() => lookOf({ portrait, creatorLook: look }), [portrait, look])
  const tile = drawn.tile || DEFAULT_TILE
  if (!library) {
    return (
      <svg className={className} viewBox="0 0 100 100" role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true}>
        {crop !== 'figure' && <rect width="100" height="100" rx={crop === 'head' ? 0 : 8} fill={tile} />}
      </svg>
    )
  }
  return (
    <CreatorArt
      library={library} look={drawn} crop={crop === 'card' || crop === 'bust' ? 'portrait' : crop} label={label} className={className}
      tile={crop === 'figure' ? undefined : tile}
    />
  )
}
