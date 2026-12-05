import { describe, expect, it } from 'vitest'
import type { MapPlaceChange, MapShape, MapShapePoint } from '../../../../api/types'
import type { StoryPoint } from '../characters/story'
import { addChange, builtAt, changeText, draftAt, draftFromAt, editChange, momentsOf, placeAt, plainChange, removeChange, shapeFromAt, thereFromStart } from './mapHistory'
import type { MapDraft } from './mapModel'

const pt = (x: number, y: number): MapShapePoint => ({ x, y, smooth: false, hx: null, hy: null })
const POINTS: StoryPoint[] = ['c1', 'c2', 'c3', 'c4'].map((id, index) => ({ id, kind: 'chapter', title: `Chapter ${index + 1}`, label: `Book > Chapter ${index + 1}`, index }))
const SQUARE = [pt(2, 2), pt(4, 2), pt(4, 4), pt(2, 4)]
const WIDE = [pt(1, 2), pt(6, 2), pt(6, 4), pt(1, 4)]
const change = (id: string, at: string, state: MapPlaceChange['state'], points: MapShapePoint[] = [], note = ''): MapPlaceChange => ({ id, at, state, note, points })
const mill = (history: MapPlaceChange[] = []): MapShape => ({
  id: 'mill', layerId: 'shapes', type: 'region', points: SQUARE, style: 'solid', color: null, width: 0.25, fill: null, opacity: 0.4, pattern: 'solid', name: 'The Mill', history,
})
const road: MapShape = { ...mill(), id: 'road', name: 'Road', history: undefined }
const draft = (shapes: MapShape[]): MapDraft => ({ shapes } as unknown as MapDraft)
let n = 0
const ids = () => `n${++n}`

describe('a place over the story (M3)', () => {
  it('is there from the start, then as the last change at or before the point says', () => {
    const shape = mill([change('a', 'c2', 'changed', WIDE, 'a new wing'), change('b', 'c3', 'ruined', [], 'the fire'), change('c', 'c4', 'gone')])
    expect(placeAt(shape, POINTS, '')).toMatchObject({ state: 'standing', change: null, points: SQUARE })
    expect(placeAt(shape, POINTS, 'c1').points).toBe(SQUARE)
    expect(placeAt(shape, POINTS, 'c2')).toMatchObject({ state: 'standing', points: WIDE })
    expect(placeAt(shape, POINTS, 'c2').change?.id).toBe('a')
    expect(placeAt(shape, POINTS, 'c3')).toMatchObject({ state: 'ruined', points: WIDE })
    expect(placeAt(shape, POINTS, 'c4').state).toBe('absent')
    expect(thereFromStart(shape, POINTS)).toBe(true)
  })

  it('is not there before it is built, and a change at a point the outline no longer has is left out', () => {
    const shape = mill([change('a', 'c3', 'built'), change('x', 'gone-chapter', 'gone')])
    expect(thereFromStart(shape, POINTS)).toBe(false)
    expect(placeAt(shape, POINTS, '').state).toBe('absent')
    expect(placeAt(shape, POINTS, 'c2').state).toBe('absent')
    expect(placeAt(shape, POINTS, 'c3').state).toBe('standing')
    expect(placeAt(shape, POINTS, 'c4').state).toBe('standing')
  })

  it('shows the map at a point: places not there left out, a ruined one faded, a changed one in its shape', () => {
    const d = draft([mill([change('a', 'c2', 'changed', WIDE), change('b', 'c3', 'ruined')]), road, { ...road, id: 'bridge', history: [change('c', 'c3', 'built')] }])
    expect(draftAt(d, POINTS, '')).toBe(d)
    const two = draftAt(d, POINTS, 'c2')
    expect(two.shapes.map(s => s.id)).toEqual(['mill', 'road'])
    expect(two.shapes[0].points).toBe(WIDE)
    const three = draftAt(d, POINTS, 'c3')
    expect(three.shapes.map(s => s.id)).toEqual(['mill', 'road', 'bridge'])
    expect(three.shapes[0]).toMatchObject({ ruined: true, style: 'dashed', opacity: 0.4 * 0.45 })
  })

  it('puts what is changed on the map shown at a point back: a new shape into the change, the rest on the place', () => {
    const shape = mill([change('a', 'c2', 'changed', WIDE)])
    const moved = { ...shape, points: WIDE.map(p => ({ ...p, x: p.x + 1 })) }
    const back = shapeFromAt(shape, moved, POINTS, 'c3')
    expect(back.points).toBe(SQUARE)
    expect(back.history?.[0].points[0].x).toBe(2)
    // Before the change, the place's own shape changes.
    expect(shapeFromAt(shape, { ...shape, points: WIDE }, POINTS, 'c1').points).toBe(WIDE)
    // A ruined place keeps everything but its points.
    const ruined = mill([change('b', 'c2', 'ruined')])
    const shownRuined = draftAt(draft([ruined]), POINTS, 'c2').shapes[0]
    const back2 = shapeFromAt(ruined, { ...shownRuined, points: WIDE }, POINTS, 'c2')
    expect(back2).toMatchObject({ style: 'solid', opacity: 0.4, points: WIDE })
    expect(back2).not.toHaveProperty('ruined')
  })

  it('keeps the places not shown at a point, takes away one taken away there, and builds a new one there', () => {
    const d = draft([mill([change('c', 'c3', 'gone')]), road])
    const shown = draftAt(d, POINTS, 'c3')
    const edited = draft([...shown.shapes.filter(s => s.id !== 'road'), { ...road, id: 'well', name: 'Well' }])
    const back = draftFromAt(d, edited, POINTS, 'c3', ids)
    expect(back.shapes.map(s => s.id)).toEqual(['mill', 'well'])
    expect(back.shapes[1].history).toEqual([{ id: expect.stringMatching(/^chg_/), at: 'c3', state: 'built', note: '', points: [] }])
    expect(builtAt(road, '', ids)).toBe(road)
  })

  it('adds, edits and takes away changes; a change of shape starts from the shape there', () => {
    let shape = addChange(mill(), POINTS, 'c2', ids)
    expect(shape.history).toHaveLength(1)
    expect(shape.history![0]).toMatchObject({ at: 'c2', state: 'changed', note: '' })
    expect(shape.history![0].points).toEqual(SQUARE)
    const id = shape.history![0].id
    shape = editChange(shape, id, { state: 'ruined', note: '  the flood' })
    expect(shape.history![0]).toMatchObject({ state: 'ruined', points: [] })
    expect(changeText(shape.history![0], POINTS)).toBe('From Chapter 2: ruined, the flood')
    const plain = mill()
    expect(addChange(plain, POINTS, '', ids)).toBe(plain)
    const shaped = mill([change('a', 'c2', 'changed', WIDE)])
    expect(plainChange(shaped, 'a').history![0].points).toEqual([])
    expect(removeChange(shaped, 'a').history).toEqual([])
  })

  it('lists the points where something on the map changes, with what', () => {
    const d = draft([mill([change('a', 'c3', 'ruined', [], 'the fire')]), { ...road, history: [change('b', 'c3', 'built'), change('c', 'c1', 'changed')] }])
    expect(momentsOf(d, POINTS)).toEqual([
      { at: 'c1', label: 'Chapter 1', what: 'Road changed' },
      { at: 'c3', label: 'Chapter 3', what: 'The Mill ruined: the fire; Road built' },
    ])
  })
})
