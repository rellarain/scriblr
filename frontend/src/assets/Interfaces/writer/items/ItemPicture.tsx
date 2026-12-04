import type { CreatorItemPicture } from '../../../../api/types'
import { BagIcon } from '../../../icons'
import { ItemArt } from '../characters/creator/ItemArt'
import { useCharacterLibrary } from '../characters/creator/libraryStore'

// The item pictures of the character creator's library (none until it has come).
export function useItemPictures(): CreatorItemPicture[] {
  return useCharacterLibrary()?.items ?? []
}

// An item's picture (`picture`, an id of the creator's library) in its colour, beside the item's name (so hidden from a screen reader); the bag when it has none, or the picture is
// gone or not come yet. `colour` empty: the picture's own.
export function ItemPicture({ picture: id, colour, size }: { picture: string; colour: string; size: number }) {
  const picture = useItemPictures().find(p => p.id === id)
  if (!picture) return <span className="itemPic itemPic--none" style={{ width: size, height: size }} aria-hidden="true"><BagIcon size={Math.min(size, 16)} /></span>
  return <ItemArt className="itemPic" picture={picture} colour={colour || null} label="" size={size} />
}
