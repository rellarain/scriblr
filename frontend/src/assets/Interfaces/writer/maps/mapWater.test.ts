import { describe, expect, it } from 'vitest'
import type { MapShape } from '../../../../api/types'
import type { HeightGrid } from './mapHeights'
import { fillBasin, riverMask, runDownhill, waterMask } from './mapWater'
import { STARTER_BIOMES, biomeIndex } from './mapBiomes'

// A grid of heights from a function of the sample (one sample a cell).
function grid(w: number, h: number, height: (i: number, j: number) => number): HeightGrid {
  const data = new Float32Array(w * h)
  let min = Infinity, max = -Infinity
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) { const v = height(i, j); data[j * w + i] = v; min = Math.min(min, v); max = Math.max(max, v) }
  return { w, h, s: 1, data, min, max }
}
const none = (g: HeightGrid) => new Uint8Array(g.w * g.h)
const noRivers = (g: HeightGrid) => new Int32Array(g.w * g.h)

describe('a river run downhill (ST7)', () => {
  it('runs the steepest way down to the edge of the map', () => {
    // Land falling to the right, and a little to the middle row.
    const g = grid(30, 11, (i, j) => 400 - i * 10 + Math.abs(j - 5) * 20)
    const run = runDownhill(g, none(g), noRivers(g), 1.5, 2.5, 1000, 30, 11)
    expect(run.problem).toBeUndefined()
    expect(run.lakes).toEqual([])
    expect(run.courses).toHaveLength(1)
    const c = run.courses[0]
    expect(c.end).toBe('edge')
    expect(c.points[0]).toEqual({ x: 1.5, y: 2.5 })
    const last = c.points[c.points.length - 1]
    expect(last.x).toBeGreaterThan(29)
    // It went down to the middle row on its way.
    expect(c.points.some(p => p.y === 5.5)).toBe(true)
  })

  it('fills a hollow as a lake and runs on from where it spills over its rim', () => {
    // Falling to the right, with a bowl 40 deep round (12, 5).
    const g = grid(30, 11, (i, j) => 300 - i * 4 - Math.max(0, 40 - Math.hypot(i - 12, j - 5) * 12))
    const run = runDownhill(g, none(g), noRivers(g), 2.5, 5.5, 1000, 30, 11)
    expect(run.lakes).toHaveLength(1)
    const lake = run.lakes[0]
    expect(lake.rings[0].length).toBeGreaterThanOrEqual(3)
    expect(lake.level).toBeGreaterThan(g.data[5 * 30 + 12])
    // The river into the lake ends at its shore; another runs on from the rim to the edge.
    expect(run.courses.map(c => c.end)).toEqual(['lake', 'edge'])
    expect(run.courses[1].points[0].x).toBeGreaterThan(12)
  })

  it('stops at the sea and at another river, and not at all from water', () => {
    const g = grid(20, 9, i => 100 - i * 5)
    const water = none(g)
    for (let j = 0; j < 9; j += 1) for (let i = 15; i < 20; i += 1) water[j * 20 + i] = 1
    const run = runDownhill(g, water, noRivers(g), 1.5, 4.5, 100, 20, 9)
    expect(run.courses[0].end).toBe('water')
    expect(run.courses[0].points[run.courses[0].points.length - 1].x).toBe(15.5)
    expect(runDownhill(g, water, noRivers(g), 17, 4, 100, 20, 9)).toEqual({ courses: [], lakes: [], problem: 'in-water' })
    const host: MapShape = { id: 'r', layerId: 's', type: 'line', points: [{ x: 10, y: 0, smooth: false, hx: null, hy: null }, { x: 10, y: 9, smooth: false, hx: null, hy: null }], style: 'solid', color: '#3b6ea5', width: 0.5, fill: null, opacity: 1, pattern: 'solid', river: { source: 0.5, mouth: 0.5 } }
    const rivers = riverMask([host], g)
    const into = runDownhill(g, none(g), rivers, 1.5, 4.5, 100, 20, 9)
    expect(into.courses[0]).toMatchObject({ end: 'river', river: 0 })
  })

  it('crosses flat land the way the water finds out, and says so when it falls nowhere', () => {
    // A flat with a way out at the right edge.
    const g = grid(12, 5, i => (i < 10 ? 50 : 40))
    const run = runDownhill(g, none(g), noRivers(g), 2.5, 2.5, 1000, 12, 5)
    expect(run.lakes).toEqual([])
    expect(run.courses[0].end).toBe('edge')
    // Everything flat to the edge: it falls nowhere.
    const flat = grid(6, 6, () => 10)
    expect(runDownhill(flat, none(flat), noRivers(flat), 2.5, 2.5, 1000, 6, 6).problem).toBe('flat')
  })
})

describe('a lake filling a hollow (ST7)', () => {
  const bowl = grid(20, 20, (i, j) => Math.hypot(i - 10, j - 10) * 5 + (i === 0 ? 0 : 0))
  it('fills to the brim from the lowest point of the hollow', () => {
      const lake = fillBasin(bowl, none(bowl), 12, 9, 1000, 20, 20)
    expect(lake).not.toBeNull()
    // (Its rim is lowest at the right edge, nine cells out.)
    expect(lake!.level).toBeCloseTo(45, 0)
    expect(lake!.x).toBe(10.5)
    expect(lake!.y).toBe(10.5)
  })
  it('fills to a level set, and none where the land is above it', () => {
    const lake = fillBasin(bowl, none(bowl), 10, 10, 1000, 20, 20, 21)
    expect(lake!.level).toBe(21)
    const xs = lake!.rings[0].map(p => p.x)
    // About four cells across each way from the middle.
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(6)
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(11)
    expect(fillBasin(bowl, none(bowl), 1, 10, 1000, 20, 20, 21)).toBeNull()
  })
  it('finds no hollow on a slope', () => {
    const slope = grid(10, 10, i => 100 - i * 10)
    expect(fillBasin(slope, none(slope), 3, 3, 1000, 10, 10)).toBeNull()
  })
})

describe('the water of a map (ST7)', () => {
  it('is the base when it is water, then each area of the land over it', () => {
    const g = grid(4, 4, () => 0)
    const draft = {
      base: { biome: 'saltwater', height: -200 }, layers: [{ id: 't', name: 'Land', kind: 'terrain' as const, visible: true, locked: false }],
      shapes: [{ id: 'a', layerId: 't', type: 'biome' as const, biome: 'grassland', points: [{ x: 0, y: 0, smooth: false, hx: null, hy: null }, { x: 2, y: 0, smooth: false, hx: null, hy: null }, { x: 2, y: 4, smooth: false, hx: null, hy: null }, { x: 0, y: 4, smooth: false, hx: null, hy: null }], style: 'solid' as const, color: null, width: 0.25, fill: null, opacity: 1, pattern: 'solid' as const }],
    }
    const m = waterMask(draft, biomeIndex(STARTER_BIOMES), g)
    expect([...m.slice(0, 4)]).toEqual([0, 0, 1, 1])
  })
})
