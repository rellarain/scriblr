import type { PlotNode } from '../../../../../api/types'
import { appearanceText } from '../../characters/describe'
import { PortraitCard, roleAge } from '../../characters/PortraitCard'
import { useCast } from '../../characters/castStore'
import { useItemStore } from '../../items/itemStore'

// What is known of a character, an item or a place, to read where its tools do not fit (the Plot at mini).
export default function WorldCard({ projectId, node }: { projectId: string | null; node: PlotNode }) {
  const cast = useCast(node.characterId ? projectId : null)
  const library = useItemStore(node.itemId ? projectId : null)
  const character = cast.cast.find(c => c.id === node.characterId)
  const item = library.items.find(i => i.id === node.itemId)
  if (character) {
    return (
      <div className="bkCard bkWorld">
        <PortraitCard portrait={character.portrait} look={character.creatorLook} name={character.name} caption={roleAge(character.profile)} />
        {appearanceText(character.profile) && <p className="bkSerif">{appearanceText(character.profile)}</p>}
      </div>
    )
  }
  if (item) return <div className="bkCard bkWorld"><b>{item.name}</b>{item.kind && <span className="bkSoft">{item.kind}</span>}{item.description && <p className="bkSerif">{item.description}</p>}</div>
  if (node.mapId) return <p className="bkSoft">Make the Plot full size to open its map.</p>
  return null
}
