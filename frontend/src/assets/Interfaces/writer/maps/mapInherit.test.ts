import { describe, expect, it } from 'vitest'
import type { MapDoc, MapShape } from '../../../../api/types'
import { drawnAlike, inheritFrom, outlineOnParent, pointHere, refineLine, takesLine, upId, withGround } from './mapInherit'

// ST5: what a place's map takes from the map above. The map above is 40 cells square; the place's outline on it runs from (10, 10) to (20, 20), and the
// place's own map, 100 cells square, is pinned there: one of its cells is a tenth of one above.
const pt = (x: number, y: number) => ({ x, y, smooth: false, hx: null, hy: null })
const shape = (id: string, over: Partial<MapShape> = {}): MapShape => ({
  id, layerId: 'shapes', type: 'region', points: [pt(0, 0), pt(4, 0), pt(4, 4)], style: 'solid', color: null, width: 0.2, fill: null, opacity: 1, pattern: 'solid', ...over,
})
const layers = (): MapDoc['layers'] => [
  { id: 'terrain', name: 'Biomes', kind: 'terrain', visible: true, locked: false },
  { id: 'shapes', name: 'Regions and lines', kind: 'shapes', visible: true, locked: false },
]
const doc = (id: string, over: Partial<MapDoc> = {}): MapDoc => ({
  schemaVersion: 2, id, title: id, level: 'national', mapFormat: 2, base: { biome: 'plain', height: 0 }, units: 'metric',
  parentId: null, order: 0, width: 40, height: 40, cellSize: 1, unit: 'km', pace: null,
  layers: layers(), labels: [], shapes: [], scaleBar: false, compass: false, legend: false, updatedAt: 'x', ...over,
})
const square = (x0: number, y0: number, x1: number, y1: number) => [pt(x0, y0), pt(x1, y0), pt(x1, y1), pt(x0, y1)]

const outline = shape('town', { points: square(10, 10, 20, 20), outlineOf: 'map_town', fill: '#888888' })
const parent = (shapes: MapShape[] = [], over: Partial<MapDoc> = {}) => doc('map_land', { shapes: [outline, ...shapes], base: { biome: 'forest', height: 120 }, ...over })
const child = (over: Partial<MapDoc> = {}) => doc('map_town', {
  level: 'regional', parentId: 'map_land', width: 100, height: 100, frame: { parent: 'map_land', x: 10, y: 10, scale: 0.1 }, ...over,
})

describe('which maps take from which', () => {
  it('takes only between maps drawn alike, and a building from the land', () => {
    expect(drawnAlike('national', 'regional')).toBe(true)
    expect(drawnAlike('galactic', 'intergalactic')).toBe(true)
    expect(drawnAlike('local', 'architectural')).toBe(true)
    // A planet's surface takes nothing from its star system, and land nothing from a building.
    expect(drawnAlike('galactic', 'planetary')).toBe(false)
    expect(drawnAlike('architectural', 'local')).toBe(false)
  })

  it('takes rivers, roads, trails, borders, canyons and bridges, not routes nor other lines', () => {
    const line = (over: Partial<MapShape>) => ({ type: 'line' as const, style: 'solid' as const, color: null, route: null, ...over })
    expect(takesLine(line({ color: '#3a78c2' }))).toBe(true)
    expect(takesLine(line({ style: 'road' }))).toBe(true)
    expect(takesLine(line({ style: 'dotted' }))).toBe(true)
    expect(takesLine(line({ style: 'dashed' }))).toBe(true)
    expect(takesLine(line({ style: 'canyon' }))).toBe(true)
    expect(takesLine(line({ style: 'bridge' }))).toBe(true)
    expect(takesLine(line({ color: '#222222' }))).toBe(false)
    expect(takesLine(line({ style: 'wall' }))).toBe(false)
    expect(takesLine(line({ style: 'road', route: { from: null, to: null } as never }))).toBe(false)
    expect(takesLine({ type: 'region', style: 'road', color: null, route: null })).toBe(false)
  })

  it('takes nothing when the map is not pinned on the map above, or is drawn otherwise', () => {
    expect(inheritFrom(parent(), child({ frame: null }))).toBeNull()
    expect(inheritFrom(parent(), child({ frame: { parent: 'map_other', x: 0, y: 0, scale: 1 } }))).toBeNull()
    expect(inheritFrom(parent(), child({ parentId: 'map_other' }))).toBeNull()
    expect(inheritFrom(parent([], { level: 'galactic' }), child({ level: 'planetary' }))).toBeNull()
  })
})

describe('what a place map takes', () => {
  it('brings the ground, the lines, the outline and the places beside it into its own squares', () => {
    const hill = shape('hill', { layerId: 'terrain', type: 'biome', biome: 'hills', heightMode: 'raise', height: 300, slope: 2, points: square(12, 12, 16, 16) })
    const road = shape('road', { type: 'line', style: 'road', width: 0.2, points: [pt(5, 15), pt(25, 15)] })
    const route = shape('route', { type: 'line', style: 'dashed', route: { from: null, to: null } as never, points: [pt(5, 12), pt(25, 12)] })
    const castle = shape('castle', { style: 'halo', points: square(14, 14, 15, 15) })
    const farm = shape('farm', { points: square(20, 10, 30, 20), outlineOf: 'map_farm' })
    const lake = shape('lake', { points: square(0, 0, 5, 5) })
    const inh = inheritFrom(parent([hill, road, route, castle, farm, lake]), child())!

    expect(inh.parentId).toBe('map_land')
    expect(inh.base).toEqual({ biome: 'forest', height: 120 })
    // The ground: on the place's terrain layer, a tenth of the size in squares ten times as many.
    expect(inh.ground).toHaveLength(1)
    expect(inh.ground[0]).toMatchObject({ id: 'up:hill', layerId: 'terrain', height: 300, slope: 20 })
    expect(inh.ground[0].points.map(p => [p.x, p.y])).toEqual([[20, 20], [60, 20], [60, 60], [20, 60]])
    // A road is taken (ten times as wide in these squares); a route and a marker are not.
    expect(inh.lines.map(l => l.id)).toEqual(['up:road'])
    expect(inh.lines[0].width).toBeCloseTo(2)
    expect(inh.lines[0].points.map(p => [p.x, p.y])).toEqual([[-50, 50], [150, 50]])
    // The outline is the edge of the whole map; it is not a neighbour.
    expect(inh.outline?.id).toBe('up:outline')
    expect(inh.outlineId).toBe('town')
    expect(inh.outline?.points.map(p => [p.x, p.y])).toEqual([[0, 0], [100, 0], [100, 100], [0, 100]])
    expect(inh.outline?.outlineOf).toBeNull()
    // The regions round it are neighbours; the farm is a place beside it, which opens its own map.
    expect(inh.neighbours.map(n => n.id).sort()).toEqual(['up:farm', 'up:lake'])
    expect(inh.siblings).toEqual([{ mapId: 'map_farm', shape: expect.objectContaining({ id: 'up:farm', outlineOf: null }) }])
  })

  it('leaves out a line the place has refined, and what is on a hidden layer', () => {
    const road = shape('road', { type: 'line', style: 'road', points: [pt(5, 15), pt(25, 15)] })
    const river = shape('river', { type: 'line', color: '#2f6fb0', points: [pt(15, 5), pt(15, 25)], layerId: 'hidden' })
    const above = parent([road, river], { layers: [...layers(), { id: 'hidden', name: 'Old', kind: 'shapes', visible: false, locked: false }] })
    const mine = shape('shp_1', { type: 'line', style: 'road', refines: 'road', points: [pt(0, 50), pt(100, 50)] })
    const inh = inheritFrom(above, child({ shapes: [mine] }))!
    expect(inh.lines).toEqual([])
    // The road from above is still drawn round the map, past its own squares.
    expect(inh.refined.map(l => l.id)).toEqual(['up:road'])
  })

  it('turns heights between feet and metres', () => {
    const hill = shape('hill', { layerId: 'terrain', type: 'biome', heightMode: 'raise', height: 1000, points: square(12, 12, 16, 16) })
    const inh = inheritFrom(parent([hill], { units: 'imperial', base: { biome: 'forest', height: 3280 } }), child())!
    expect(inh.ground[0].height).toBeCloseTo(304.8)
    expect(inh.base.height).toBe(1000)
  })
})

describe('using what is taken', () => {
  it('puts the ground from above under the map\'s own, and its base instead of the map\'s', () => {
    const own = shape('mine', { layerId: 'terrain', type: 'biome', biome: 'lake' })
    const inh = inheritFrom(parent([shape('hill', { layerId: 'terrain', type: 'biome', biome: 'hills', points: square(12, 12, 16, 16) })]), child())!
    const land = withGround({ base: { biome: 'plain', height: 0 }, shapes: [own] }, inh)
    expect(land.base).toEqual({ biome: 'forest', height: 120 })
    expect(land.shapes.map(s => s.id)).toEqual(['up:hill', 'mine'])
    const plain = { base: { biome: 'plain', height: 0 }, shapes: [own] }
    expect(withGround(plain, null)).toBe(plain)
  })

  it('keeps an outline reshaped here on the map above, in its squares', () => {
    const inh = inheritFrom(parent(), child())!
    const edited = { ...inh.outline!, points: square(0, 0, 50, 100) }
    const kept = outlineOnParent(edited, outline, child().frame!)
    expect(kept.id).toBe('town')
    expect(kept.outlineOf).toBe('map_town')
    expect(kept.fill).toBe('#888888')
    expect(kept.points.map(p => [p.x, p.y])).toEqual([[10, 10], [15, 10], [15, 20], [10, 20]])
  })

  it('refines a line from above: its piece inside the map, held to the edge', () => {
    const taken = shape('up:road', { type: 'line', style: 'road', width: 2, points: [pt(-80, 50), pt(-50, 50), pt(20, 50), pt(80, 50), pt(150, 50), pt(180, 50)] })
    const mine = refineLine(taken, 'shp_9', 100, 100)!
    expect(mine).toMatchObject({ id: 'shp_9', refines: 'road', style: 'road', width: 2 })
    expect(mine.points.map(p => [p.x, p.y])).toEqual([[0, 50], [20, 50], [80, 50], [100, 50]])
    expect(upId('up:road')).toBe('road')
    // A road across the whole place, both its ends outside: cut at both edges.
    const across = refineLine(shape('up:way', { type: 'line', style: 'road', points: [pt(-40, 30), pt(120, 30)] }), 'shp_2', 100, 100)!
    expect(across.points.map(p => [p.x, p.y])).toEqual([[0, 30], [100, 30]])
    expect(refineLine(shape('up:far', { type: 'line', points: [pt(-10, -10), pt(-5, -20)] }), 'shp_1', 100, 100)).toBeNull()
  })

  it('finds a point of the map above here', () => {
    expect(pointHere(child().frame!, 15, 15)).toEqual([50, 50])
  })
})
