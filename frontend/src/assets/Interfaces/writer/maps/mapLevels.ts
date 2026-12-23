import type { MapBiomeGroup, MapLevel, MapUnits } from '../../../../api/types'

// The levels of a map, from the largest to the smallest, and what a new map of each starts with (the backend's MAP_LEVEL_DEFAULTS holds the same table).
// Heights are in metres here; an imperial map keeps feet.

export interface LevelDef {
  id: MapLevel
  name: string
  // What a map of this level holds, in a few words (shown under the level select).
  holds: string
  // How the land is drawn: biomes (land and water), materials (floors) or space.
  drawn: 'biomes' | 'materials' | 'space'
  base: string
  baseHeight: number
  // The height that reads lightest (the same depth reads darkest), in metres; 0 = not shaded by height.
  heightRange: number
  metric: { cell: number; unit: string }
  imperial: { cell: number; unit: string }
  // The size a new map of this level is made at (the smallest of its range, ST4), and the squares a side (its longer side) it is offered: a map made
  // before keeps its size, and none is made larger than the map it is inside.
  size: { width: number; height: number }
  range: { min: number; max: number }
}

export const LEVELS: LevelDef[] = [
  { id: 'dimensional', name: 'Dimensional', holds: 'A dimension or universe and its galaxies', drawn: 'space', base: 'space', baseHeight: 0, heightRange: 0, metric: { cell: 5, unit: 'ly' }, imperial: { cell: 5, unit: 'ly' }, size: { width: 1200, height: 1200 }, range: { min: 1200, max: 2400 } },
  { id: 'intergalactic', name: 'Intergalactic', holds: 'Several star systems', drawn: 'space', base: 'space', baseHeight: 0, heightRange: 0, metric: { cell: 0.05, unit: 'ly' }, imperial: { cell: 0.05, unit: 'ly' }, size: { width: 1200, height: 1200 }, range: { min: 1200, max: 2400 } },
  { id: 'galactic', name: 'Galactic', holds: 'One star system and its planets', drawn: 'space', base: 'space', baseHeight: 0, heightRange: 0, metric: { cell: 0.005, unit: 'AU' }, imperial: { cell: 0.005, unit: 'AU' }, size: { width: 1200, height: 1200 }, range: { min: 1200, max: 2400 } },
  { id: 'planetary', name: 'Planetary', holds: 'One planet and its continents', drawn: 'biomes', base: 'saltwater', baseHeight: -3000, heightRange: 8000, metric: { cell: 10, unit: 'km' }, imperial: { cell: 6, unit: 'mi' }, size: { width: 1200, height: 600 }, range: { min: 1200, max: 2400 } },
  { id: 'continental', name: 'Continental', holds: 'One land mass and its nations', drawn: 'biomes', base: 'saltwater', baseHeight: -200, heightRange: 6000, metric: { cell: 2, unit: 'km' }, imperial: { cell: 1, unit: 'mi' }, size: { width: 800, height: 600 }, range: { min: 800, max: 1200 } },
  { id: 'national', name: 'National', holds: 'A nation and its states, provinces or regions', drawn: 'biomes', base: 'plain', baseHeight: 0, heightRange: 4000, metric: { cell: 0.8, unit: 'km' }, imperial: { cell: 0.5, unit: 'mi' }, size: { width: 800, height: 600 }, range: { min: 800, max: 1200 } },
  { id: 'regional', name: 'Regional', holds: 'One state or region: its biomes and municipalities', drawn: 'biomes', base: 'plain', baseHeight: 0, heightRange: 2000, metric: { cell: 300, unit: 'm' }, imperial: { cell: 800, unit: 'ft' }, size: { width: 400, height: 300 }, range: { min: 400, max: 800 } },
  { id: 'local', name: 'Local', holds: 'One biome or municipality and its buildings', drawn: 'biomes', base: 'plain', baseHeight: 0, heightRange: 300, metric: { cell: 2, unit: 'm' }, imperial: { cell: 5, unit: 'ft' }, size: { width: 400, height: 300 }, range: { min: 400, max: 800 } },
  { id: 'architectural', name: 'Architectural', holds: 'One building: its floors and rooms', drawn: 'materials', base: 'outside', baseHeight: 0, heightRange: 0, metric: { cell: 1, unit: 'm' }, imperial: { cell: 3, unit: 'ft' }, size: { width: 100, height: 75 }, range: { min: 1, max: 400 } },
  { id: 'interior', name: 'Interior', holds: 'One room', drawn: 'materials', base: 'wood', baseHeight: 0, heightRange: 0, metric: { cell: 0.5, unit: 'm' }, imperial: { cell: 1, unit: 'ft' }, size: { width: 60, height: 45 }, range: { min: 1, max: 400 } },
]

export const MAP_LEVELS: MapLevel[] = LEVELS.map(l => l.id)

// The levels whose maps have a Nations view (borders of nations, states and municipalities filled in their own colours).
export const POLITICAL_LEVELS: MapLevel[] = ['planetary', 'continental', 'national', 'regional']

export const levelDef = (id: MapLevel | null | undefined): LevelDef => LEVELS.find(l => l.id === id) ?? (LEVELS.find(l => l.id === 'planetary') as LevelDef)
export const levelName = (id: MapLevel | null | undefined): string => levelDef(id).name

// The levels below a level (a place's map can be any of them), and the next one down (what it is by default). The last level has none below it.
export function levelsBelow(id: MapLevel): MapLevel[] {
  const at = MAP_LEVELS.indexOf(id)
  return MAP_LEVELS.slice(at + 1)
}
export function nextLevelDown(id: MapLevel): MapLevel {
  return levelsBelow(id)[0] ?? id
}

// The groups of biomes a level offers when a biome names no levels of its own (the backend's BIOME_GROUP_LEVELS).
export const GROUP_LEVELS: Record<MapBiomeGroup, MapLevel[]> = {
  land: ['planetary', 'continental', 'national', 'regional', 'local'],
  water: ['planetary', 'continental', 'national', 'regional', 'local'],
  material: ['architectural', 'interior'],
  space: ['dimensional', 'intergalactic', 'galactic'],
  planet: ['galactic'],
  star: ['intergalactic', 'galactic'],
}

export const FEET_PER_METRE = 1 / 0.3048

// What a new map of a level starts with in a unit system (custom maps take metric numbers with their own unit chosen later).
export function defaultsFor(id: MapLevel, units: MapUnits) {
  const def = levelDef(id)
  const imperial = units === 'imperial'
  const scale = imperial ? def.imperial : def.metric
  return {
    cellSize: scale.cell,
    unit: scale.unit,
    base: { biome: def.base, height: Math.round(def.baseHeight * (imperial ? FEET_PER_METRE : 1)) },
    width: def.size.width,
    height: def.size.height,
  }
}

// The height range of a map (in its height unit): the level's default (M2 lets a map set its own).
export function heightRangeOf(id: MapLevel, units: MapUnits): number {
  return levelDef(id).heightRange * (units === 'imperial' ? FEET_PER_METRE : 1)
}

// A map's size held to a number of squares a side (its longer side at most `cap`, its shape kept): a map is never larger than the map it is inside (ST4;
// the backend's held_to).
export function heldTo(width: number, height: number, cap: number): { width: number; height: number } {
  const longer = Math.max(width, height)
  if (longer <= cap) return { width, height }
  const k = cap / longer
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) }
}

// The sizes a new map of a level is offered (ST4): the level's own size, the largest of its range and one between, at the level's shape, each held to
// the map it is inside (`cap`, its longer side). Sizes that come out the same once held are offered once.
export function levelSizes(id: MapLevel, cap: number = Infinity): { name: string; width: number; height: number }[] {
  const def = levelDef(id)
  const longer = Math.max(def.size.width, def.size.height)
  const ratio = def.size.height / def.size.width
  const sides = [longer, Math.round((longer + def.range.max) / 2), def.range.max]
  const names = ['Small', 'Medium', 'Large']
  const out: { name: string; width: number; height: number }[] = []
  sides.forEach((side, i) => {
    const raw = ratio <= 1 ? { width: side, height: Math.max(1, Math.round(side * ratio)) } : { width: Math.max(1, Math.round(side / ratio)), height: side }
    const held = heldTo(raw.width, raw.height, cap)
    if (!out.some(s => s.width === held.width && s.height === held.height)) out.push({ name: names[i], ...held })
  })
  return out
}

// The most squares a side a map may have: the longer side of the map it is inside, else MAP_MAX_SIDE (2400).
export function sideCap(parent: { width: number; height: number } | null | undefined, max: number): number {
  return parent ? Math.min(max, Math.max(parent.width, parent.height)) : max
}
