import type { MapShape, MapShapePoint, MapSummary } from '../../../../api/types'
import { levelDef } from './mapLevels'
import type { MapDraft } from './mapModel'
import type { Rect } from './mapShapes'

// Ways between maps (ST6): stairs and hatches on a building's floors, and entrances between a map and the map below it (its underground), each a shape
// on the map (a region with the kind `way:<what>`) that leads to another map (`mapIds[0]`): stairs to the floor above, a hatch to the floor below, an
// entrance down to the underground or back up to the surface. A click on one (Scrollable) or a double-click (Editable) opens where it leads.

export type MapWay = 'stairs' | 'hatch' | 'entrance'
export const WAYS: Array<{ id: MapWay; name: string; title: string }> = [
  { id: 'stairs', name: 'Stairs', title: 'Stairs: they lead to the floor above (or another map, chosen once placed)' },
  { id: 'hatch', name: 'Hatch', title: 'A hatch or a trapdoor: it leads to the floor below (or another map)' },
  { id: 'entrance', name: 'Entrance', title: 'An entrance: it leads down to the map below (the underground), or back up to the surface' },
]
export const wayOf = (s: Pick<MapShape, 'kind' | 'type'>): MapWay | null => {
  if (s.type === 'line' || !s.kind?.startsWith('way:')) return null
  const w = s.kind.slice(4)
  return w === 'stairs' || w === 'hatch' || w === 'entrance' ? w : null
}
// The ways a map offers: stairs and hatches on a building's plan, entrances on land and in buildings (none in space).
export function waysOn(level: MapDraft['level']): MapWay[] {
  const drawn = levelDef(level).drawn
  return drawn === 'materials' ? ['stairs', 'hatch', 'entrance'] : drawn === 'biomes' ? ['entrance'] : []
}

// The size a way is placed at with a click (cells): a flight of stairs two by three, a hatch one square, an entrance two.
export const WAY_SIZE: Record<MapWay, [number, number]> = { stairs: [2, 3], hatch: [1, 1], entrance: [2, 2] }
export const WAY_FILL: Record<MapWay, string> = { stairs: '#b9ad98', hatch: '#7a5634', entrance: '#2b2622' }

const corner = (x: number, y: number): MapShapePoint => ({ x, y, smooth: false, hx: null, hy: null })
const curve = (x: number, y: number): MapShapePoint => ({ x, y, smooth: true, hx: null, hy: null })
const r3 = (n: number) => Math.round(n * 1000) / 1000

// A way's outline in a box: stairs and a hatch are the box (a hatch square), an entrance a mouth rounded at the top.
export function wayPoints(way: MapWay, box: Rect): MapShapePoint[] {
  let { x0, y0, x1, y1 } = box
  if (way === 'hatch') {
    const s = Math.min(x1 - x0, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
    x0 = cx - s / 2; x1 = cx + s / 2; y0 = cy - s / 2; y1 = cy + s / 2
  }
  if (way === 'entrance') {
    const mx = (x0 + x1) / 2, my = y0 + (y1 - y0) * 0.45
    return [corner(r3(x0), r3(y1)), corner(r3(x0), r3(my)), curve(r3(mx), r3(y0)), corner(r3(x1), r3(my)), corner(r3(x1), r3(y1))]
  }
  return [corner(r3(x0), r3(y0)), corner(r3(x1), r3(y0)), corner(r3(x1), r3(y1)), corner(r3(x0), r3(y1))]
}

type Row = Pick<MapSummary, 'id' | 'parentId' | 'level'> & { floor?: MapSummary['floor']; versionOf?: string | null }
// Where a new way leads: stairs to the floor above this one, a hatch to the floor below (a building's plan counts as its ground floor), an entrance to
// the map below this one or, on the map below, back up to the surface. None when there is no such map yet.
export function defaultWayTarget(maps: Row[], mapId: string, way: MapWay): string | null {
  const here = maps.find(m => m.id === mapId)
  if (!here) return null
  if (way === 'entrance') {
    if (here.floor && here.floor.order < 0 && here.parentId) return here.parentId
    return maps.find(m => m.parentId === here.id && m.floor && m.floor.order < 0 && !m.versionOf)?.id ?? null
  }
  const stackId = here.floor && here.parentId ? here.parentId : here.id
  const order = here.floor ? here.floor.order : 0
  const want = way === 'stairs' ? order + 1 : order - 1
  const floors = maps.filter(m => m.parentId === stackId && m.floor && !m.versionOf)
  return floors.find(m => m.floor!.order === want)?.id ?? (want === 0 && here.floor ? stackId : null)
}
