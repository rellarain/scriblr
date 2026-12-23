import { describe, expect, it } from 'vitest'
import type { MapShape } from '../../../../api/types'
import type { MapDraft } from './mapModel'
import {
  addStretch, cutRiver, editStretch, inflowsOf, isRiver, joinEnd, joinsOf, lakeJoins, paceAt, removeStretch, reverseRiver, riverOf, speedKept, speedShown,
  widthAt, withRiver,
} from './mapRivers'

const pt = (x: number, y: number, extra: object = {}) => ({ x, y, smooth: false, hx: null, hy: null, ...extra })
const line = (id: string, points: Array<ReturnType<typeof pt>>, over: Partial<MapShape> = {}): MapShape => ({
  id, layerId: 'shapes', type: 'line', points, style: 'solid', color: '#3b6ea5', width: 0.4, fill: null, opacity: 1, pattern: 'solid', ...over,
})
const draftOf = (shapes: MapShape[]) => ({ id: 'm', title: 'Vale', level: 'regional', width: 40, height: 30, shapes, labels: [], layers: [], symbols: [] }) as unknown as MapDraft

describe('what is a river (ST7)', () => {
  it('is a line with a river part, or a solid blue line drawn before; never a road nor a route', () => {
    expect(isRiver(line('a', [pt(0, 0), pt(1, 1)]))).toBe(true)
    expect(isRiver(line('b', [pt(0, 0), pt(1, 1)], { color: '#6b4a2b', river: { source: 0.1, mouth: 0.3 } }))).toBe(true)
    expect(isRiver(line('c', [pt(0, 0), pt(1, 1)], { color: '#6b4a2b' }))).toBe(false)
    expect(isRiver(line('d', [pt(0, 0), pt(1, 1)], { style: 'dashed' }))).toBe(false)
    expect(isRiver(line('e', [pt(0, 0), pt(1, 1)], { road: { surface: 'paved' } }))).toBe(false)
    expect(isRiver(line('f', [pt(0, 0), pt(1, 1)], { route: { from: 'a', to: 'b', modes: [] } as never }))).toBe(false)
    // A river drawn before ST7 is as wide at both ends as its line.
    expect(riverOf(line('a', [pt(0, 0), pt(1, 1)]))).toEqual({ source: 0.4, mouth: 0.4 })
  })
  it('keeps its line as wide as its wider end', () => {
    const r = withRiver(line('a', [pt(0, 0), pt(1, 1)]), { source: 0.2, mouth: 99 })
    expect(r.river).toEqual({ source: 0.2, mouth: 60 })
    expect(r.width).toBe(60)
  })
})

describe('how wide a river is along it', () => {
  const r = { source: 0.2, mouth: 1 }
  it('widens from its source to its mouth, and below a river that joins it', () => {
    expect(widthAt(r, 0)).toBeCloseTo(0.2)
    expect(widthAt(r, 0.5)).toBeCloseTo(0.6)
    expect(widthAt(r, 1)).toBeCloseTo(1)
    const inflow = { at: 0.5, add: 0.3, shape: line('t', [pt(0, 0), pt(1, 1)]) }
    expect(widthAt(r, 0.4, [inflow], 10)).toBeCloseTo(0.52)
    // Eased in over a few times what it adds, then the whole of it.
    expect(widthAt(r, 0.52, [inflow], 10)).toBeLessThan(0.616 + 0.3)
    expect(widthAt(r, 0.9, [inflow], 10)).toBeCloseTo(0.92 + 0.3)
  })
  it('is joined by the rivers whose mouth is welded to one of its points', () => {
    const host = line('h', [pt(0, 0), pt(10, 0, { weld: 'w1' }), pt(20, 0)], { river: { source: 0.2, mouth: 1 } })
    const trib = line('t', [pt(10, 10), pt(10, 0, { weld: 'w1' })], { river: { source: 0.1, mouth: 0.4 } })
    const other = line('o', [pt(10, 0, { weld: 'w1' }), pt(10, -10)], { river: { source: 0.1, mouth: 0.4 } })
    const inflows = inflowsOf([host, trib, other], host)
    expect(inflows.map(i => [i.shape.id, Math.round(i.at * 100) / 100, i.add])).toEqual([['t', 0.5, 0.2]])
  })
})

describe('the stretches of a river', () => {
  const ids = ['a', 'b', 'c', 'd']
  const makeId = () => ids.shift()!
  it('begin with the whole river, then the longest part none holds, then half the longest', () => {
    let r = addStretch({ source: 0.1, mouth: 0.5 }, makeId)
    expect(r.stretches).toEqual([{ id: 'st_a', start: 0, end: 1, pace: 'steady' }])
    r = editStretch(r, 'st_a', { end: 0.4, pace: 'slow', speed: 2 })
    r = addStretch(r, makeId)
    expect(r.stretches!.map(s => [s.id, s.start, s.end, s.pace])).toEqual([['st_a', 0, 0.4, 'slow'], ['st_b', 0.4, 1, 'steady']])
    r = addStretch(r, makeId)
    expect(r.stretches!.map(s => [s.id, s.start, s.end])).toEqual([['st_a', 0, 0.4], ['st_b', 0.4, 0.7], ['st_c', 0.7, 1]])
    expect(paceAt(r, 0.2)?.pace).toBe('slow')
    expect(paceAt(r, 0.2)?.speed).toBe(2)
    expect(removeStretch(r, 'st_b').stretches!.map(s => s.id)).toEqual(['st_a', 'st_c'])
  })
  it('are held to the river and kept in order, with a speed in its bounds', () => {
    const r = editStretch({ source: 0.1, mouth: 0.5, stretches: [{ id: 's', start: 0.2, end: 0.4, pace: 'steady' }] }, 's', { start: 0.9, end: -1, speed: 500 })
    expect(r.stretches![0]).toEqual({ id: 's', start: 0, end: 0.9, pace: 'steady', speed: 200 })
    const off = editStretch(r, 's', { speed: null })
    expect('speed' in off.stretches![0]).toBe(false)
  })
  it('have speeds shown in mph on an imperial map', () => {
    expect(speedShown(16.09344, true)).toBe(10)
    expect(speedKept(10, true)).toBeCloseTo(16.09, 2)
    expect(speedShown(12, false)).toBe(12)
  })
})

describe('turning a river round and cutting it', () => {
  it('flows the other way with its widths, stretches and curves turned round', () => {
    const r = line('r', [pt(0, 0), pt(5, 0, { smooth: true, hx: 1, hy: 2 }), pt(10, 0)], { river: { source: 0.1, mouth: 0.9, stretches: [{ id: 's', start: 0, end: 0.25, pace: 'rapids' }] } })
    const back = reverseRiver(r)
    expect(back.points.map(p => p.x)).toEqual([10, 5, 0])
    expect([back.points[1].hx, back.points[1].hy]).toEqual([-1, -2])
    expect(back.river).toMatchObject({ source: 0.9, mouth: 0.1, stretches: [{ id: 's', start: 0.75, end: 1, pace: 'rapids' }] })
  })
  it('keeps the widths and stretches of the piece cut from it', () => {
    const cut = cutRiver({ source: 0, mouth: 1, stretches: [{ id: 'a', start: 0.1, end: 0.3, pace: 'fast' }, { id: 'b', start: 0.6, end: 0.9, pace: 'slow' }] }, 0.5, 1)
    expect(cut.source).toBe(0.5)
    expect(cut.mouth).toBe(1)
    expect(cut.stretches).toEqual([{ id: 'b', start: 0.2, end: 0.8, pace: 'slow' }])
  })
})

describe('joins', () => {
  it('weld a river drawn onto another to a new point of it there', () => {
    const host = line('h', [pt(0, 5), pt(20, 5)], { river: { source: 0.4, mouth: 1 } })
    const trib = line('t', [pt(8, 0), pt(10.2, 5.3)], { river: { source: 0.1, mouth: 0.3 } })
    const joined = joinEnd(draftOf([host, trib]), 't', 'last', isRiver, 0.6, () => 'w9')!
    const h = joined.shapes.find(s => s.id === 'h')!, t = joined.shapes.find(s => s.id === 't')!
    expect(h.points).toHaveLength(3)
    expect(h.points[1]).toMatchObject({ weld: 'w9' })
    expect(h.points[1].x).toBeCloseTo(10.2, 1)
    // The tributary's mouth went to the new point.
    expect([t.points[1].x, t.points[1].y, t.points[1].weld]).toEqual([h.points[1].x, h.points[1].y, 'w9'])
    // Nothing near: nothing joined.
    expect(joinEnd(draftOf([host, line('far', [pt(0, 0), pt(3, 1)])]), 'far', 'last', isRiver)).toBeNull()
  })
  it('tell what a river flows into and out of, and what feeds a lake', () => {
    const square = (id: string, x: number, y: number): MapShape => ({
      id, layerId: 'terrain', type: 'biome', biome: 'freshwater', style: 'solid', color: null, width: 0.25, fill: null, opacity: 1, pattern: 'solid',
      points: [pt(x, y), pt(x + 4, y), pt(x + 4, y + 4), pt(x, y + 4)], lake: { level: 10, x: x + 2, y: y + 2 },
    })
    const lake = square('lake', 10, 10)
    const inflow = line('in', [pt(0, 12), pt(10.2, 12)], { river: { source: 0.1, mouth: 0.4 } })
    const outflow = line('out', [pt(14.1, 12), pt(30, 12)], { river: { source: 0.4, mouth: 0.8 } })
    const isWater = (s: MapShape) => !!s.lake
    expect(joinsOf([lake, inflow, outflow], inflow, isWater).into?.id).toBe('lake')
    expect(joinsOf([lake, inflow, outflow], outflow, isWater).outOf?.id).toBe('lake')
    const j = lakeJoins([lake, inflow, outflow], lake)
    expect(j.fedBy.map(s => s.id)).toEqual(['in'])
    expect(j.drains.map(s => s.id)).toEqual(['out'])
  })
})
