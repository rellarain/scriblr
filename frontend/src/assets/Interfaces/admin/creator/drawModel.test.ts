import { describe, expect, it } from 'vitest'
import type { CreatorArea, CreatorPart } from '../../../../api/types'
import { CREATOR_AREAS } from '../../../../api/types'
import { defaultLook } from '../../writer/characters/creator/look'
import { layoutOf } from '../../writer/characters/creator/render'
import { starterLibrary } from '../../writer/characters/creator/starterSet'
import {
  addShape, followArea, insertPoint, moveShape, movePoint, moveToArea, moveWhole, pinGroups, pinPoints, removePoint, removeShape, shapeFrom, toggleCorner, unpinGroup,
  unpinPoints,
} from './drawModel'

const lib = starterLibrary()
const layout = layoutOf(lib, defaultLook())
// Points are kept to ten-thousandths of their frame, so a place on the figure comes back within a hundredth or two of a unit.
const near = (a: number[], b: number[], d = 1) => { expect(a[0]).toBeCloseTo(b[0], d); expect(a[1]).toBeCloseTo(b[1], d) }
const part = (extra: Partial<CreatorPart> = {}): CreatorPart => ({ id: 'top.new', name: 'New part', category: 'top', area: 'torso', paired: true, z: 10.6, slot: 'cloth1', shapes: [], ...extra })
const tri = (area: CreatorArea = 'torso') => ({ points: [[0.2, 0.2], [0.8, 0.2], [0.5, 0.8]] as Array<[number, number]>, tone: 'base' as const, ...(area === 'torso' ? {} : { area }) })
const placeOf = (p: CreatorPart, si: number, i: number, k: 1 | -1 = 1) => layout.place(p.shapes[si].points[i], p.shapes[si].pins?.[String(i)], p.shapes[si].area ?? p.area, k)

describe("the Designer's drawing (C4b)", () => {
  it('turns a place on the figure into an area’s frame and back, on either side', () => {
    for (const area of CREATOR_AREAS) {
      for (const k of [1, -1] as const) {
        const at = layout.frame(area, k)(0.4, 0.3)
        near(layout.unframe(area, k)(at[0], at[1]), [0.4, 0.3], 6)
      }
    }
  })

  it('draws a shape from places on the figure, in the area chosen, with its corners; on the left of a mirrored part, for the left only', () => {
    const at = (u: number, v: number) => layout.frame('upperArm', 1)(u, v)
    const shape = shapeFrom([{ at: at(0, 0.1), corner: true }, { at: at(1, 0.5), corner: false }, { at: at(-1, 0.9), corner: false }], 'upperArm', part(), layout, 'shadow')
    expect(shape).toMatchObject({ tone: 'shadow', area: 'upperArm' })
    expect(shape.points.map(p => p.length)).toEqual([3, 2, 2])
    near(shape.points[1], [1, 0.5], 2)
    expect(shapeFrom([{ at: [110, 200], corner: false }, { at: [120, 200], corner: false }, { at: [115, 220], corner: false }], 'torso', part(), layout, 'base').area).toBeUndefined()
    const left = layout.frame('thigh', -1)
    const l = shapeFrom([0.1, 0.5, 0.9].map(v => ({ at: left(0.5, v), corner: false })), 'thigh', part(), layout, 'base', -1)
    expect(l.side).toBe('L')
    near(l.points[0], [0.5, 0.1], 2)
  })

  it('moves a point, a pinned point (in the frame it is pinned to) and a whole shape', () => {
    let p = addShape(part(), tri())
    p = movePoint(p, 0, 1, [130, 210], layout)
    near(placeOf(p, 0, 1), [130, 210])
    const pinned = addShape(part(), { ...tri(), pins: { '0': { area: 'thigh', u: 0, v: 0.1 }, '2': { landmark: 'eye', du: 0, dv: 0 } } })
    const moved = movePoint(movePoint(pinned, 0, 0, [140, 400], layout), 0, 2, [104, 70], layout)
    expect(moved.shapes[0].points[0]).toEqual(pinned.shapes[0].points[0])
    near(placeOf(moved, 0, 0), [140, 400])
    near(placeOf(moved, 0, 2), [104, 70])
    expect(moved.shapes[0].pins?.['2']).toMatchObject({ landmark: 'eye' })
    const before = [0, 1, 2].map(i => placeOf(p, 0, i))
    const whole = moveWhole(p, 0, 5, -3, layout)
    before.forEach((b, i) => near(placeOf(whole, 0, i), [b[0] + 5, b[1] - 3]))
  })

  it('puts a point in halfway and takes one out, keeping the pins on their points; a shape keeps three', () => {
    const p = addShape(part(), { ...tri(), pins: { '2': { area: 'neck', u: 0, v: 1 } } })
    const more = insertPoint(p, 0, 0)
    expect(more.shapes[0].points).toHaveLength(4)
    near(more.shapes[0].points[1], [0.5, 0.2], 2)
    expect(Object.keys(more.shapes[0].pins ?? {})).toEqual(['3'])
    const less = removePoint(more, 0, 1)
    expect(less.shapes[0].points).toEqual(p.shapes[0].points)
    expect(less.shapes[0].pins).toEqual({ '2': { area: 'neck', u: 0, v: 1 } })
    expect(removePoint(p, 0, 0)).toBe(p)
    const unpinned = removePoint(insertPoint(p, 0, 1), 0, 3)
    expect(unpinned.shapes[0].pins).toBeUndefined()
    expect(toggleCorner(p, 0, 1).shapes[0].points[1]).toEqual([0.8, 0.2, 1])
    expect(toggleCorner(toggleCorner(p, 0, 1), 0, 1).shapes[0].points[1]).toEqual([0.8, 0.2])
  })

  it('moves a shape to another area, or the part to follow another, keeping the drawing where it is', () => {
    const p = addShape(addShape(part(), tri()), tri('thigh'))
    const before = [0, 1, 2].map(i => placeOf(p, 0, i))
    const onArm = moveToArea(p, 0, 'upperArm', layout)
    expect(onArm.shapes[0].area).toBe('upperArm')
    before.forEach((b, i) => near(placeOf(onArm, 0, i), b))
    expect(moveToArea(onArm, 0, 'torso', layout).shapes[0].area).toBeUndefined()
    const followsNeck = followArea(p, 'neck', layout)
    expect(followsNeck.area).toBe('neck')
    before.forEach((b, i) => near(placeOf(followsNeck, 0, i), b))
    expect(followsNeck.shapes[1]).toEqual(p.shapes[1])
  })

  it('orders and deletes shapes', () => {
    const p = addShape(addShape(part(), { ...tri(), name: 'a' }), { ...tri(), name: 'b' })
    expect(moveShape(p, 0, 1).shapes.map(s => s.name)).toEqual(['b', 'a'])
    expect(moveShape(p, 1, 1)).toBe(p)
    expect(removeShape(p, 0).shapes.map(s => s.name)).toEqual(['b'])
  })

  it('pins chosen points to another area or a face landmark where they are, and lets them go where they are (C4c)', () => {
    const p = addShape(part(), tri())
    const before = [0, 1, 2].map(i => placeOf(p, 0, i))
    const toThigh = pinPoints(p, 0, [0, 2], { area: 'thigh' }, layout)
    expect(toThigh.shapes[0].pins?.['0']).toMatchObject({ area: 'thigh' })
    expect(toThigh.shapes[0].pins?.['2']).toMatchObject({ area: 'thigh' })
    before.forEach((b, i) => near(placeOf(toThigh, 0, i), b))
    const toEye = pinPoints(toThigh, 0, [1], { landmark: 'eye' }, layout)
    expect(toEye.shapes[0].pins?.['1']).toMatchObject({ landmark: 'eye' })
    near(placeOf(toEye, 0, 1), before[1])
    const groups = pinGroups(toEye, a => (a === 'thigh' ? 'Thigh' : a))
    expect(groups.map(g => [g.name, g.points.length])).toEqual([['Thigh', 2], ['Eye (the face)', 1]])
    // Pinned to its own area, a point is not pinned at all.
    const own = pinPoints(toEye, 0, [0], { area: 'torso' }, layout)
    expect(own.shapes[0].pins?.['0']).toBeUndefined()
    near(placeOf(own, 0, 0), before[0])
    // Let go, each stays where it is, in the shape's frame.
    const free = unpinGroup(toEye, groups[0], layout)
    expect(Object.keys(free.shapes[0].pins ?? {})).toEqual(['1'])
    before.forEach((b, i) => near(placeOf(free, 0, i), b))
    const none = unpinPoints(free, 0, [1], layout)
    expect(none.shapes[0].pins).toBeUndefined()
    before.forEach((b, i) => near(placeOf(none, 0, i), b))
  })

  it('keeps a point of a shape that hugs where it is put, hanging cloth and a sleeve past the elbow too (FG4)', () => {
    // The points of a hugging shape are placed along the body as the shape hangs, so a move goes through the layout with the shape.
    const coat = part({ shapes: [{ points: [[0, 0.2, 1], [1.15, 0.2, 1], [1.15, 1.4, 1], [0, 1.4, 1]], tone: 'base', hug: true, hang: 0.9, flare: 0.1 }] })
    const at = (p: CreatorPart, si: number, i: number) => layout.place(p.shapes[si].points[i], p.shapes[si].pins?.[String(i)], p.shapes[si].area ?? p.area, 1, p.shapes[si])
    const moved = movePoint(coat, 0, 2, [190, 520], layout)
    near(at(moved, 0, 2), [190, 520])
    expect(moved.shapes[0]).toMatchObject({ hug: true, hang: 0.9, flare: 0.1 })
    const whole = moveWhole(coat, 0, 3, 5, layout)
    for (const i of [0, 1, 2, 3]) near(at(whole, 0, i), [at(coat, 0, i)[0] + 3, at(coat, 0, i)[1] + 5])
    // A long sleeve's end is pinned to the forearm: it moves in the forearm's frame, and is let go where it is.
    const sleeve = lib.parts.find(p => p.id === 'top.longsleeve')!
    const si = sleeve.shapes.findIndex(s => s.area === 'upperArm')
    const cuff = at(sleeve, si, 5)
    const dragged = movePoint(sleeve, si, 5, [cuff[0] + 4, cuff[1] - 6], layout)
    expect(dragged.shapes[si].pins?.['5']).toMatchObject({ area: 'foreArm' })
    near(at(dragged, si, 5), [cuff[0] + 4, cuff[1] - 6])
    near(at(unpinPoints(sleeve, si, [5], layout), si, 5), cuff)
  })
})
