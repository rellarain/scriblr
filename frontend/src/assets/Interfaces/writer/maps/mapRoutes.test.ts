import { describe, expect, it } from 'vitest'
import type { MapShape, MapShapePoint } from '../../../../api/types'
import { asRoute, placeAtPoint, routeLength, routeStops, routeTimes, speedsOf, toggleMode } from './mapRoutes'

const pt = (x: number, y: number): MapShapePoint => ({ x, y, smooth: false, hx: null, hy: null })
const area = (id: string, name: string, x: number, y: number): MapShape => ({
  id, layerId: 'shapes', type: 'region', points: [pt(x, y), pt(x + 2, y), pt(x + 2, y + 2), pt(x, y + 2)], style: 'solid', color: null, width: 0.25, fill: null, opacity: 0.4, pattern: 'solid', name,
})
const line = (points: MapShapePoint[]): MapShape => ({ id: 'r', layerId: 'shapes', type: 'line', points, style: 'dashed', color: null, width: 0.2, fill: null, opacity: 1, pattern: 'solid' })
const PORT = area('port', 'Port Veyra', 0, 0), MILL = area('mill', 'Millford', 10, 0)

describe('routes and travel (M4)', () => {
  it('goes so far a day each way: on foot the map\'s day of travel, the others their own or about so many times it', () => {
    expect(speedsOf({ pace: 30 })).toEqual({ foot: 30, cart: 40, horse: 60, ship: 120 })
    expect(speedsOf({ pace: 30, travel: { cart: 35, ship: null } })).toMatchObject({ cart: 35, ship: 120 })
    expect(speedsOf({ pace: null })).toEqual({ foot: null, cart: null, horse: null, ship: null })
    expect(speedsOf({ pace: null, travel: { horse: 50 } }).horse).toBe(50)
  })

  it('measures a route along its line, and says how long it takes each way it can go', () => {
    const r = { ...line([pt(1, 1), pt(4, 1), pt(4, 5)]), route: { start: 'port', end: 'mill', modes: ['foot' as const, 'horse' as const] } }
    expect(routeLength(r, 10)).toBeCloseTo(70)
    const times = routeTimes(r, { pace: 35, cellSize: 10 })
    expect(times.map(t => [t.mode, t.on, t.text])).toEqual([['foot', true, '2 days'], ['cart', false, 'not this way'], ['horse', true, '1 day'], ['ship', false, 'not by water']])
    expect(routeTimes(r, { pace: null, cellSize: 10 })[0].text).toBe('no day’s travel set')
    expect(routeStops(r)).toEqual([[1, 1], [4, 1], [4, 5]])
  })

  it('makes a line a route from the place at its first point to the place at its last, by land, named for its ends', () => {
    const shapes = [PORT, MILL]
    expect(placeAtPoint({ shapes }, 1, 1)?.id).toBe('port')
    expect(placeAtPoint({ shapes }, 6, 6)).toBeNull()
    const r = asRoute({ shapes }, line([pt(1, 1), pt(6, 1), pt(11, 1)]))
    expect(r).toMatchObject({ name: 'Port Veyra to Millford', route: { start: 'port', end: 'mill', modes: ['foot', 'cart', 'horse'] } })
    expect(asRoute({ shapes }, line([pt(1, 1), pt(6, 6)]))).toMatchObject({ name: 'From Port Veyra', route: { start: 'port', end: '' } })
    expect(asRoute({ shapes: [] }, line([pt(1, 1), pt(6, 6)])).name).toBe('A route')
  })

  it('turns a way of travel on or off, in the order of the ways, keeping one', () => {
    const route = { start: '', end: '', modes: ['foot' as const] }
    expect(toggleMode(route, 'ship').modes).toEqual(['foot', 'ship'])
    expect(toggleMode({ ...route, modes: ['ship'] }, 'foot').modes).toEqual(['foot', 'ship'])
    expect(toggleMode(route, 'foot')).toBe(route)
  })
})
