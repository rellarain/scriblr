import { useMemo } from 'react'
import type { OutlineNode } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { BagIcon } from '../../../icons'
import { buildChildIndex, nearestOfKind } from '../outlineTree'
import { structureOfBook } from '../outline/outlineModel'
import { itemsInScenes, whoHasIt } from './itemModel'
import { openItem } from './openItem'
import { ItemRows } from './SceneItems'
import { useItemWorld } from './useItemWorld'
import './items.scss'

// The Draft's Items tile: the items of the open chapter, each with who has it at the last scene it is in and the scenes it is in. An item is in a scene when a character
// tagged in it has it there (also inside something they carry), when it is kept at the scene's place, or when it changes hands in it. A chapter with no scenes is one scene.
export function ChapterItems({ w, chapter }: { w: WriterWorkspace; chapter: OutlineNode }) {
  const world = useItemWorld(w.activeProjectId, w.outlineNodes)
  const index = useMemo(() => buildChildIndex(w.outlineNodes), [w.outlineNodes])
  const { numbers, scenesOfChapter } = useMemo(() => {
    const book = nearestOfKind(w.outlineNodes, chapter.id, 'book')
    return structureOfBook(index, book?.id ?? chapter.id)
  }, [w.outlineNodes, index, chapter.id])
  const scenes = scenesOfChapter.get(chapter.id) ?? []
  const settings = scenes.length > 0 ? scenes.map(s => world.settingOf(s, scenes)) : [world.settingOf(chapter, [chapter])]
  const rows = itemsInScenes(world.items, world.points, settings)
  const sceneWords = (ids: string[]) => {
    const n = ids.map(id => numbers.scene.get(id)).filter((x): x is number => x !== undefined)
    return n.length === 0 ? '' : ` · ${n.length === 1 ? 'Scene' : 'Scenes'} ${n.join(', ')}`
  }

  return (
    <section className="itemNear" aria-label="Items in this chapter">
      <h4 className="itemNearTitle"><BagIcon size={14} />Items in this chapter</h4>
      {rows.length === 0
        ? <p className="itemNearHint">No items here yet. An item is in a scene when a character in the scene has it, when it is kept at the scene's place, or when it changes hands there (Project &gt; Items).</p>
        : (
          <ItemRows
            rows={rows.map(r => ({ item: r.item, amount: null, inside: [] }))}
            who={r => `${whoHasIt(r.item, world.items, world.points, rows.find(x => x.item.id === r.item.id)?.scenes.at(-1) ?? chapter.id, world.label)}${sceneWords(rows.find(x => x.item.id === r.item.id)?.scenes ?? [])}`}
            onOpen={id => openItem(id, w.showProject)}
          />
        )}
    </section>
  )
}

export default ChapterItems
