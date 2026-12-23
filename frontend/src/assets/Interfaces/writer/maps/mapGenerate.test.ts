import { describe, expect, it } from 'vitest'
import type { MapShape } from '../../../../api/types'
import { MAX_POINTS } from './mapShapes'
import { defaultSettings, describeGenerated, generateMap, generatedCreate, rollSeed, seedNumber, type GenerateSettings } from './mapGenerate'

const settings = (patch: Partial<GenerateSettings> = {}): GenerateSettings => ({ ...defaultSettings('regional', 'harbour-0412'), ...patch })
const areaOf = (sh: MapShape) => {
  const r = sh.points
  let a = 0
  for (let i = 0; i < r.length; i += 1) { const p = r[i], q = r[(i + 1) % r.length]; a += p.x * q.y - q.x * p.y }
  return Math.abs(a / 2)
}
const ALL: GenerateSettings['biomes'] = ['grassland', 'forest', 'hills', 'marsh', 'mountains', 'desert']

describe('generated maps (M6)', () => {
  it('makes the same map from the same settings and seed, and another from another seed', () => {
    const a = generateMap(settings(), 'terrain', 'metric')
    expect(generateMap(settings(), 'terrain', 'metric')).toEqual(a)
    expect(generateMap(settings({ seed: '  harbour-0412 ' }), 'terrain', 'metric')).toEqual(a)
    expect(generateMap(settings({ seed: 'ember-0001' }), 'terrain', 'metric').shapes).not.toEqual(a.shapes)
  })

  it('makes as much land as asked for, in as many land masses', () => {
    for (const land of [30, 70]) {
      for (const masses of [1, 2, 3] as const) {
        const map = generateMap(settings({ land, masses }), 'terrain', 'metric')
        expect(map.lands).toBe(masses)
        const share = map.shapes.slice(0, map.lands).reduce((sum, sh) => sum + areaOf(sh), 0) / (64 * 48)
        expect(share).toBeGreaterThan(land / 100 - 0.04)
        expect(share).toBeLessThan(land / 100 + 0.04)
      }
      expect(generateMap(settings({ land, masses: 'many' }), 'terrain', 'metric').lands).toBeGreaterThanOrEqual(4)
    }
  })

  it('makes only ordinary biome shapes on the layer it is given, inside the map and within what a shape can hold', () => {
    for (const size of ['small', 'medium', 'large'] as const) {
      const map = generateMap(settings({ size, biomes: ALL, rivers: 4, masses: 'many' }), 'lay_env', 'metric')
      const side = { small: [32, 24], medium: [64, 48], large: [128, 96] }[size]
      expect(map.shapes.length).toBeGreaterThan(map.lands)
      expect(new Set(map.shapes.map(sh => sh.id)).size).toBe(map.shapes.length)
      for (const sh of map.shapes) {
        expect(sh).toMatchObject({ type: 'biome', layerId: 'lay_env', name: '' })
        expect(sh.points.length).toBeGreaterThanOrEqual(3)
        expect(sh.points.length).toBeLessThanOrEqual(MAX_POINTS)
        expect(sh.holes?.length ?? 0).toBeLessThanOrEqual(64)
        for (const p of [...sh.points, ...(sh.holes ?? []).flat()]) {
          expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(side[0])
          expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThanOrEqual(side[1])
        }
      }
    }
  })

  it('uses the biomes chosen: the land in the first flat one, patches of the others, hills and mountains as heights', () => {
    const plain = generateMap(settings({ biomes: ['grassland', 'forest', 'hills', 'marsh'] }), 'terrain', 'metric')
    const biomesOf = (shapes: MapShape[]) => new Set(shapes.map(sh => sh.biome ?? null))
    expect(plain.shapes.slice(0, plain.lands).every(sh => sh.biome === 'plain' && sh.heightMode === 'none')).toBe(true)
    expect(biomesOf(plain.shapes).has('rocky')).toBe(false)
    expect(biomesOf(plain.shapes).has('desert')).toBe(false)
    expect(plain.shapes.some(sh => sh.biome === 'forest')).toBe(true)
    // Hills raise the land in the biome under them, by 15% of the level's height range (2000 m on a regional map).
    expect(plain.shapes.find(sh => sh.heightMode === 'raise')).toMatchObject({ biome: null, height: 300, profile: 'hill' })

    const all = generateMap(settings({ biomes: ALL }), 'terrain', 'metric')
    expect(all.shapes.find(sh => sh.biome === 'rocky')).toMatchObject({ heightMode: 'raise', height: 700, profile: 'peak' })
    expect(biomesOf(all.shapes).has('desert')).toBe(true)

    const forest = generateMap(settings({ biomes: ['forest', 'desert'] }), 'terrain', 'imperial')
    expect(forest.shapes.slice(0, forest.lands).every(sh => sh.biome === 'forest')).toBe(true)
    expect(forest.shapes.some(sh => sh.heightMode === 'raise')).toBe(false)
    expect(generateMap(settings({ biomes: [] }), 'terrain', 'metric').shapes.every(sh => sh.biome === 'plain' || sh.biome === 'freshwater')).toBe(true)
  })

  it('runs rivers of freshwater down to the sea, as many as asked for at most', () => {
    expect(generateMap(settings({ rivers: 0 }), 'terrain', 'metric').shapes.some(sh => sh.biome === 'freshwater')).toBe(false)
    const map = generateMap(settings({ rivers: 3, masses: 1, land: 70 }), 'terrain', 'metric')
    const rivers = map.shapes.filter(sh => sh.biome === 'freshwater')
    expect(map.rivers).toBe(rivers.length)
    expect(rivers.length).toBeGreaterThanOrEqual(1)
    expect(rivers.length).toBeLessThanOrEqual(3)
    // Drawn last, over the land.
    expect(map.shapes.slice(-rivers.length).every(sh => sh.biome === 'freshwater')).toBe(true)
  })

  it('draws a rough coast wobbled and a smooth one curved', () => {
    const rough = generateMap(settings({ coast: 'rough' }), 'terrain', 'metric').shapes[0]
    expect(rough.rough).toBe(25)
    expect(typeof rough.seed).toBe('number')
    const smooth = generateMap(settings({ coast: 'smooth' }), 'terrain', 'metric').shapes[0]
    expect(smooth.rough).toBeUndefined()
    expect(smooth.points.every(p => p.smooth)).toBe(true)
  })

  it('makes the map at the level and size chosen, over saltwater, titled with its seed', () => {
    expect(generatedCreate(settings(), 'metric')).toEqual({
      title: 'Generated map (harbour-0412)', level: 'regional', units: 'metric', width: 64, height: 48, cellSize: 1900, unit: 'm', base: { biome: 'saltwater', height: -200 },
    })
    expect(generatedCreate(settings({ level: 'planetary', size: 'large' }), 'imperial')).toMatchObject({ width: 128, height: 96, cellSize: 56, unit: 'mi', base: { biome: 'saltwater', height: -9843 } })
  })

  it('rolls a seed of a word and four digits, and reads a seed by its text', () => {
    let k = 0
    const steps = [0.99, 0.0412]
    expect(rollSeed(() => steps[k++])).toBe('thistle-0412')
    expect(rollSeed()).toMatch(/^[a-z]+-\d{4}$/)
    expect(seedNumber('a')).not.toBe(seedNumber('b'))
    expect(seedNumber(' a ')).toBe(seedNumber('a'))
  })

  it('describes a map in a few words', () => {
    const map = generateMap(settings({ rivers: 2 }), 'terrain', 'metric')
    expect(describeGenerated(map)).toMatch(/^one land mass, (one river|two rivers), grassland/)
    expect(describeGenerated({ shapes: [], lands: 0, rivers: 0 })).toBe('no land masses')
  })
})
