import { useMemo } from 'react'
import type { OutlineNode } from '../../../../api/types'
import { nearestOfKind } from '../outlineTree'
import { nameKeys, spottedIn, type SceneSetting, type Spotted } from './itemModel'
import { pointsOf, useItemWorld, type ItemWorld } from './useItemWorld'

// The scenes of a chapter in book order (none: the chapter is drafted as one).
export function scenesOfChapter(outline: OutlineNode[], chapterId: string): OutlineNode[] {
  const byId = new Map(outline.map(n => [n.id, n]))
  return pointsOf(outline).filter(p => p.kind === 'scene' && nearestOfKind(outline, p.id, 'chapter')?.id === chapterId).map(p => byId.get(p.id)!).filter(Boolean)
}

// The texts of a chapter by scene: each moment's body under its scene (under the chapter when it is in no scene).
export function textsByScene(outline: OutlineNode[], chapterId: string, bodies: Record<string, string> | null): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const [momentId, body] of Object.entries(bodies ?? {})) {
    if (!body.trim()) continue
    const at = nearestOfKind(outline, momentId, 'scene')?.id ?? chapterId
    out.set(at, [...(out.get(at) ?? []), body])
  }
  return out
}

export interface ChapterSpotted {
  world: ItemWorld
  keys: Map<string, string>
  scenes: OutlineNode[]
  settings: SceneSetting[]
  spotted: Spotted[]
  // The items spotted in each scene (by its id), for the marks in the text.
  byScene: Map<string, Set<string>>
}

// The item names in a chapter's draft that no holding places in their scene (see itemModel.spottedIn), with what that needs.
export function useSpotted(projectId: string | null, outline: OutlineNode[], chapter: OutlineNode, bodies: Record<string, string> | null): ChapterSpotted {
  const world = useItemWorld(projectId, outline)
  const keys = useMemo(() => nameKeys(world.items), [world.items])
  const scenes = useMemo(() => scenesOfChapter(outline, chapter.id), [outline, chapter.id])
  const settings = scenes.length > 0 ? scenes.map(s => world.settingOf(s, scenes)) : [world.settingOf(chapter, [chapter])]
  const texts = textsByScene(outline, chapter.id, bodies)
  const spotted = spottedIn(world.items, world.points, settings, texts, keys)
  const byScene = new Map<string, Set<string>>()
  for (const s of spotted) byScene.set(s.pointId, (byScene.get(s.pointId) ?? new Set()).add(s.item.id))
  return { world, keys, scenes, settings, spotted, byScene }
}
