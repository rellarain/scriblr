import { useMemo } from 'react'
import type { OutlineNode } from '../../../../api/types'
import { BagIcon } from '../../../icons'
import type { StoryPoint } from '../characters/story'
import { itemsInScene, lookAt, nameKeys, spottedIn, whoHasIt, type ItemHere } from './itemModel'
import { ItemPicture } from './ItemPicture'
import { useChapterTexts } from './chapterTexts'
import { textsByScene } from './useSpotted'
import { nearestOfKind } from '../outlineTree'
import { openItem } from './openItem'
import { ActionStatus, PAPER_LOOK, QuickAdd, useItemActions } from './ItemHandOver'
import { useItemWorld } from './useItemWorld'
import './items.scss'

// A scene's items in the Outline: what the characters tagged in it have there (also inside what they carry), what is kept at its place, and what changes hands in it. Each
// opens the item in Project > Items. A name typed under them takes an item from the library or makes a new one, left at the scene's place (with nobody known when it has
// none) until someone takes it. The collapsed scene card says how many (`useSceneItems`).

export function useSceneItems(projectId: string | null, outline: OutlineNode[], scene: OutlineNode, scenes: OutlineNode[]) {
  const world = useItemWorld(projectId, outline)
  const setting = world.settingOf(scene, scenes)
  const key = `${setting.cast.join(',')}|${setting.place ?? ''}`
  // The setting is new on every call; its cast and place are what matter.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const here = useMemo(() => itemsInScene(world.items, world.points, setting), [world.items, world.points, scene.id, key])
  return { world, here, setting }
}

export const itemCount = (n: number) => (n === 1 ? '1 item' : `${n} items`)

export function SceneItems({ projectId, outline, scene, scenes, onShowProject }: {
  projectId: string | null
  outline: OutlineNode[]
  scene: OutlineNode
  // The scenes of its chapter, in order (a scene with no Location of its own takes the one before it).
  scenes: OutlineNode[]
  // Brings the Project level up when an item is opened from another level.
  onShowProject?: () => void
}) {
  const { world, here, setting } = useSceneItems(projectId, outline, scene, scenes)
  const actions = useItemActions(projectId ?? '')
  if (!projectId) return null
  return (
    <div className="itemNear" role="group" aria-label="Items in this scene">
      {/* Not a heading: the Outline's cards keep their headings to the chapter's own (the group is named instead). */}
      <span className="itemNearTitle"><BagIcon size={14} />Items in this scene</span>
      {here.length > 0 && <ItemRows rows={here} who={r => whoHasIt(r.item, world.items, world.points, scene.id, world.label)} onOpen={id => openItem(id, onShowProject)} points={world.points} at={() => scene.id} />}
      <QuickAdd
        projectId={projectId} outline={outline} target={setting.place ? [setting.place] : []} at={scene.id} look={PAPER_LOOK} actions={actions}
        targetName={setting.place ? `kept at ${world.label(setting.place)}` : 'with nobody known'}
      />
      <ActionStatus actions={actions} look={PAPER_LOOK} />
    </div>
  )
}

// How many items a collapsed scene card has, and how many names in its draft are not recorded (" · 2 items · 1 to record"; nothing when none).
export function SceneItemCount({ projectId, outline, scene, scenes }: { projectId: string | null; outline: OutlineNode[]; scene: OutlineNode; scenes: OutlineNode[] }) {
  const { world, here, setting } = useSceneItems(projectId, outline, scene, scenes)
  const chapterId = nearestOfKind(outline, scene.id, 'chapter')?.id ?? null
  const bodies = useChapterTexts(world.items.length > 0 ? projectId : null, chapterId)
  const keys = useMemo(() => nameKeys(world.items), [world.items])
  const toRecord = bodies && chapterId ? spottedIn(world.items, world.points, [setting], textsByScene(outline, chapterId, bodies), keys).length : 0
  if (!projectId) return null
  return <>{here.length > 0 ? ` · ${itemCount(here.length)}` : ''}{toRecord > 0 ? ` · ${toRecord} to record` : ''}</>
}

// A list of items with who has them (or another line), each opening the item; each with its picture as it is there (`at`: the point of the story it is seen at).
export function ItemRows({ rows, who, onOpen, points, at }: { rows: ItemHere[]; who: (row: ItemHere) => string; onOpen: (id: string) => void; points: StoryPoint[]; at: (row: ItemHere) => string | null }) {
  return (
    <ul className="itemNearList">
      {rows.map(r => (
        <li key={r.item.id}>
          <button type="button" className="itemNearOpen" aria-label={`Open ${r.item.name}`} title={`Open ${r.item.name} in Items`} onClick={() => onOpen(r.item.id)}>
            <ItemPicture {...lookAt(r.item, points, at(r))} size={20} />
            <span className="itemNearName">{r.item.name}{r.amount !== null ? ` · ${r.amount.toLocaleString()}` : ''}</span>
            <span className="itemNearWho">{who(r)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
