import { useMemo } from 'react'
import type { OutlineNode } from '../../../../api/types'
import { BagIcon } from '../../../icons'
import { itemsInScene, whoHasIt, type ItemHere } from './itemModel'
import { openItem } from './openItem'
import { useItemWorld } from './useItemWorld'
import './items.scss'

// A scene's items in the Outline: what the characters tagged in it have there (also inside what they carry), what is kept at its place, and what changes hands in it. Each
// opens the item in Project > Items. The collapsed scene card says how many (`useSceneItems`).

export function useSceneItems(projectId: string | null, outline: OutlineNode[], scene: OutlineNode, scenes: OutlineNode[]) {
  const world = useItemWorld(projectId, outline)
  const setting = world.settingOf(scene, scenes)
  const key = `${setting.cast.join(',')}|${setting.place ?? ''}`
  // The setting is new on every call; its cast and place are what matter.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const here = useMemo(() => itemsInScene(world.items, world.points, setting), [world.items, world.points, scene.id, key])
  return { world, here }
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
  const { world, here } = useSceneItems(projectId, outline, scene, scenes)
  if (!projectId || here.length === 0) return null
  return (
    <div className="itemNear" role="group" aria-label="Items in this scene">
      <h4 className="itemNearTitle"><BagIcon size={14} />Items in this scene</h4>
      <ItemRows rows={here} who={r => whoHasIt(r.item, world.items, world.points, scene.id, world.label)} onOpen={id => openItem(id, onShowProject)} />
    </div>
  )
}

// How many items a collapsed scene card has (" · 2 items"; nothing when none).
export function SceneItemCount({ projectId, outline, scene, scenes }: { projectId: string | null; outline: OutlineNode[]; scene: OutlineNode; scenes: OutlineNode[] }) {
  const { here } = useSceneItems(projectId, outline, scene, scenes)
  return projectId && here.length > 0 ? <>{` · ${itemCount(here.length)}`}</> : null
}

// A list of items with who has them (or another line), each opening the item.
export function ItemRows({ rows, who, onOpen }: { rows: ItemHere[]; who: (row: ItemHere) => string; onOpen: (id: string) => void }) {
  return (
    <ul className="itemNearList">
      {rows.map(r => (
        <li key={r.item.id}>
          <button type="button" className="itemNearOpen" aria-label={`Open ${r.item.name}`} title={`Open ${r.item.name} in Items`} onClick={() => onOpen(r.item.id)}>
            <span className="itemNearName">{r.item.name}{r.amount !== null ? ` · ${r.amount.toLocaleString()}` : ''}</span>
            <span className="itemNearWho">{who(r)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
