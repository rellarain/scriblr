import { describe, expect, it } from 'vitest'
import type { MapShape, MapShapePoint } from '../../../../api/types'
import { boxOf, flipShape, heldToMap, resizeFrom, turnFrom, turnShape } from './mapTransform'

const pt = (x: number, y: number, extra: Partial<MapShapePoint> = {}): MapShapePoint => ({ x, y, smooth: false, hx: null, hy: null, ...extra })
const rect = (over: Partial<MapShape> = {}): MapShape => ({
  id: 's', layerId: 'shapes', type: 'region', style: 'solid', color: null, width: 0.2, fill: null, opacity: 1, pattern: 'solid', name: '', mapIds: [],
  points: [pt(2, 2), pt(6, 2), pt(6, 4), pt(2, 4)], ...over,
} as MapShape)
const xs = (s: MapShape) => s.points.map(p => [p.x, p.y])

describe('transforming a shape (ST4b)', () => {
  it('measures its box from its outline as drawn', () => {
    expect(boxOf(rect())).toEqual({ x0: 2, y0: 2, x1: 6, y1: 4 })
    expect(boxOf({ type: 'orbit', points: [] })).toBeNull()
  })

  it('resizes from a handle, the opposite side staying, by whole cells with Snap to grid, never inside out', () => {
    const s = rect(), b = boxOf(s)!
    expect(xs(resizeFrom(s, b, 'e', 10, 3))).toEqual([[2, 2], [10, 2], [10, 4], [2, 4]])
    expect(xs(resizeFrom(s, b, 'se', 10.4, 6.3, { snap: true }))).toEqual([[2, 2], [10, 2], [10, 6], [2, 6]])
    // Shift keeps the proportions (the side that grew most wins); Ctrl resizes about the middle.
    expect(boxOf(resizeFrom(s, b, 'se', 10, 5, { keep: true }))).toEqual({ x0: 2, y0: 2, x1: 10, y1: 6 })
    expect(boxOf(resizeFrom(s, b, 'e', 8, 3, { fromMiddle: true }))).toEqual({ x0: 0, y0: 2, x1: 8, y1: 4 })
    // Dragged past the other side, it stays the smallest it can be.
    expect(boxOf(resizeFrom(s, b, 'e', 0, 3))!.x1 - 2).toBeCloseTo(0.25, 5)
  })

  it('turns about the middle of its box, by 15-degree steps with Shift, taking its handles and line of symmetry with it', () => {
    const s = rect({ points: [pt(2, 2, { smooth: true, hx: 1, hy: 0 }), pt(6, 2), pt(6, 4), pt(2, 4)], mirror: { x: 4, y: 3, angle: 90 } })
    // (The box as the drag began: the plain rectangle's, middle 4, 3.)
    const b = boxOf(rect())!
    const { shape, degrees } = turnFrom(s, b, [6, 3], 4, 5)
    expect(degrees).toBe(90)
    expect(xs(shape)).toEqual([[5, 1], [5, 5], [3, 5], [3, 1]])
    expect([shape.points[0].hx, shape.points[0].hy]).toEqual([0, 1])
    expect(shape.mirror).toEqual({ x: 4, y: 3, angle: 0 })
    expect(turnFrom(s, b, [6, 3], 6, 3.6, true).degrees).toBe(15)
    expect(xs(turnShape(rect(), 180))).toEqual([[6, 4], [2, 4], [2, 2], [6, 2]])
  })

  it('flips across and down about its middle, keeping the order of its points', () => {
    const s = rect({ points: [pt(2, 2), pt(8, 2), pt(2, 4)] })
    expect(xs(flipShape(s, 'across'))).toEqual([[8, 2], [2, 2], [8, 4]])
    expect(xs(flipShape(s, 'down'))).toEqual([[2, 4], [8, 4], [2, 2]])
  })

  it('holds a shape to the map', () => {
    expect(xs(heldToMap(rect({ points: [pt(-1, 2), pt(12, 2), pt(6, 9)] }), 10, 8))).toEqual([[0, 2], [10, 2], [6, 8]])
  })
})
