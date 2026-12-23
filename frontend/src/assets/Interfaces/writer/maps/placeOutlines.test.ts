import { describe, expect, it } from 'vitest'
import type { MapShapePoint, PlaceOutline } from '../../../../api/types'
import { outlineRing, outlinesView, placeFrame, thumbPath } from './placeOutlines'

const pt = (x: number, y: number): MapShapePoint => ({ x, y, smooth: false, hx: null, hy: null })
const box = (x0: number, y0: number, x1: number, y1: number, mapId = 'map_in'): PlaceOutline =>
  ({ shapeId: `sh_${mapId}`, mapId, type: 'region', points: [pt(x0, y0), pt(x1, y0), pt(x1, y1), pt(x0, y1)] })

describe('the outlines of places (ST4)', () => {
  it('are found by the map they are on and by the place whose map they open', () => {
    const v = outlinesView([
      { mapId: 'map_kesh', level: 'continental', width: 80, height: 60, outlines: [box(2, 2, 10, 6, 'map_vale')] },
      { mapId: 'map_vale', level: 'regional', width: 400, height: 300, outlines: [] },
    ])
    expect(v.byMap.get('map_kesh')?.width).toBe(80)
    expect(v.ofPlace.get('map_vale')?.shapeId).toBe('sh_map_vale')
    expect(v.ofPlace.has('map_kesh')).toBe(false)
    // What is not a list (a server that could not answer) is nothing.
    expect(outlinesView({} as never).byMap.size).toBe(0)
  })

  it('draw small, their shape kept and centred', () => {
    const d = thumbPath(box(2, 2, 10, 6), 16)
    expect(d.startsWith('M')).toBe(true)
    expect(d.endsWith('Z')).toBe(true)
    const nums = d.replace(/[MLZ]/g, ' ').trim().split(/\s+/).map(Number)
    const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1)
    expect(Math.min(...xs)).toBe(1.5)
    expect(Math.max(...xs)).toBe(14.5)
    // Half as tall as it is wide: centred, top and bottom alike.
    expect(Math.abs(Math.min(...ys) - (16 - Math.max(...ys)))).toBeLessThan(0.11)
    expect(thumbPath({ type: 'line', points: [pt(0, 0), pt(4, 4)] }, 16).endsWith('Z')).toBe(false)
  })

  it('hold the place\u2019s own map, fitted and centred in their bounds', () => {
    expect(outlineRing(box(2, 2, 10, 6)).box).toEqual({ x0: 2, y0: 2, x1: 10, y1: 6 })
    // A 40 by 10 map in an 8 by 4 outline: a fifth of a square a square, as wide as the outline, centred top to bottom.
    expect(placeFrame(box(2, 2, 10, 6), 40, 10)).toEqual({ x0: 2, y0: 3, k: 0.2 })
  })
})
