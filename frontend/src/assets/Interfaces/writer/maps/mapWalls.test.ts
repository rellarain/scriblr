import { describe, expect, it } from 'vitest'
import type { MapOpening, MapShape } from '../../../../api/types'
import type { StoryPoint } from '../characters/story'
import { addOpening, addTemplateShape } from './mapItems'
import { draftOf } from './mapModel'
import { removePoint } from './mapShapes'
import { newMap } from '../../../../designSystem/mockMaps'
import {
  defaultWall, holdsOpenings, isGap, isRoom, isThickWall, joinsWords, openingStateAt, placedOpenings, roomsBeside, setStateFrom, wallColour, wallGaps,
} from './mapWalls'

// ST6: walls, pure. A hall (2,2)-(8,6) and a kitchen (8,2)-(12,6) share the edge x = 8; the hall's door on that edge cuts the kitchen's wall too.
const pt = (x: number, y: number) => ({ x, y, smooth: false, hx: null, hy: null })
const square = (x0: number, y0: number, x1: number, y1: number) => [pt(x0, y0), pt(x1, y0), pt(x1, y1), pt(x0, y1)]
const room = (id: string, name: string, pts: ReturnType<typeof square>, over: Partial<MapShape> = {}): MapShape => ({
  id, layerId: 'terrain', type: 'biome', biome: 'wood', name, points: pts, style: 'solid', color: null, width: 0.25, fill: null, opacity: 1, pattern: 'solid',
  wall: { material: 'brick', height: 3, thickness: 0.25 }, ...over,
})
const door = (over: Partial<MapOpening> = {}): MapOpening => ({ id: 'opn_1', seg: 1, t: 0.5, width: 1, kind: 'door', flip: false, ...over })
// The hall's second edge runs from (8, 2) down to (8, 6).
const hall = room('bio_hall', 'Hall', square(2, 2, 8, 6), { openings: [door()] })
const kitchen = room('bio_kitchen', 'Kitchen', square(8, 2, 12, 6))
const points: StoryPoint[] = [{ id: 'c1', index: 0 }, { id: 's1', index: 1 }, { id: 's2', index: 2 }] as StoryPoint[]
const closedState = () => 'closed' as const

describe('rooms and walls', () => {
  it('knows a room, a thick wall and what holds openings', () => {
    expect(isRoom(hall)).toBe(true)
    expect(isRoom({ ...hall, wall: null })).toBe(false)
    expect(isThickWall({ type: 'region', style: 'wall' })).toBe(true)
    expect(isRoom({ ...hall, type: 'region', style: 'wall' })).toBe(false)
    expect(holdsOpenings({ type: 'line', style: 'wall' })).toBe(true)
    expect(holdsOpenings({ type: 'line', style: 'road' })).toBe(false)
    expect(wallColour({ material: 'brick' })).toBe('#9a4b35')
    expect(defaultWall('imperial')).toEqual({ material: 'stone', height: 10, thickness: 0.25 })
  })

  it('cuts a door into both rooms that share its wall', () => {
    const placed = placedOpenings([hall, kitchen])
    expect(placed).toHaveLength(1)
    expect(placed[0]).toMatchObject({ shapeId: 'bio_hall', x: 8, y: 4 })
    const own = wallGaps(hall, placed, closedState).get(1)!
    expect(own).toEqual([{ from: 0.375, to: 0.625, opening: hall.openings![0], own: true }])
    // The kitchen's fourth edge runs back up from (8, 6) to (8, 2): the same gap, from its side.
    const shared = wallGaps(kitchen, placed, closedState).get(3)!
    expect(shared).toHaveLength(1)
    expect(shared[0]).toMatchObject({ own: false })
    expect(shared[0].from).toBeCloseTo(0.375)
    expect(shared[0].to).toBeCloseTo(0.625)
    // A wall across it, not along it, is not cut.
    const across: MapShape = { ...kitchen, id: 'shp_x', type: 'line', style: 'wall', wall: null, points: [pt(6, 4), pt(10, 4)], width: 0.2 }
    expect(wallGaps(across, placed, closedState).size).toBe(0)
  })

  it('makes no gap for a bricked-up opening or a closed secret door', () => {
    expect(isGap({ kind: 'door' }, 'locked')).toBe(true)
    expect(isGap({ kind: 'door' }, 'bricked')).toBe(false)
    expect(isGap({ kind: 'secret' }, 'closed')).toBe(false)
    expect(isGap({ kind: 'secret' }, 'open')).toBe(true)
    const gaps = wallGaps(hall, placedOpenings([hall]), () => 'bricked').get(1)!
    expect(gaps[0].from).toBe(gaps[0].to)
  })

  it('names the rooms a door joins, the side it swings to first', () => {
    const [p] = placedOpenings([hall, kitchen])
    // Going down the hall's edge at x = 8, the door swings to its left: into the hall.
    expect(roomsBeside([hall, kitchen], p)).toEqual(['Hall', 'Kitchen'])
    expect(joinsWords(roomsBeside([hall], p))).toBe('Hall and the outside')
    expect(roomsBeside([hall, kitchen], { ...p, opening: { ...p.opening, flip: true } })).toEqual(['Kitchen', 'Hall'])
  })
})

describe('an opening over the story', () => {
  it('is as it is from the start until a change at or before the point shown', () => {
    const o = door({ state: 'locked', changes: [{ id: 'a', at: 's2', state: 'bricked' }, { id: 'b', at: 's1', state: 'open' }, { id: 'c', at: 'gone', state: 'closed' }] })
    expect(openingStateAt(o, points, '')).toBe('locked')
    expect(openingStateAt(o, points, 'c1')).toBe('locked')
    expect(openingStateAt(o, points, 's1')).toBe('open')
    expect(openingStateAt(o, points, 's2')).toBe('bricked')
    expect(openingStateAt(door(), points, 's2')).toBe('closed')
  })

  it('sets a state from a point on, and takes a change away that says what was already so', () => {
    let o = setStateFrom(door(), points, '', 'locked', () => 'x')
    expect(o.state).toBe('locked')
    o = setStateFrom(o, points, 's1', 'open', () => 'x1')
    expect(o.changes).toEqual([{ id: 'x1', at: 's1', state: 'open' }])
    o = setStateFrom(o, points, 's1', 'bricked', () => 'x2')
    expect(o.changes).toEqual([{ id: 'x1', at: 's1', state: 'bricked' }])
    o = setStateFrom(o, points, 's1', 'locked', () => 'x3')
    expect(o.changes).toEqual([])
  })
})

describe('building with rooms', () => {
  const plan = () => draftOf({ ...newMap('map_inn', { title: 'Inn', level: 'architectural', width: 16, height: 12 }, 0) })

  it('walls a floor of an indoor material, not grounds', () => {
    const d = plan()
    const wood = addTemplateShape(d, 'biome', square(2, 2, 8, 6), { biome: 'wood' }, () => 'a')!
    expect(wood.change.draft.shapes.find(s => s.id === wood.id)!.wall).toEqual(defaultWall('metric'))
    const grass = addTemplateShape(d, 'biome', square(2, 2, 8, 6), { biome: 'grass' }, () => 'b')!
    expect(grass.change.draft.shapes.find(s => s.id === grass.id)!.wall).toBeUndefined()
  })

  it('puts a door in the edge of a room nearest the click', () => {
    const d = { ...plan(), shapes: [hall, kitchen].map(s => ({ ...s, openings: [] })) }
    const r = addOpening(d, 8.1, 3, 'gate', 1, () => 'g')!
    expect(r.wallId).toBe('bio_hall')
    expect(r.change.draft.shapes.find(s => s.id === 'bio_hall')!.openings).toEqual([{ id: 'opn_g', seg: 1, t: 0.25, width: 1, kind: 'gate', flip: false }])
    // Nowhere near a wall: none.
    expect(addOpening(d, 5, 4, 'door', 1)).toBeNull()
  })

  it('keeps a room\u2019s openings on their edges when its first point is taken away', () => {
    const five = { ...hall, points: [pt(2, 2), pt(8, 2), pt(8, 6), pt(2, 6), pt(2, 4)], openings: [door({ id: 'a', seg: 4, t: 0.5 }), door({ id: 'b', seg: 0, t: 0.5 }), door({ id: 'c', seg: 2, t: 0.5 })] }
    const next = removePoint(five, 0)!
    expect(next.openings!.map(o => [o.id, o.seg, o.t])).toEqual([['a', 3, 0.25], ['b', 3, 0.75], ['c', 1, 0.5]])
  })
})
