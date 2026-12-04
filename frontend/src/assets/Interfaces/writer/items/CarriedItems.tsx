import { useMemo } from 'react'
import type { ItemDoc, OutlineNode } from '../../../../api/types'
import { BagIcon } from '../../../icons'
import { storyPoints } from '../characters/story'
import { contentsAt, holdingsAt, itemsEverHeldBy, lookAt } from './itemModel'
import { ItemPicture } from './ItemPicture'
import { useItemStore } from './itemStore'
import { openItem } from './openItem'
import './items.scss'

// What a character has had, from the item library: each item with the chapter or scene they got it at, and whether they still have it at the end of the story (with how
// many, for a counted item), and under one they still have, what is inside it then. Each opens the item in the Items console. Shown under a character's story; nothing when the
// library has no item with them.
export function CarriedItems({ projectId, characterId, outline }: { projectId: string; characterId: string; outline: OutlineNode[] }) {
  const { items } = useItemStore(projectId)
  const points = useMemo(() => storyPoints(outline), [outline])
  const me = `char:${characterId}`
  const mine = useMemo(() => itemsEverHeldBy(items, me, points), [items, me, points])
  if (mine.length === 0) return null
  // How many of a counted item a holder has at the end of the story ('' for an item that is not counted).
  const count = (item: ItemDoc, holder: string) => {
    if (!item.counted) return ''
    const n = holdingsAt(item, points, null).filter(h => h.holders.includes(holder)).reduce((sum, h) => sum + (h.amount ?? 0), 0)
    return n > 0 ? ` · ${n.toLocaleString()}` : ''
  }
  const row = (item: ItemDoc, text: string, when: string, inside = false) => (
    <button type="button" className={inside ? 'itemCarriedOpen itemCarriedOpen--inside' : 'itemCarriedOpen'} aria-label={`Open ${item.name}`} title={`Open ${item.name}`} onClick={() => openItem(item.id)}>
      <ItemPicture {...lookAt(item, points, null)} size={20} />
      <span>{text}</span>
      <span className="itemCarriedWhen">{when}</span>
    </button>
  )
  return (
    <div className="itemCarried" role="group" aria-label="Items they have had">
      <h4 className="itemCarriedTitle"><BagIcon size={14} />Items they have had</h4>
      <ul className="itemCarriedList">
        {mine.map(({ item, from, now }) => {
          const contents = now ? contentsAt(items, item.id, points, null) : []
          return (
            <li key={item.id}>
              {row(item, `${item.name}${now ? count(item, me) : ''}`, `${now ? 'has it at the end' : 'passed on'}${from ? `, from ${points.find(p => p.id === from)?.title ?? 'a part that is gone'}` : ''}`)}
              {contents.length > 0 && (
                <ul className="itemCarriedList itemCarriedInside" aria-label={`Inside ${item.name}`}>
                  {contents.map(c => <li key={c.id}>{row(c, `${c.name}${count(c, `item:${item.id}`)}`, `inside ${item.name}`, true)}</li>)}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
