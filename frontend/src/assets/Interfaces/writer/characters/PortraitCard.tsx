import type { CharacterPortrait, CharacterProfile, CreatorLook } from '../../../../api/types'
import { CharacterArt } from './CharacterArt'

// The role and the age of a character as the line under their portrait ("Navigator · age 29"; empty when neither is written).
export function roleAge(profile: CharacterProfile): string {
  return [profile.role, profile.age && `age ${profile.age}`].filter(Boolean).join(' · ')
}

// A portrait card: the character's picture on its tile (their look from the creator, else the one their portrait becomes), and under it the name and a small line (the
// role and the age). It is only spans, so it can sit inside a button. The text is on the surface beside the tile, never on it, so it keeps the contrast of every other text.
export function PortraitCard({ portrait, look, name, caption, label = '', className = 'charPortraitCard', crop = 'bust' }: {
  portrait: CharacterPortrait | null | undefined; look?: CreatorLook | null; name: string; caption?: string; label?: string; className?: string
  crop?: 'bust' | 'card'
}) {
  return (
    <span className={className}>
      <CharacterArt portrait={portrait} look={look} crop={crop} label={label} className="charPortraitArt" />
      <span className="charCardName">{name}</span>
      {caption !== undefined && <span className="charCaption">{caption || ' '}</span>}
    </span>
  )
}
