import type { MapLevel, PlotNode, ProjectSettings } from '../../../api/types'
import { MAP_LEVELS, levelDef, levelName } from './maps/mapLevels'

// Setting as a tree of places (ST3, docs/requirements/setting-timeline-v1.md): the Setting element holds places (PlotNode kind 'place'), each at a
// map level (dimensional down to interior) with a map of its own; a place's parent is a shallower place, or none for a top one (under the
// element). The backend (storage/setting_places.py) keeps every place with a map, and its outline on its parent's map.

// A node that holds plotpoints and takes the assign square: a plotline, or a place (a place is the Setting element's plotline, with places in it).
export const isLine = (n: { kind: PlotNode['kind'] }): boolean => n.kind === 'plotline' || n.kind === 'place'
export const isPlace = (n: { kind: PlotNode['kind'] } | undefined | null): boolean => n?.kind === 'place'

// The hue each level starts a new place with (the backend's SETTING_LEVEL_HUES): the largest cool, the smallest warm.
export const SETTING_LEVEL_HUES: Record<MapLevel, number> = {
  dimensional: 280, intergalactic: 250, galactic: 225, planetary: 200, continental: 170,
  national: 140, regional: 110, local: 75, architectural: 40, interior: 10,
}

// A level's hue in a project (its own, or the default).
export const settingLevelHue = (settings: Pick<ProjectSettings, 'settingLevelHues'> | null | undefined, level: MapLevel): number =>
  settings?.settingLevelHues?.[level] ?? SETTING_LEVEL_HUES[level]

// R0 FX3, from the world down (docs/requirements/characters-maps-items.md). A new project starts with five levels (the backend's
// NEW_PROJECT_SETTING_LEVELS): a world, a region, a town, a building and a room; the other five are switched on at the Setting element.
export const NEW_PROJECT_LEVELS: MapLevel[] = ['planetary', 'regional', 'local', 'architectural', 'interior']

// A level in a plain word, for where a place is made and on its card (the level's own name and what it holds are in the title beside it).
export const LEVEL_PLAIN: Record<MapLevel, string> = {
  dimensional: 'Universe', intergalactic: 'Star cluster', galactic: 'Star system', planetary: 'World', continental: 'Continent',
  national: 'Nation', regional: 'Region', local: 'Town', architectural: 'Building', interior: 'Room',
}
export const levelPlain = (level: MapLevel | null | undefined): string => LEVEL_PLAIN[level ?? 'local']
export const levelSays = (level: MapLevel): string => `${levelName(level)}: ${levelDef(level).holds.toLowerCase()}`

// The level a project's world is at: a planet when that level is in use, else the largest level in use.
export const worldLevel = (inUse: MapLevel[]): MapLevel => (inUse.includes('planetary') ? 'planetary' : inUse[0] ?? 'planetary')

// A project's world: its first place at the top of Setting. A place made with nothing chosen goes inside it.
export const worldOf = (nodes: readonly PlotNode[]): PlotNode | undefined =>
  nodes.filter(n => n.kind === 'place' && !n.parentId).sort((a, b) => a.order - b.order)[0]

// The levels in use in a project, largest first (none set: every level).
export function levelsInUse(settings: Pick<ProjectSettings, 'settingLevels'> | null | undefined): MapLevel[] {
  const chosen = new Set(settings?.settingLevels ?? [])
  const out = MAP_LEVELS.filter(l => chosen.has(l))
  return out.length ? out : [...MAP_LEVELS]
}

// The levels a new place can be at under `parent` (none: at the top), of those in use: every level deeper than the parent's. A parent at the
// deepest level in use offers the levels deeper than it even when they are switched off (a room inside the interior is still somewhere).
export function levelsUnder(parent: PlotNode | null | undefined, inUse: MapLevel[]): MapLevel[] {
  if (!parent || parent.kind !== 'place') return inUse
  const at = MAP_LEVELS.indexOf(parent.level ?? 'local')
  const deeper = inUse.filter(l => MAP_LEVELS.indexOf(l) > at)
  return deeper.length ? deeper : MAP_LEVELS.slice(at + 1)
}

// The level a new place starts at under `parent`: the next one down that is in use. At the top of Setting it is a world (not the largest level
// there is: with every level in use that made a town a map of stars, R0 FX3).
export const firstLevelUnder = (parent: PlotNode | null | undefined, inUse: MapLevel[]): MapLevel =>
  (!parent || parent.kind !== 'place' ? worldLevel(inUse) : levelsUnder(parent, inUse)[0] ?? 'interior')

// The levels the places of a plot are at (a level with a place stays in use).
export const levelsHeld = (nodes: readonly PlotNode[]): Set<MapLevel> =>
  new Set(nodes.filter(n => n.kind === 'place' && n.level).map(n => n.level as MapLevel))

// A place's level, as shown beside it: in its plain word (R0 FX3), as on the line a place is added in and on its card. The level's own name
// (Planetary, Local) is what the map editor and the Setting element's levels say; `placeLevelSays` gives it for a title.
export const placeLevelName = (n: PlotNode): string => levelPlain(n.level)
export const placeLevelSays = (n: PlotNode): string => levelSays(n.level ?? 'local')

// The places of a plot, and the ones under a place (or at the top).
export const settingPlaces = (nodes: readonly PlotNode[]): PlotNode[] => nodes.filter(n => n.kind === 'place')
export const placesUnder = (nodes: readonly PlotNode[], parentId: string | null): PlotNode[] =>
  nodes.filter(n => n.kind === 'place' && n.parentId === parentId).sort((a, b) => a.order - b.order)

// The hue a place shows: its own, else its parent place's (it inherits), else its level's (a top place with none of its own).
export function shownPlaceHue(node: PlotNode, byId: Map<string, PlotNode>): number {
  for (let at: PlotNode | undefined = node, guard = 0; at && at.kind === 'place' && guard < 16; guard += 1) {
    if (at.hue != null) return at.hue
    const parent: PlotNode | undefined = at.parentId ? byId.get(at.parentId) : undefined
    if (!parent || parent.kind !== 'place') return SETTING_LEVEL_HUES[at.level ?? 'local']
    at = parent
  }
  return SETTING_LEVEL_HUES[node.level ?? 'local']
}

// A place and the places above it, top first.
export function placeChain(node: PlotNode, byId: Map<string, PlotNode>): PlotNode[] {
  const out: PlotNode[] = []
  for (let at: PlotNode | undefined = node, guard = 0; at && guard < 16; guard += 1) {
    if (at.kind === 'place') out.unshift(at)
    else if (at.kind !== 'plotpoint') break
    at = at.parentId ? byId.get(at.parentId) : undefined
  }
  return out
}
