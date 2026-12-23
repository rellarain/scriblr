import { describe, expect, it } from 'vitest'
import type { MapShape, MapShapePoint } from '../../../../api/types'
import type { MapDraft } from './mapModel'
import { followWelds, partnersOf, unweldPoint, weldPoints, weldedIndexes } from './mapWelds'

const pt = (x: number, y: number, extra: Partial<MapShapePoint> = {}): MapShapePoint => ({ x, y, smooth: false, hx: null, hy: null, ...extra })
const shape = (id: string, points: MapShapePoint[]): MapShape => ({
  id, layerId: 'shapes', type: 'region', style: 'solid', color: null, width: 0.2, fill: null, opacity: 1, pattern: 'solid', name: '', mapIds: [], points,
} as MapShape)
const draft = (...shapes: MapShape[]) => ({ shapes } as unknown as MapDraft)
const of = (d: MapDraft, id: string) => d.shapes.find(s => s.id === id)!

describe('welds (ST4b)', () => {
  it('welds a point to another: the second goes to the first and both share one weld', () => {
    const d = weldPoints(draft(shape('a', [pt(0, 0), pt(4, 0), pt(4, 4)]), shape('b', [pt(5, 1), pt(9, 0), pt(9, 4)])), { id: 'a', i: 1 }, { id: 'b', i: 0 }, () => 'w1')
    expect(of(d, 'b').points[0]).toMatchObject({ x: 4, y: 0, weld: 'w1' })
    expect(of(d, 'a').points[1].weld).toBe('w1')
    expect(partnersOf(d, 'w1')).toEqual([{ id: 'a', i: 1 }, { id: 'b', i: 0 }])
    expect(weldedIndexes(of(d, 'a'))).toEqual([1])
  })

  it('moves welded points together, and a piece two shapes share is curved the same way (turned about where it runs the other way)', () => {
    // a runs 4,0 -> 4,4; b runs the other way along it.
    const a = shape('a', [pt(0, 0), pt(4, 0, { weld: 'w1' }), pt(4, 4, { weld: 'w2' }), pt(0, 4)])
    const b = shape('b', [pt(4, 0, { weld: 'w1' }), pt(8, 0), pt(8, 4), pt(4, 4, { weld: 'w2' })])
    const moved = { ...a, points: a.points.map((p, i) => (i === 2 ? { ...p, x: 5, y: 5, smooth: true, hx: 1, hy: 2 } : p)) }
    const d = followWelds(draft(moved, b), 'a', [2])
    expect(of(d, 'b').points[3]).toMatchObject({ x: 5, y: 5, smooth: true, hx: -1, hy: -2 })
    // The point not moved is left as it is.
    expect(of(d, 'b').points[0]).toMatchObject({ x: 4, y: 0 })
  })

  it('lets a point go, and a weld left with one point goes too', () => {
    const d = draft(shape('a', [pt(0, 0), pt(4, 0, { weld: 'w1' }), pt(4, 4)]), shape('b', [pt(4, 0, { weld: 'w1' }), pt(9, 0), pt(9, 4)]))
    const after = unweldPoint(d, { id: 'a', i: 1 })
    expect(of(after, 'a').points[1].weld).toBeNull()
    expect(of(after, 'b').points[0].weld).toBeNull()
  })
})
