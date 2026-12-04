import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { CreatorItemPicture } from '../../src/api/types'
import { ART, itemPictures, itemShapes, keyhole, strokeBand } from './itemArt'
import type { Pt } from './pathSample'

const here = path.dirname(fileURLToPath(import.meta.url))
const circle = (r: number, n = 24, dir = 1): Pt[] => Array.from({ length: n }, (_, i) => [Math.cos((dir * 2 * Math.PI * i) / n) * r, Math.sin((dir * 2 * Math.PI * i) / n) * r])

describe('the starter item pictures', () => {
  it('turn a stroke into a band with round ends', () => {
    const band = strokeBand([[0, 0], [10, 0]], 2)
    expect(Math.max(...band.map(p => p[1]))).toBeCloseTo(1)
    expect(Math.min(...band.map(p => p[1]))).toBeCloseTo(-1)
    expect(Math.max(...band.map(p => p[0]))).toBeGreaterThan(10.9)
    expect(Math.min(...band.map(p => p[0]))).toBeLessThan(-0.9)
  })

  it('make a ring with a hole one outline: round the outside, along a slit, round the hole the other way', () => {
    // The hole a little off the middle, so the slit goes where the two are nearest (on the right).
    const hole = (dir: number) => circle(5, 24, dir).map(([x, y]) => [x + 3, y] as Pt)
    const out = keyhole(circle(10), hole(1))
    expect(out).toHaveLength(24 + 1 + 24 + 1)
    expect(out.filter(p => p[2] === 1)).toHaveLength(4)
    expect(out[0].slice(0, 2)).toEqual([10, 0])
    expect(out.slice(0, 25).every(p => Math.abs(Math.hypot(p[0], p[1]) - 10) < 1e-9)).toBe(true)
    expect(out.slice(25).every(p => Math.abs(Math.hypot(p[0] - 3, p[1]) - 5) < 1e-9)).toBe(true)
    // The hole goes round the other way (a hole drawn the same way is turned).
    const turned = keyhole(circle(10), hole(-1))
    turned.forEach((p, i) => { expect(p[0]).toBeCloseTo(out[i][0], 9); expect(p[1]).toBeCloseTo(out[i][1], 9) })
  })

  it('are the drawings on their square, in the item\'s colour or a fixed one', () => {
    const [satchel] = itemShapes(ART[0].shapes.slice(2, 3))
    expect(satchel.tone).toBe('base')
    expect(satchel.color).toBeUndefined()
    for (const p of satchel.points) { expect(p[0]).toBeGreaterThanOrEqual(0); expect(p[0]).toBeLessThanOrEqual(1) }
    const clasp = itemShapes(ART[0].shapes.slice(6, 8))
    expect(clasp.map(s => [s.tone, s.color])).toEqual([['base', '#c9a54a'], ['shadow', '#c9a54a']])
    const pics = itemPictures()
    expect(new Set(pics.map(p => p.id)).size).toBe(pics.length)
    expect(new Set(pics.map(p => p.kind))).toEqual(new Set(['weapon', 'tool', 'clothing', 'jewel', 'document', 'vehicle', 'treasure', 'other']))
    expect(pics.every(p => p.colors.length > 0 && p.shapes.length > 0 && p.shapes.every(s => s.points.length >= 3))).toBe(true)
  })

  it('are what starterItems.json holds (run `npm run creator-items` after changing them)', () => {
    const file = JSON.parse(readFileSync(path.resolve(here, '../../src/assets/Interfaces/writer/characters/creator/starterItems.json'), 'utf-8')) as CreatorItemPicture[]
    expect(file).toEqual(itemPictures())
  })
})
