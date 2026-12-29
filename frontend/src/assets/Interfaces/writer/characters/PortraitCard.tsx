import type { CreatorLook, LegacyPortrait } from '../../../../api/types'
import { CharacterArt } from './CharacterArt'

// A portrait card: the character's picture on its tile (their look from the creator, else the one their portrait becomes), and under it the name and a small line (the
// role and the age). It is only spans, so it can sit inside a button. The text is on the surface beside the tile, never on it, so it keeps the contrast of every other text.
export function PortraitCard({ portrait, look, name, caption, label = '', className = 'charPortraitCard', crop = 'bust' }: {
  portrait?: LegacyPortrait | null; look?: CreatorLook | null; name: string; caption?: string; label?: string; className?: string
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
