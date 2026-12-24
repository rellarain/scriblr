import { describe, expect, it } from 'vitest'
import type { CharacterDoc, ItemDoc, MapDoc, OutlineNode, PlotNode, TimeMoment } from '../../../../api/types'
import { outlineNode, plotNode } from '../../../../test/workspaceBackend'
import { standardSystem } from '../timeSystem'
import { momentKey } from '../storyTime'
import { NO_FILTER, filterItems, momentsOf, momentTitle, timelineItems } from './timelineItems'

// The Timeline's items (ST10): everything with a time, from where it is kept, at its moment (its own, or its scene's); the moments they make; the filters.

const g = standardSystem()
const systems = [g]
const on = (year: number, month = 0, day = 1): TimeMoment => ({ system: 'standard', values: { year, month, day } })

const OUTLINE: OutlineNode[] = [
  outlineNode('b1', 'book', null, 'Low Water'), outlineNode('b2', 'book', null, 'High Water', 1),
  { ...outlineNode('c1', 'chapter', 'b1', 'The ferry'), times: [on(1884, 2, 1)] },
  { ...outlineNode('s1', 'scene', 'c1', 'The crossing'), time: on(1884, 2, 3), placeIds: ['mill'] },
  { ...outlineNode('c2', 'chapter', 'b2', 'The flood'), times: [] },
  { ...outlineNode('s2', 'scene', 'c2', 'Rising'), time: on(1890, 5, 9) },
]
const PLOT: PlotNode[] = [
  plotNode('el-setting', 'element', null, 'Setting', { element: 'setting' }),
  plotNode('vale', 'place', null, 'Tarrow Vale', { mapId: 'map_vale' }),
  plotNode('mill', 'place', 'vale', 'The Mill', { mapId: 'map_mill', span: { start: on(1840, 4, 1), end: on(1890, 5, 9) } }),
  plotNode('main', 'category', null, 'Main plots', { customFieldDefs: [{ id: 'f1', name: 'Beats' }] }),
  plotNode('heist', 'plotline', 'main', 'The vault job'),
  plotNode('p1', 'plotpoint', 'heist', 'The rope is cut', { fieldId: 'f1', time: on(1884, 2, 3) }),
  plotNode('el-character', 'element', null, 'Character', { element: 'character' }),
  plotNode('cl', 'category', null, 'Cast', { element: 'character' }),
  plotNode('ada', 'plotline', 'cl', 'Ada', { characterId: 'chr_ada' }),
]
const MAPS = [{
  id: 'map_vale', title: 'Tarrow Vale', journeys: [{ id: 'j1', characterId: 'chr_ada', stops: [{ id: 'st1', at: 's2', note: 'by the weir' }] }],
  shapes: [{ id: 'sh1', name: 'The Mill', outlineOf: 'map_mill', history: [{ id: 'chg1', at: 's1', state: 'ruined', note: 'the flood' }, { id: 'span-start', at: '', time: on(1840, 4, 1), state: 'built' }] }],
}] as unknown as MapDoc[]
const CAST = [{ id: 'chr_ada', name: 'Ada', states: [{ id: 'cs1', at: '', time: on(1885, 0, 1), mood: 'wary' }], arc: [], events: [{ id: 'e1', title: 'Born', time: on(1860, 3, 2) }], relationships: [] }] as unknown as CharacterDoc[]
const ITEMS = [{ id: 'itm_key', name: 'The key', holdings: [{ id: 'h1', at: 's1', holders: ['char:chr_ada'] }], states: [] }] as unknown as ItemDoc[]
const items = timelineItems({ outline: OUTLINE, plot: PLOT, maps: MAPS, cast: CAST, items: ITEMS })
const of = (id: string) => items.find(it => it.id === id)

describe('what has a time', () => {
  it('gathers scenes, chapters, plotpoints, spans, map changes, journeys, characters and items, each at its moment', () => {
    expect(of('scene:s1')).toMatchObject({ kind: 'scene', group: 'scenes', moment: on(1884, 2, 3), places: ['mill'], book: 'b1' })
    expect(of('chapter:c1:0')).toMatchObject({ kind: 'chapter', moment: on(1884, 2, 1), places: ['mill'], book: 'b1' })
    expect(of('point:p1')).toMatchObject({ kind: 'plotpoint', group: 'custom', line: 'heist', open: { plot: 'p1' } })
    expect(of('span:mill')).toMatchObject({ kind: 'span', group: 'setting', moment: on(1840, 4, 1), end: on(1890, 5, 9) })
    // A change at a scene is at the scene's time; a place's span changes are its bar already.
    expect(of('change:map_vale:sh1:chg1')).toMatchObject({ kind: 'change', moment: on(1884, 2, 3), label: 'The Mill ruined: the flood', book: 'b1' })
    expect(items.some(it => it.id.includes('span-start'))).toBe(false)
    expect(of('stop:map_vale:j1:st1')).toMatchObject({ group: 'character', moment: on(1890, 5, 9), characters: ['chr_ada'], book: 'b2', open: { plot: 'ada' } })
    expect(of('state:chr_ada:cs1')).toMatchObject({ moment: on(1885, 0, 1), label: 'Ada: wary' })
    expect(of('event:chr_ada:e1')).toMatchObject({ moment: on(1860, 3, 2) })
    expect(of('holding:itm_key:h1')).toMatchObject({ group: 'items', label: 'The key: with Ada', characters: ['chr_ada'] })
  })

  it('makes a moment of each time something is at, in time order, a span at its start and its end', () => {
    const moments = momentsOf(items, systems)
    expect(moments.map(m => momentTitle(systems, m.moment))[0]).toMatch(/1840/)
    const crossing = moments.find(m => m.key === momentKey(on(1884, 2, 3)))!
    expect(crossing.items.map(it => it.id).sort()).toEqual(['change:map_vale:sh1:chg1', 'holding:itm_key:h1', 'point:p1', 'scene:s1'])
    const end = moments.find(m => m.key === momentKey(on(1890, 5, 9)))!
    expect(end.items.map(it => it.id)).toContain('span:mill')
    for (let i = 1; i < moments.length; i += 1) expect(moments[i].key).not.toBe(moments[i - 1].key)
  })
})

describe('the filters', () => {
  const ctx = { systems, plot: PLOT, eras: [{ id: 'era1', name: 'The eighties', start: on(1880), end: on(1889, 11, 31) }] }
  const ids = (f: Partial<typeof NO_FILTER>) => filterItems(items, { ...NO_FILTER, ...f }, ctx).map(it => it.id).sort()
  it('keeps an element or the scenes, a plotline, a place (and the places in it), a character, a book or an era', () => {
    expect(ids({ groups: ['scenes'] })).toEqual(['chapter:c1:0', 'scene:s1', 'scene:s2'])
    expect(ids({ line: 'heist' })).toEqual(['point:p1'])
    expect(ids({ place: 'vale' })).toEqual(expect.arrayContaining(['scene:s1', 'span:mill', 'stop:map_vale:j1:st1']))
    expect(ids({ character: 'chr_ada' })).toEqual(['event:chr_ada:e1', 'holding:itm_key:h1', 'state:chr_ada:cs1', 'stop:map_vale:j1:st1'])
    expect(ids({ book: 'b2' })).toEqual(['scene:s2', 'stop:map_vale:j1:st1'])
    // An era keeps what is in it, and a span that crosses it.
    expect(ids({ era: 'era1' })).toEqual(['change:map_vale:sh1:chg1', 'chapter:c1:0', 'holding:itm_key:h1', 'point:p1', 'scene:s1', 'span:mill', 'state:chr_ada:cs1'])
  })
})
