import type { MapRoute, MapShape, MapTravel, MapTravelMode } from '../../../../api/types'
import { flatten, hitShape } from './mapShapes'
import { isPlace } from './mapItems'
import type { MapDraft } from './mapModel'
import { travelTime } from './mapView'

// Routes and travel (M4): a route is a line between two places of a map (it keeps the places it runs from and to, and the ways it can be travelled), and
// how long it takes is its length at a day's travel of each way: on foot (the map's own day's travel), by cart, on horseback and by ship. A way the map
// has no day's travel for is about so many times a walker's. Pure, so the panel and the tests read it the same way.

export const TRAVEL_MODES: Array<{ id: MapTravelMode; name: string; short: string; times: number }> = [
  { id: 'foot', name: 'On foot', short: 'on foot', times: 1 },
  { id: 'cart', name: 'By cart', short: 'by cart', times: 4 / 3 },
  { id: 'horse', name: 'On horseback', short: 'on horseback', times: 2 },
  { id: 'ship', name: 'By ship', short: 'by ship', times: 4 },
]
// A new route goes by land.
export const LAND_MODES: MapTravelMode[] = ['foot', 'cart', 'horse']

// How far each way goes in a day, in the map's unit (none when the map has no day's travel on foot and none of its own for that way).
export function speedsOf(draft: Pick<MapDraft, 'pace'> & { travel?: MapTravel | null }): Record<MapTravelMode, number | null> {
  const foot = draft.pace && draft.pace > 0 ? draft.pace : null
  const own = draft.travel ?? {}
  const of = (m: (typeof TRAVEL_MODES)[number]) => (m.id === 'foot' ? foot : own[m.id as Exclude<MapTravelMode, 'foot'>] ?? (foot !== null ? Math.round(foot * m.times * 10) / 10 : null))
  return Object.fromEntries(TRAVEL_MODES.map(m => [m.id, of(m)])) as Record<MapTravelMode, number | null>
}

// A line's length along its curve, in the map's unit.
export function routeLength(shape: Pick<MapShape, 'type' | 'points'>, cellSize: number): number {
  const pts = flatten(shape)
  let total = 0
  for (let i = 1; i < pts.length; i += 1) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  return total * cellSize
}

// How long a route takes each way it can be travelled ("1.5 days"), or why not: not that way, or no day's travel to go by.
export function routeTimes(shape: MapShape, draft: Pick<MapDraft, 'pace' | 'cellSize'> & { travel?: MapTravel | null }): Array<{ mode: MapTravelMode; name: string; text: string; on: boolean }> {
  const length = routeLength(shape, draft.cellSize)
  const speeds = speedsOf(draft)
  const modes = shape.route?.modes ?? LAND_MODES
  return TRAVEL_MODES.map(m => {
    const on = modes.includes(m.id)
    const speed = speeds[m.id]
    const text = !on ? (m.id === 'ship' ? 'not by water' : 'not this way') : speed === null ? 'no day’s travel set' : travelTime(length, speed)
    return { mode: m.id, name: m.name, text, on }
  })
}

export const isRoute = (s: Pick<MapShape, 'type' | 'route'>): boolean => s.type === 'line' && !!s.route
export const routesOf = (draft: Pick<MapDraft, 'shapes'>): MapShape[] => draft.shapes.filter(isRoute)

// The place at a point of the map (the topmost named marker, region or area there), for the ends of a route.
export function placeAtPoint(draft: Pick<MapDraft, 'shapes'>, x: number, y: number): MapShape | null {
  for (let i = draft.shapes.length - 1; i >= 0; i -= 1) {
    const s = draft.shapes[i]
    if (isPlace(s) && hitShape(s, x, y, 0.5)) return s
  }
  return null
}

// A line made a route: from the place at its first point to the place at its last (none where there is no place), by land, named for its ends.
export function asRoute(draft: Pick<MapDraft, 'shapes'>, line: MapShape): MapShape {
  const first = line.points[0], last = line.points[line.points.length - 1]
  const from = first ? placeAtPoint(draft, first.x, first.y) : null
  const to = last ? placeAtPoint(draft, last.x, last.y) : null
  const route: MapRoute = { start: from?.id ?? '', end: to?.id ?? '', modes: [...LAND_MODES] }
  const name = from && to ? `${from.name} to ${to.name}` : from ? `From ${from.name}` : to ? `To ${to.name}` : 'A route'
  return { ...line, route, name: (line.name || name).slice(0, 80) }
}
// A way to travel a route turned on or off (a route keeps one).
export function toggleMode(route: MapRoute, mode: MapTravelMode): MapRoute {
  const has = route.modes.includes(mode)
  if (has && route.modes.length === 1) return route
  const modes = has ? route.modes.filter(m => m !== mode) : TRAVEL_MODES.map(m => m.id).filter(m => m === mode || route.modes.includes(m))
  return { ...route, modes }
}
// The cells a journey stops at to follow a route: its first point, its corners and its last point.
export const routeStops = (shape: Pick<MapShape, 'points'>): Array<[number, number]> => shape.points.map(p => [p.x, p.y])
