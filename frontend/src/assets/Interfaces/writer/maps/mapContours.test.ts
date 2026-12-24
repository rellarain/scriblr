import { describe, expect, it } from 'vitest'
import type { MapShape } from '../../../../api/types'
import { contourAround, contourHeight, heightStepOf, isContour, isHollow, isSpot, niceStep, spotAt, spotPoints } from './mapContours'
import { addContour, addSpot, hitItem, isPlace, placeOf } from './mapItems'
import { newMap } from '../../../../designSystem/mockMaps'
import { makeBiomeShape } from './mapShapes'
import { profileOf } from './HeightProfile'

const ring = (cx: number, cy: number, r: number): Array<[number, number]> => [[cx - r, cy - r], [cx + r, cy - r], [cx + r, cy + r], [cx - r, cy + r]]
const contour = (id: string, cx: number, cy: number, r: number, height: number): MapShape => ({ ...makeBiomeShape(id, 'terrain', ring(cx, cy, r), null, false), contour: { height } })
const flat = (h: number) => () => h

describe('the step between contours', () => {
  it('is a round number, about a twentieth of the level’s range, unless the map has its own', () => {
    expect([niceStep(100), niceStep(150), niceStep(400), niceStep(15), niceStep(0.3)]).toEqual([100, 200, 500, 20, 0.2])
    expect(heightStepOf({ level: 'regional', units: 'metric', heightRange: null, heightStep: null })).toBe(100)
    expect(heightStepOf({ level: 'local', units: 'metric', heightRange: null })).toBe(20)
    expect(heightStepOf({ level: 'regional', units: 'metric', heightRange: null, heightStep: 50 })).toBe(50)
  })
})

describe('a contour’s height', () => {
  const outer = contour('c1', 10, 10, 8, 200)
  const inner = contour('c2', 10, 10, 4, 300)
  const shapes = [outer, inner]

  it('the contour round some points is the smallest holding them all', () => {
    expect(contourAround(shapes, [{ x: 10, y: 10 }])?.id).toBe('c2')
    expect(contourAround(shapes, [{ x: 4, y: 10 }])?.id).toBe('c1')
    expect(contourAround(shapes, [{ x: 10, y: 10 }, { x: 4, y: 10 }])?.id).toBe('c1')
    expect(contourAround(shapes, [{ x: 30, y: 30 }])).toBeNull()
    expect(contourAround(shapes, [{ x: 10, y: 10 }], 'c2')?.id).toBe('c1')
  })

  it('is a step above the one round it, or a step below for a hollow; with none round it, a step from the land there', () => {
    const pts = ring(10, 10, 1).map(([x, y]) => ({ x, y }))
    expect(contourHeight(shapes, pts, 100, flat(0))).toBe(400)
    expect(contourHeight(shapes, pts, 100, flat(0), true)).toBe(200)
    const away = ring(40, 40, 2).map(([x, y]) => ({ x, y }))
    expect(contourHeight(shapes, away, 100, flat(130))).toBe(200)
    expect(contourHeight(shapes, away, 100, flat(130), true)).toBe(0)
  })

  it('is a hollow when it is lower than the one round it, or than the land when none is round it', () => {
    expect(isHollow(inner, shapes, flat(0))).toBe(false)
    expect(isHollow({ ...inner, contour: { height: 100 } }, shapes, flat(0))).toBe(true)
    expect(isHollow(contour('c3', 40, 40, 2, -50), shapes, flat(0))).toBe(true)
  })
})

describe('contours and spot heights on a map', () => {
  const map = () => newMap('map_a', { title: 'Vale', level: 'regional', width: 40, height: 30 }, 0)

  it('are made on the land, with no biome; a spot height is a little diamond round its point', () => {
    const c = addContour(map(), ring(10, 10, 4), 300, () => 'x')!
    const made = c.change.draft.shapes.find(s => s.id === c.id)!
    expect(made).toMatchObject({ type: 'biome', layerId: 'terrain', biome: null, contour: { height: 300 } })
    expect(isContour(made) && !isSpot(made)).toBe(true)
    const s = addSpot(c.change.draft, 20, 12, 840, () => 'y')!
    const spot = s.change.draft.shapes.find(x => x.id === s.id)!
    expect(spot.contour).toEqual({ height: 840, spot: true })
    expect(spotAt(spot)).toEqual({ x: 20, y: 12 })
    expect(spot.points.map(p => [p.x, p.y])).toEqual(spotPoints(20, 12))
    expect(addContour(map(), [[1, 1], [2, 2]], 100)).toBeNull()
  })

  it('are no places, though a spot height may have a name', () => {
    const spot = { ...makeBiomeShape('spt_1', 'terrain', spotPoints(5, 5), null, false), contour: { height: 900, spot: true }, name: 'Kesh Rise' }
    expect(isPlace(spot)).toBe(false)
    const draft = { ...map(), shapes: [spot] }
    expect(placeOf(draft, { kind: 'shape', id: 'spt_1' })).toBeNull()
  })

  it('are picked only while they are shown: a contour by its line (the land inside it is picked as ever), a spot height by its point', () => {
    const area: MapShape = makeBiomeShape('bio_1', 'terrain', ring(10, 10, 9), 'forest', false)
    const draft = { ...map(), shapes: [area, contour('cnt_1', 10, 10, 4, 300), { ...makeBiomeShape('spt_1', 'terrain', spotPoints(20, 20), null, false), contour: { height: 50, spot: true } }] }
    expect(hitItem(draft, 14, 10)).toEqual({ kind: 'shape', id: 'bio_1' })
    expect(hitItem(draft, 14, 10, 0.3, 0.5)).toEqual({ kind: 'shape', id: 'cnt_1' })
    expect(hitItem(draft, 10, 10, 0.3, 0.5)).toEqual({ kind: 'shape', id: 'bio_1' })
    expect(hitItem(draft, 20.2, 20, 0.3, 0.5)).toEqual({ kind: 'shape', id: 'spt_1' })
    expect(hitItem(draft, 20.2, 20)).toBeNull()
  })
})

describe('the height profile of a path', () => {
  it('reads the land at evenly spaced points along the path, by distance', () => {
    const samples = profileOf([[0, 0], [10, 0], [10, 10]], (x, y) => x + y, 4)
    expect(samples.map(s => s.d)).toEqual([0, 5, 10, 15, 20])
    expect(samples.map(s => s.h)).toEqual([0, 5, 10, 15, 20])
    expect(profileOf([[1, 1]], () => 0)).toEqual([])
    expect(profileOf([[1, 1], [1, 1]], () => 0)).toEqual([])
  })
})
