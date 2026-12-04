import type { OutlineNode } from '../../../../api/types'
import { holdingsAt, itemsAtPlace, lookAt } from './itemModel'
import { ItemPicture } from './ItemPicture'
import { openItem } from './openItem'
import { useItemWorld } from './useItemWorld'
import './items.scss'

// A place's items on Maps: what is kept there at the map's point of the story (the Journeys panel's "Where everyone is at"; the end of the story when none is chosen),
// also what is inside something kept there. Each opens the item in Project > Items.
export function PlaceItems({ projectId, outline, placeKey, at }: { projectId: string; outline: OutlineNode[]; placeKey: string; at: string }) {
  const world = useItemWorld(projectId, outline)
  const pointId = at || null
  const rows = itemsAtPlace(world.items, world.points, `place:${placeKey}`, pointId)
  const atName = pointId ? world.points.find(p => p.id === pointId)?.label ?? 'a part of the book that is gone' : 'the end of the story'
  const since = (id: string) => {
    const item = world.items.find(i => i.id === id)
    const start = item ? holdingsAt(item, world.points, pointId).find(h => h.holders.includes(`place:${placeKey}`))?.at : undefined
    if (start === undefined) return ''
    return start === '' ? 'from the start' : `from ${world.points.find(p => p.id === start)?.title ?? 'a part that is gone'}`
  }
  return (
    <div className="mapLinks" role="group" aria-label="Items kept here">
      <h4 className="mapSubTitle">Items kept here</h4>
      {rows.length === 0
        ? <p className="mapHint">Nothing is kept here at {atName}. In Project &gt; Items, a holding can be a place.</p>
        : (
          <ul className="mapLinked">
            {rows.map(r => (
              <li key={r.item.id} className="mapRow">
                <button type="button" className="mapLinkOpen" title={`Open ${r.item.name} in Items`} aria-label={`Open ${r.item.name}`} onClick={() => openItem(r.item.id)}>
                  <ItemPicture {...lookAt(r.item, world.points, pointId)} size={20} />
                  <span>{r.item.name}{r.amount !== null ? ` · ${r.amount.toLocaleString()}` : ''}</span>
                  <span className="itemCarriedWhen">{r.inside.length > 0 ? `inside ${r.inside.map(i => i.name).join(', inside ')}` : since(r.item.id)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      {rows.length > 0 && <p className="mapHint">At {atName}. The number on the map is how many items are kept at a place then (Journeys, Where everyone is at).</p>}
    </div>
  )
}
