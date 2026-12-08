import { describe, expect, it } from 'vitest'
import type { OutlineNode, TimeSystem } from '../../../../api/types'
import { standardSystem } from '../timeSystem'
import { ordinal, storySections, timelineBooks, timelineChapters } from './timeline'

let order = 0
const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, extra: Partial<OutlineNode> = {}) =>
  ({ id, kind, parentId, order: order++, title: id, synopsis: '', draftRef: null, ...extra } as OutlineNode)
const year = (id: string, name: string, link?: TimeSystem['link']): TimeSystem => ({ id, name, units: [{ id: 'year', label: 'Year', kind: 'number', names: [] }, { id: 'moon', label: 'Moon', kind: 'number', names: [] }], link })

const systems: TimeSystem[] = [standardSystem(), year('tides', 'The Tidal Reckoning', { systemId: 'standard', at: 412, equals: 1871 }), year('watch', "Ship's watch")]

// Frost (the Tidal Reckoning): 1 in 412 moon 2, 2 (in an arc) in 412 moon 5, 3 a flashback to 398; Thaw (standard): 1 in 1872, 2 not dated;
// the Merrow (Ship's watch, not linked): 1 in year 3.
const nodes = [
  node('frost', 'book', null, { title: 'Frost', timeSystemId: 'tides' }),
  node('f1', 'chapter', 'frost', { title: 'The orchard keeper' }),
  node('f1s1', 'scene', 'f1', { timeValue: { year: 412, moon: 4 } }), node('f1s2', 'scene', 'f1', { timeValue: { year: 412, moon: 2 } }), node('f1s3', 'scene', 'f1'),
  node('arc', 'arc', 'frost'),
  node('f2', 'chapter', 'arc', { title: '' }), node('f2a', 'act', 'f2'), node('f2s', 'scene', 'f2a', { timeValue: { year: 412, moon: 5 } }),
  node('f3', 'chapter', 'frost', { title: 'The First Frost' }), node('f3s', 'scene', 'f3', { timeValue: { year: 398 } }),
  node('series', 'series', null),
  node('thaw', 'book', 'series', { title: 'Thaw' }),
  node('t1', 'chapter', 'thaw', { title: 'Meltwater' }), node('t1s', 'scene', 't1', { timeValue: { year: 1872, month: 2 } }),
  node('t2', 'chapter', 'thaw', { title: 'Undated' }),
  node('merrow', 'book', null, { title: '', timeSystemId: 'watch' }),
  node('m1', 'chapter', 'merrow', { title: 'Log' }), node('m1s', 'scene', 'm1', { timeValue: { year: 3 } }),
]

describe('the Timeline\'s chapters (SL7)', () => {
  it('lists the books in outline order with the system each is dated in', () => {
    expect(timelineBooks(nodes, systems).map(b => [b.label, b.system.id])).toEqual([['Frost', 'tides'], ['Thaw', 'standard'], ['Book 3', 'watch']])
  })

  it('dates a chapter by its scenes\' earliest time, numbers it across its book, and keeps reading order', () => {
    const chapters = timelineChapters(nodes, systems)
    expect(chapters.map(c => [c.node.id, c.no, c.name, c.read])).toEqual([
      ['f1', 1, 'The orchard keeper', 0], ['f2', 2, 'Chapter 2', 1], ['f3', 3, 'The First Frost', 2], ['t1', 1, 'Meltwater', 3], ['t2', 2, 'Undated', 4], ['m1', 1, 'Log', 5],
    ])
    expect(chapters[0].time).toEqual({ year: 412, moon: 2 })
    expect(chapters[4].time).toBeNull()
  })

  it('marks a chapter read after one that happens later as a flashback, and names the first such chapter', () => {
    const chapters = timelineChapters(nodes, systems)
    expect(chapters.map(c => c.flashback)).toEqual([false, false, true, false, false, false])
    expect(chapters[2].before?.node.id).toBe('f1')
  })

  it('keeps only the books shown', () => {
    expect(timelineChapters(nodes, systems, new Set(['thaw'])).map(c => [c.node.id, c.read])).toEqual([['t1', 0], ['t2', 1]])
  })
})

describe('the Timeline\'s story order (SL7)', () => {
  it('puts chapters dated in linked systems in one order, counted in the first book\'s system, and an unlinked system in its own', () => {
    const { sections, undated } = storySections(timelineChapters(nodes, systems), systems)
    expect(sections.map(s => [s.axis.id, s.linked.map(l => l.system.id)])).toEqual([['tides', ['standard']], ['watch', []]])
    expect(sections[0].chapters.map(c => c.node.id)).toEqual(['f3', 'f1', 'f2', 't1'])
    expect(sections[0].tops).toEqual([398, 412, 412, 413])
    expect(sections[0].linked[0].offset).toBe(412 - 1871)
    expect(sections[1].chapters.map(c => c.node.id)).toEqual(['m1'])
    expect(undated.map(c => c.node.id)).toEqual(['t2'])
  })

  it('counts ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 103].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '103rd'])
  })
})
