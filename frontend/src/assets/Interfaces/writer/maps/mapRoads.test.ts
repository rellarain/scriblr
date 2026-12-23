import { describe, expect, it } from 'vitest'
import type { MapShape } from '../../../../api/types'
import { crossingsOf, isRoad, roadOf, roadsMet, setCrossing, withSurface } from './mapRoads'

const pt = (x: number, y: number, extra: object = {}) => ({ x, y, smooth: false, hx: null, hy: null, ...extra })
const line = (id: string, points: Array<ReturnType<typeof pt>>, over: Partial<MapShape> = {}): MapShape => ({
  id, layerId: 'shapes', type: 'line', points, style: 'road', color: '#6b4a2b', width: 0.3, fill: null, opacity: 1, pattern: 'solid', ...over,
})
const river = (id: string, points: Array<ReturnType<typeof pt>>, name = ''): MapShape =>
  line(id, points, { style: 'solid', color: '#3b6ea5', river: { source: 0.2, mouth: 1 }, width: 1, name })

describe('what is a road (ST7)', () => {
  it('is a line with a road part, or one in the road style or dotted (a trail) drawn before', () => {
    expect(isRoad(line('a', [pt(0, 0), pt(1, 1)]))).toBe(true)
    expect(roadOf(line('a', [pt(0, 0), pt(1, 1)]))).toEqual({ surface: 'paved' })
    expect(roadOf(line('t', [pt(0, 0), pt(1, 1)], { style: 'dotted' }))).toEqual({ surface: 'trail' })
    expect(isRoad(line('b', [pt(0, 0), pt(1, 1)], { style: 'dashed' }))).toBe(false)
    expect(isRoad(river('r', [pt(0, 0), pt(1, 1)]))).toBe(false)
  })
  it('is drawn dotted as a trail and between two edges otherwise', () => {
    const trail = withSurface(line('a', [pt(0, 0), pt(1, 1)]), 'trail')
    expect([trail.style, trail.road?.surface]).toEqual(['dotted', 'trail'])
    const cobbles = withSurface(trail, 'cobbled')
    expect([cobbles.style, cobbles.road?.surface]).toEqual(['road', 'cobbled'])
  })
})

describe('crossings', () => {
  const tarrow = river('rv', [pt(0, 5), pt(20, 5)], 'The Tarrow')
  // A road over the river and back again.
  const road = line('rd', [pt(2, 0), pt(4, 10), pt(8, 0)], { name: 'Moor track' })
  it('are found along the road, in order, each a bridge until made something else', () => {
    const all = crossingsOf([road], [tarrow])
    expect(all.map(c => [c.n, Math.round(c.x * 10) / 10, c.y, c.kind])).toEqual([[0, 3, 5, 'bridge'], [1, 6, 5, 'bridge']])
    // The river is wider downstream: about 0.32 cells at 3 of 20 along, 0.44 at 6.
    expect(all[0].width).toBeCloseTo(0.32, 2)
    expect(all[1].width).toBeCloseTo(0.44, 2)
    const ford = setCrossing(road, 'rv', 1, 'ford')
    expect(ford.road?.crossings).toEqual([{ river: 'rv', n: 1, kind: 'ford' }])
    expect(crossingsOf([ford], [tarrow]).map(c => c.kind)).toEqual(['bridge', 'ford'])
    // Back to a bridge: nothing is kept for it.
    expect(setCrossing(ford, 'rv', 1, 'bridge').road?.crossings).toEqual([])
  })
  it('are none where the road keeps off the river', () => {
    expect(crossingsOf([line('far', [pt(0, 0), pt(10, 1)])], [tarrow])).toEqual([])
  })
})

describe('junctions', () => {
  it('are the roads a road shares a welded point with', () => {
    const a = line('a', [pt(0, 0), pt(5, 5, { weld: 'j1' })], { name: 'King\u2019s Road' })
    const b = line('b', [pt(5, 5, { weld: 'j1' }), pt(9, 2)])
    const c = line('c', [pt(1, 1), pt(2, 2)])
    expect(roadsMet([a, b, c], b).map(s => s.id)).toEqual(['a'])
    expect(roadsMet([a, b, c], c)).toEqual([])
  })
})
