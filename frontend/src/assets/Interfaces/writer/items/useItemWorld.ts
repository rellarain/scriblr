import { useCallback } from 'react'
import type { CharacterDoc, ItemDoc, OutlineNode } from '../../../../api/types'
import { taggedOn, useCast } from '../characters/castStore'
import { storyPoints, type StoryPoint } from '../characters/story'
import { usePlaces } from '../maps/placesStore'
import { inheritedSceneValues } from '../outlineTree'
import type { SceneSetting } from './itemModel'
import { useItemStore } from './itemStore'

// What the lists of items near writing (a scene in the Outline, the Draft's Items tile, a place on a map) read: the library, the points of the story, the names of holders,
// and what a scene is to its items (its point, the characters tagged in it, its place: its own Location, else the one it takes from the scenes before it).

// The points of an outline, worked out once for each outline (every scene card asks).
const pointsCache = new WeakMap<OutlineNode[], StoryPoint[]>()
export function pointsOf(outline: OutlineNode[]): StoryPoint[] {
  let points = pointsCache.get(outline)
  if (!points) { points = storyPoints(outline); pointsCache.set(outline, points) }
  return points
}

export interface ItemWorld {
  items: ItemDoc[]
  ready: boolean
  points: StoryPoint[]
  // The project's characters.
  cast: CharacterDoc[]
  // A holder ref in words: a character's name, a place's name, an item's name (or that it is gone).
  label: (ref: string) => string
  // What a scene is to its items, given the scenes of its chapter in order.
  settingOf: (scene: OutlineNode, scenes: OutlineNode[]) => SceneSetting
}

export function useItemWorld(projectId: string | null, outline: OutlineNode[]): ItemWorld {
  const { items, ready } = useItemStore(projectId)
  const { cast } = useCast(projectId)
  const { byKey } = usePlaces(projectId)
  const points = pointsOf(outline)
  const label = useCallback((ref: string): string => {
    if (ref.startsWith('char:')) return cast.find(c => `char:${c.id}` === ref)?.name ?? 'A character who is gone'
    if (ref.startsWith('item:')) return items.find(i => `item:${i.id}` === ref)?.name ?? 'An item that is gone'
    return byKey.get(ref.slice(6))?.name ?? 'A place that is gone'
  }, [cast, items, byKey])
  const settingOf = useCallback((scene: OutlineNode, scenes: OutlineNode[]): SceneSetting => {
    const own = scene.location?.trim() ?? ''
    const location = own || (inheritedSceneValues(scenes, scenes.findIndex(s => s.id === scene.id)).location ?? '').trim()
    return { pointId: scene.id, cast: taggedOn(cast, scene.id).map(c => `char:${c.id}`), place: byKey.has(location) ? `place:${location}` : null }
  }, [cast, byKey])
  return { items, ready, points, cast, label, settingOf }
}
