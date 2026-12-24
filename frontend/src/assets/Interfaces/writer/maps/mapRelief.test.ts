import { describe, expect, it } from 'vitest'
import type { MapDoc, MapShape } from '../../../../api/types'
import { STARTER_BIOMES, biomeIndex } from './mapBiomes'
import { buildHeights, heightAt, type LandDraft } from './mapHeights'
import { applyRelief, type ContourLine, type Samples } from './mapRelief'
import { makeBiomeShape } from './mapShapes'

const INDEX = biomeIndex(STARTER_BIOMES)

// A flat grid of `n` by `n` cells, one sample a cell, at `ground`.
const flat = (n: number, ground = 0): Samples => ({ w: n, h: n, s: 1, data: new Float32Array(n * n).fill(ground) })
const at = (g: Samples, x: number, y: number) => g.data[Math.floor(y) * g.w + Math.floor(x)]
// A square ring round (cx, cy), `r` cells from its middle to each side.
const ring = (cx: number, cy: number, r: number) => [{ x: cx - r, y: cy - r }, { x: cx + r, y: cy - r }, { x: cx + r, y: cy + r }, { x: cx - r, y: cy + r }]
const contour = (cx: number, cy: number, r: number, height: number): ContourLine => ({ rings: [ring(cx, cy, r)], height })

describe('relief from contours and spot heights', () => {
  it('nested contours make a hill: at each height along its outline, level inside the innermost, rising between them', () => {
    const g = flat(60)
    applyRelief(g, [contour(30, 30, 20, 100), contour(30, 30, 10, 200)], [], 60, 60)
    expect(at(g, 30, 10.5)).toBeGreaterThan(80)
    expect(at(g, 30, 10.5)).toBeLessThan(120)
    expect(at(g, 30, 30)).toBeCloseTo(200, -1)
    expect(at(g, 25, 25)).toBeCloseTo(200, -1)
    const between = at(g, 30, 15)
    expect(between).toBeGreaterThan(110)
    expect(between).toBeLessThan(190)
  })

  it('fades back to the ground outside the outermost contour', () => {
    const g = flat(80, 50)
    applyRelief(g, [contour(40, 40, 8, 150)], [], 80, 80)
    expect(at(g, 40, 40)).toBeCloseTo(150, -1)
    expect(at(g, 40, 29)).toBeGreaterThan(55)
    expect(at(g, 40, 29)).toBeLessThan(150)
    expect(at(g, 2, 2)).toBeCloseTo(50, 0)
  })

  it('a contour lower than the ground makes a hollow', () => {
    const g = flat(60, 100)
    applyRelief(g, [contour(30, 30, 10, 40)], [], 60, 60)
    expect(at(g, 30, 30)).toBeCloseTo(40, -1)
    expect(at(g, 2, 2)).toBeCloseTo(100, 0)
  })

  it('a spot height on its own raises the land round it to its height', () => {
    const g = flat(60)
    applyRelief(g, [], [{ x: 30, y: 30, height: 300 }], 60, 60)
    expect(at(g, 30, 30)).toBeGreaterThan(250)
    expect(at(g, 33, 30)).toBeLessThan(at(g, 30, 30))
    expect(at(g, 33, 30)).toBeGreaterThan(0)
    expect(at(g, 2, 2)).toBeCloseTo(0, 0)
  })

  it('a spot height inside the innermost contour makes its top a peak', () => {
    const g = flat(60)
    applyRelief(g, [contour(30, 30, 12, 100)], [{ x: 30, y: 30, height: 180 }], 60, 60)
    expect(at(g, 30, 30)).toBeGreaterThan(160)
    expect(at(g, 30, 20)).toBeLessThan(170)
    expect(at(g, 30, 20)).toBeGreaterThan(100)
  })

  it('is level inside the innermost contour even on sloping ground (the land of a map above)', () => {
    const g = flat(60)
    for (let j = 0; j < 60; j += 1) for (let i = 0; i < 60; i += 1) g.data[j * 60 + i] = i * 10
    applyRelief(g, [contour(30, 30, 10, 300)], [], 60, 60)
    expect(at(g, 24, 30)).toBeCloseTo(300, -1)
    expect(at(g, 36, 30)).toBeCloseTo(300, -1)
    expect(at(g, 2, 30)).toBeCloseTo(20, -1)
  })

  it('changes nothing without contours or spot heights', () => {
    const g = flat(20, 7)
    applyRelief(g, [], [], 20, 20)
    expect([...g.data].every(v => v === 7)).toBe(true)
  })
})

type Land = Pick<MapDoc, 'width' | 'height' | 'base' | 'shapes' | 'layers' | 'level' | 'units' | 'heightRange'>
const land = (over: Partial<LandDraft> = {}): LandDraft => ({
  width: 40, height: 40, base: { biome: 'plain', height: 0 }, level: 'regional', units: 'metric', heightRange: null,
  layers: [{ id: 'terrain', name: 'Biomes', kind: 'terrain', visible: true, locked: false }], shapes: [], ...over,
})
const contourShape = (id: string, cx: number, cy: number, r: number, height: number, spot = false): MapShape => ({
  ...makeBiomeShape(id, 'terrain', ring(cx, cy, r).map(p => [p.x, p.y] as [number, number]), null, false), contour: { height, ...(spot ? { spot: true } : {}) },
})

describe('contours and spot heights on a map', () => {
  it('raise the map’s land; a spot height is at the middle of its shape', () => {
    const grid = buildHeights(land({ shapes: [contourShape('c1', 20, 20, 10, 100), contourShape('s1', 20, 20, 0.5, 160, true)] }), INDEX)!
    expect(heightAt(grid, 20, 20)).toBeGreaterThan(140)
    expect(heightAt(grid, 20, 10.2)).toBeGreaterThan(80)
    expect(heightAt(grid, 1, 1)).toBeLessThan(10)
  })

  it('a place’s map starts with the land of the map above, finer, and does not raise again what it takes from above', () => {
    const parent: Land = land({ width: 40, height: 40, shapes: [contourShape('hill', 20, 20, 10, 400)] })
    // The place's map is the parent's square from (10, 10) to (30, 30), at twice the detail.
    const frame = { parent: 'map_up', x: 10, y: 10, scale: 0.5 }
    const child = land({
      shapes: [{ ...contourShape('hill', 20, 20, 10, 400), id: 'up:hill' }],
      above: { land: parent, frame, heightK: 1 },
    })
    const grid = buildHeights(child, INDEX)!
    const top = buildHeights(parent, INDEX)!
    expect(heightAt(grid, 20, 20)).toBeCloseTo(heightAt(top, 20, 20), -1)
    expect(heightAt(grid, 2, 2)).toBeCloseTo(heightAt(top, 11, 11), -1)
  })

  it('the land above comes down every map of the chain', () => {
    const top: LandDraft = land({ shapes: [contourShape('hill', 20, 20, 10, 400)] })
    const middle: LandDraft = land({ above: { land: top, frame: { parent: 'map_top', x: 10, y: 10, scale: 0.5 }, heightK: 1 } })
    const bottom: LandDraft = land({ above: { land: middle, frame: { parent: 'map_mid', x: 10, y: 10, scale: 0.5 }, heightK: 1 } })
    const t = buildHeights(top, INDEX)!, b = buildHeights(bottom, INDEX)!
    expect(heightAt(b, 20, 20)).toBeCloseTo(heightAt(t, 20, 20), -1)
    expect(heightAt(b, 20, 20)).toBeGreaterThan(300)
  })
})
