import { describe, expect, it } from 'vitest'
import type { OutlineNode, PlotNode } from '../../../../../api/types'
import { glanceSay, placesIn, setHere } from './placeGlance'

const place = (id: string, parentId: string | null): PlotNode => ({ id, kind: 'place', parentId, order: 0, title: id, body: '', keywords: [], customFieldDefs: [] }) as unknown as PlotNode
const node = (id: string, kind: OutlineNode['kind'], placeIds: string[], more: Partial<OutlineNode> = {}): OutlineNode => ({ id, kind, parentId: null, order: 0, title: id, synopsis: '', placeIds, ...more }) as OutlineNode

const PLACES = [place('kesh', null), place('vale', 'kesh'), place('inn', 'vale'), place('sea', null)]
const byId = new Map(PLACES.map(p => [p.id, p]))

describe('a place at a glance (ST4)', () => {
  it('counts what is set there, and in every place it is in', () => {
    const set = setHere([node('s1', 'scene', ['inn']), node('c1', 'chapter', ['vale', 'inn']), node('m1', 'moment', ['sea'], { freeDraft: true }), node('s2', 'scene', [])], byId)
    expect(set.get('inn')?.map(n => n.id)).toEqual(['s1', 'c1'])
    expect(set.get('vale')?.map(n => n.id)).toEqual(['s1', 'c1'])
    expect(set.get('kesh')?.map(n => n.id)).toEqual(['s1', 'c1'])
    // A hidden text is not counted.
    expect(set.has('sea')).toBe(false)
  })

  it('lists the places right inside a place and says it short', () => {
    const children = new Map<string | null, PlotNode[]>([[null, [PLACES[0], PLACES[3]]], ['kesh', [PLACES[1]]]])
    expect(placesIn(children, 'kesh').map(p => p.id)).toEqual(['vale'])
    expect(placesIn(children, null)).toHaveLength(2)
    expect(glanceSay(3, 2)).toBe('3 places, 2 set here')
    expect(glanceSay(1, 0)).toBe('1 place')
    expect(glanceSay(0, 0)).toBe('')
  })
})
