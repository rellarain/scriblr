import type { CharacterPortrait } from '../../../../api/types'
import { Portrait } from './portrait/Portrait'
import type { PortraitCrop } from './portrait/crops'

// The one component every place that shows a character uses. It draws the character's portrait; the new character creator (slices C2 and C3, from the interview
// of 2026-12-04) will draw its look here instead. `crop` is the whole card, the bust (what a small card shows) or the head (a scene's small head); a portrait part
// crop (a dropdown's preview) is the portrait's own.
export type ArtCrop = 'card' | 'bust' | 'head'

export function CharacterArt({ portrait, crop = 'card', label, className, idPrefix }: {
  portrait: CharacterPortrait | null | undefined
  crop?: ArtCrop | PortraitCrop
  label: string
  className?: string
  idPrefix?: string
}) {
  return <Portrait portrait={portrait} label={label} crop={crop === 'bust' ? 'card' : crop} className={className} idPrefix={idPrefix} />
}
