import { describe, expect, it } from 'vitest'
import type { MapDoc, MapShape } from '../../../../api/types'
import { newMap } from '../../../../designSystem/mockMaps'
import { STARTER_BIOMES, biomeIndex } from './mapBiomes'
import { MAX_CONVERTED, contoursFromHeights, needsContours } from './mapConvertHeights'
import { buildHeights, heightAt } from './mapHeights'
import { makeBiomeShape } from './mapShapes'

const INDEX = biomeIndex(STARTER_BIOMES)
let n = 0
const ids = (prefix: string) => `${prefix}_${(n += 1)}`
// A circle of points round (cx, cy).
const circle = (cx: number, cy: number, r: number, k = 24): Array<[number, number]> =>
  Array.from({ length: k }, (_, i) => [cx + r * Math.cos((i / k) * Math.PI * 2), cy + r * Math.sin((i / k) * Math.PI * 2)] as [number, number])
const area = (id: string, cx: number, cy: number, r: number, over: Partial<MapShape>): MapShape => ({ ...makeBiomeShape(id, 'terrain', circle(cx, cy, r), null, false), ...over })
const vale = (shapes: MapShape[], over: Partial<MapDoc> = {}): MapDoc => ({ ...newMap('map_v', { title: 'Vale', level: 'regional', width: 60, height: 40 }, 0), shapes, ...over })

describe('old heights made contours', () => {
  it('a hill becomes nested contours a step apart with a spot height at its top, and the land stays near what it was', () => {
    const before = vale([area('hill', 30, 20, 12, { heightMode: 'raise', height: 600, profile: 'hill', slope: 0 })])
    expect(needsContours(before)).toBe(true)
    const old = buildHeights(before, INDEX)!
    const out = contoursFromHeights(before, INDEX, ids)!
    expect(out.step).toBe(100)
    const contours = out.shapes.filter(s => s.contour && !s.contour.spot)
    // (Its very top is a point, too small for a contour: the spot height is there.)
    expect(contours.map(s => s.contour!.height).sort((a, b) => a - b)).toEqual([100, 200, 300, 400, 500])
    expect(contours.every(s => s.type === 'biome' && s.biome === null && s.layerId === 'terrain')).toBe(true)
    const spots = out.shapes.filter(s => s.contour?.spot)
    expect(spots).toHaveLength(1)
    expect(spots[0].contour!.height).toBeGreaterThan(550)
    expect(out).toMatchObject({ contours: 5, spots: 1 })
    // The height-only area is gone; the land is drawn from the contours.
    expect(out.shapes.some(s => s.id === 'hill')).toBe(false)
    const after = buildHeights({ ...before, shapes: out.shapes }, INDEX)!
    expect(Math.abs(heightAt(after, 30, 20) - heightAt(old, 30, 20))).toBeLessThan(110)
    expect(Math.abs(heightAt(after, 30, 13) - heightAt(old, 30, 13))).toBeLessThan(110)
    expect(heightAt(after, 2, 2)).toBeLessThan(20)
  })

  it('a hollow becomes contours below the land round it; an area with a biome keeps its biome and loses its height', () => {
    const before = vale([area('pit', 30, 20, 10, { biome: 'swamp', heightMode: 'lower', height: 300, profile: 'basin', slope: 3 })], { base: { biome: 'plain', height: 500 } })
    const out = contoursFromHeights(before, INDEX, ids)!
    const kept = out.shapes.find(s => s.id === 'pit')!
    expect(kept).toMatchObject({ biome: 'swamp', heightMode: 'none', height: 0 })
    const heights = out.shapes.filter(s => s.contour && !s.contour.spot).map(s => s.contour!.height)
    expect(heights.length).toBeGreaterThan(0)
    expect(Math.max(...heights)).toBeLessThanOrEqual(500)
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(200)
    const after = buildHeights({ ...before, shapes: out.shapes }, INDEX)!
    expect(heightAt(after, 30, 20)).toBeLessThan(320)
    expect(heightAt(after, 2, 2)).toBeCloseTo(500, -1)
  })

  it('on a place\u2019s map, puts the contours at the heights of the land taken from above', () => {
    // The map above is a plateau at 1,000 m; the place's map is a square of it, at twice the detail.
    const top = vale([], { base: { biome: 'plain', height: 1000 } })
    const before = vale([area('pit', 30, 20, 10, { heightMode: 'lower', height: 300, profile: 'hill', slope: 0 })])
    const out = contoursFromHeights({ ...before, above: { land: top, frame: { parent: 'map_v', x: 0, y: 0, scale: 0.5 }, heightK: 1 } }, INDEX, ids)!
    const heights = out.shapes.filter(s => s.contour && !s.contour.spot).map(s => s.contour!.height)
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(700)
    expect(Math.max(...heights)).toBeLessThan(1000)
  })

  it('steps further apart when there would be too many contours', () => {
    const before = vale([area('peak', 30, 20, 15, { heightMode: 'raise', height: 1900, profile: 'peak', slope: 0 }), area('peak2', 10, 10, 6, { heightMode: 'raise', height: 1500, profile: 'peak', slope: 0 }), area('peak3', 50, 30, 6, { heightMode: 'raise', height: 1700, profile: 'peak', slope: 0 })], { heightStep: 10 })
    const out = contoursFromHeights(before, INDEX, ids)!
    expect(out.step).toBeGreaterThan(10)
    expect(out.contours).toBeLessThanOrEqual(MAX_CONVERTED)
  })

  it('leaves a map with no heights to turn as it is', () => {
    expect(contoursFromHeights(vale([area('wood', 30, 20, 5, { biome: 'forest' })]), INDEX, ids)).toBeNull()
    const space = { ...newMap('map_s', { title: 'Aster', level: 'galactic', width: 20, height: 20 }, 0), shapes: [area('star', 10, 10, 3, { heightMode: 'raise', height: 100 })] }
    expect(needsContours(space)).toBe(false)
  })
})
