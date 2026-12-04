import { useMemo, useState } from 'react'
import type { OutlineNode } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { BagIcon } from '../../../icons'
import { buildChildIndex, nearestOfKind } from '../outlineTree'
import { structureOfBook } from '../outline/outlineModel'
import { itemsInScenes, whoHasIt } from './itemModel'
import { openItem } from './openItem'
import { ItemRows } from './SceneItems'
import { ActionStatus, PAPER_LOOK, QuickAdd, useItemActions } from './ItemHandOver'
import { SpottedItems } from './SpottedItems'
import { useSpotted } from './useSpotted'
import { useItemWorld } from './useItemWorld'
import './items.scss'

// The Draft's Items tile: the items of the open chapter, each with who has it at the last scene it is in and the scenes it is in. An item is in a scene when a character
// tagged in it has it there (also inside something they carry), when it is kept at the scene's place, or when it changes hands in it. A chapter with no scenes is one scene.
// A name typed under the list takes an item from the library or makes a new one, left at the place of the scene chosen beside it. Under that, the item names in the
// text that no holding places in their scene, to record or set aside (`bodies`: the chapter's draft as the Draft has it, saved or not).
export function ChapterItems({ w, chapter, bodies = null }: { w: WriterWorkspace; chapter: OutlineNode; bodies?: Record<string, string> | null }) {
  const world = useItemWorld(w.activeProjectId, w.outlineNodes)
  const index = useMemo(() => buildChildIndex(w.outlineNodes), [w.outlineNodes])
  const { numbers, scenesOfChapter } = useMemo(() => {
    const book = nearestOfKind(w.outlineNodes, chapter.id, 'book')
    return structureOfBook(index, book?.id ?? chapter.id)
  }, [w.outlineNodes, index, chapter.id])
  const scenes = scenesOfChapter.get(chapter.id) ?? []
  const settings = scenes.length > 0 ? scenes.map(s => world.settingOf(s, scenes)) : [world.settingOf(chapter, [chapter])]
  const rows = itemsInScenes(world.items, world.points, settings)
  const actions = useItemActions(w.activeProjectId ?? '')
  const found = useSpotted(w.activeProjectId, w.outlineNodes, chapter, bodies)
  const spotActions = useItemActions(w.activeProjectId ?? '')
  const [addAt, setAddAt] = useState('')
  const adding = settings.find(s => s.pointId === addAt) ?? settings[0]
  const sceneWords = (ids: string[]) => {
    const n = ids.map(id => numbers.scene.get(id)).filter((x): x is number => x !== undefined)
    return n.length === 0 ? '' : ` · ${n.length === 1 ? 'Scene' : 'Scenes'} ${n.join(', ')}`
  }

  return (
    <section className="itemNear" aria-label="Items in this chapter">
      <h4 className="itemNearTitle"><BagIcon size={14} />Items in this chapter</h4>
      {rows.length === 0
        ? <p className="itemNearHint">No items here yet. An item is in a scene when a character in the scene has it, when it is kept at the scene's place, or when it changes hands there. Type a name below to add one.</p>
        : (
          <ItemRows
            rows={rows.map(r => ({ item: r.item, amount: null, inside: [] }))}
            who={r => `${whoHasIt(r.item, world.items, world.points, rows.find(x => x.item.id === r.item.id)?.scenes.at(-1) ?? chapter.id, world.label)}${sceneWords(rows.find(x => x.item.id === r.item.id)?.scenes ?? [])}`}
            onOpen={id => openItem(id, w.showProject)}
            points={world.points} at={r => rows.find(x => x.item.id === r.item.id)?.scenes.at(-1) ?? chapter.id}
          />
        )}
      {w.activeProjectId && (
        <>
          {scenes.length > 1 && (
            <select className={PAPER_LOOK.field} aria-label="Scene to add an item to" value={adding.pointId} onChange={e => setAddAt(e.target.value)}>
              {scenes.map(s => <option key={s.id} value={s.id}>{`Scene ${numbers.scene.get(s.id) ?? ''}${s.title ? ` · ${s.title}` : ''}`}</option>)}
            </select>
          )}
          <QuickAdd
            projectId={w.activeProjectId} outline={w.outlineNodes} target={adding.place ? [adding.place] : []} at={adding.pointId} look={PAPER_LOOK} actions={actions}
            targetName={adding.place ? `kept at ${world.label(adding.place)}` : 'with nobody known'}
          />
          <ActionStatus actions={actions} look={PAPER_LOOK} />
          <SpottedItems found={found} sceneName={id => (numbers.scene.has(id) ? `Scene ${numbers.scene.get(id)}` : 'this chapter')} actions={spotActions} />
          <ActionStatus actions={spotActions} look={PAPER_LOOK} />
        </>
      )}
    </section>
  )
}

export default ChapterItems
