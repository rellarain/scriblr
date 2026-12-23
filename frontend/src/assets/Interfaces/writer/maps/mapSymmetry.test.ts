import { describe, expect, it } from 'vitest'
import type { MapShape, MapShapePoint } from '../../../../api/types'
import { keptSymmetric, lineThrough, reflectPoint, setSymmetry, sideOf, symmetricFrom, wayOf } from './mapSymmetry'

const pt = (x: number, y: number, extra: Partial<MapShapePoint> = {}): MapShapePoint => ({ x, y, smooth: false, hx: null, hy: null, ...extra })
const shape = (points: MapShapePoint[], over: Partial<MapShape> = {}): MapShape => ({
  id: 's', layerId: 'shapes', type: 'region', style: 'solid', color: null, width: 0.2, fill: null, opacity: 1, pattern: 'solid', name: '', mapIds: [], points, ...over,
} as MapShape)
const xs = (s: MapShape) => s.points.map(p => [p.x, p.y])
const DOWN_LINE = { x: 5, y: 0, angle: 90 } // a line running down at x = 5: left and right mirror images

describe('symmetry (ST4b)', () => {
  it('reflects across its line and says which side a place is on', () => {
    const near = (got: [number, number], want: [number, number]) => { expect(got[0]).toBeCloseTo(want[0], 9); expect(got[1]).toBeCloseTo(want[1], 9) }
    near(reflectPoint(DOWN_LINE, 3, 7), [7, 7])
    near(reflectPoint({ x: 0, y: 4, angle: 0 }, 3, 1), [3, 7])
    expect(sideOf(DOWN_LINE, 3, 1)).toBe(1)
    expect(sideOf(DOWN_LINE, 7, 1)).toBe(-1)
    expect(sideOf(DOWN_LINE, 5, 9)).toBe(0)
    expect(wayOf(DOWN_LINE)).toBe('across')
    expect(wayOf({ x: 0, y: 0, angle: 0 })).toBe('down')
    expect(wayOf({ x: 0, y: 0, angle: 30 })).toBeNull()
  })

  it('is switched on about the middle of the box, the side with more points kept and the other made again', () => {
    const s = setSymmetry(shape([pt(5, 1), pt(9, 4), pt(5, 8), pt(2, 6), pt(1, 3)]), 'across')
    expect(s.mirror).toEqual({ x: 5, y: 4.5, angle: 90 })
    // The left side (two points) is kept with the points on the line; the right is its mirror image.
    expect(xs(s)).toEqual([[5, 8], [2, 6], [1, 3], [5, 1], [9, 3], [8, 6]])
    expect(setSymmetry(s, null).mirror).toBeNull()
    expect(lineThrough(shape([pt(0, 0), pt(4, 2)], { type: 'line' }), 'down')).toEqual({ x: 2, y: 1, angle: 0 })
  })

  it('makes the other side again after an edit, from the side that was edited', () => {
    const s = shape([pt(5, 1), pt(8, 3), pt(5, 8), pt(2, 3)], { mirror: DOWN_LINE })
    const moved = { ...s, points: s.points.map((p, i) => (i === 3 ? { ...p, x: 0, y: 5 } : p)) }
    const { shape: kept, index } = keptSymmetric(moved, 3)
    expect(xs(kept)).toContainEqual([0, 5])
    expect(xs(kept)).toContainEqual([10, 5])
    expect(kept.points[index!]).toMatchObject({ x: 0, y: 5 })
    expect(kept.points).toHaveLength(4)
  })

  it('reflects a curve handle and turns it about, and keeps a handle on the line square to it', () => {
    const s = symmetricFrom(shape([pt(5, 1, { smooth: true, hx: 1, hy: 1 }), pt(5, 8), pt(2, 4, { smooth: true, hx: 0, hy: -2 })], { mirror: DOWN_LINE })).shape
    const top = s.points.find(p => p.y === 1)!
    expect([top.hx, top.hy]).toEqual([1, 0])
    const right = s.points.find(p => p.x === 8)!
    expect([right.hx, right.hy]).toEqual([0, 2])
  })

  it('makes a symmetric line from the end that is edited', () => {
    const line = shape([pt(1, 1), pt(3, 2), pt(5, 3)], { type: 'line', mirror: DOWN_LINE })
    expect(xs(symmetricFrom(line).shape)).toEqual([[1, 1], [3, 2], [5, 3], [7, 2], [9, 1]])
  })
})
