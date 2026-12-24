import { describe, expect, it } from 'vitest'
import type { OutlineNode, TimeSystem } from '../../../../api/types'
import { standardSystem } from '../timeSystem'
import { ordinal, storySections, timelineBooks, timelineChapters } from './timeline'

let order = 0
const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, extra: Partial<OutlineNode> = {}) =>
  ({ id, kind, parentId, order: order++, title: id, synopsis: '', draftRef: null, ...extra } as OutlineNode)

// The Tidal Reckoning: years of 13 moons of 28 days, anchored: its 412, first moon, first day is 1 January 1871. Ship's watch: years only, not
// anchored (its year 3 is three years from the start of time).
const tides: TimeSystem = {
  id: 'tides', name: 'The Tidal Reckoning', baseLength: 24,
  units: [{ id: 'year', label: 'Year', kind: 'number', names: [], holds: 13 }, { id: 'moon', label: 'Moon', kind: 'number', names: [], holds: 28, start: 1 }, { id: 'day', label: 'Day', kind: 'number', names: [], start: 1 }],
  anchor: { system: 'standard', at: { year: 412, moon: 1, day: 1 }, equals: { year: 1871, month: 0, day: 1 } },
}
const watch: TimeSystem = { id: 'watch', name: "Ship's watch", baseLength: 24 * 365, units: [{ id: 'year', label: 'Year', kind: 'number', names: [] }] }
const systems: TimeSystem[] = [standardSystem(), tides, watch]
const t = (system: string, values: Record<string, number>) => ({ time: { system, values } })

// Frost: 1 in 412 moon 2 (its earliest scene), 2 (in an arc) in 412 moon 5, 3 a flashback to 398; Thaw: 1 in March 1872, 2 not dated; the
// third book: 1 in the watch's year 3.
const nodes = [
  node('frost', 'book', null, { title: 'Frost' }),
  node('f1', 'chapter', 'frost', { title: 'The orchard keeper' }),
  node('f1s1', 'scene', 'f1', t('tides', { year: 412, moon: 4, day: 1 })), node('f1s2', 'scene', 'f1', t('tides', { year: 412, moon: 2, day: 1 })), node('f1s3', 'scene', 'f1'),
  node('arc', 'arc', 'frost'),
  node('f2', 'chapter', 'arc', { title: '' }), node('f2a', 'act', 'f2'), node('f2s', 'scene', 'f2a', t('tides', { year: 412, moon: 5, day: 1 })),
  node('f3', 'chapter', 'frost', { title: 'The First Frost' }), node('f3s', 'scene', 'f3', t('tides', { year: 398, moon: 1, day: 1 })),
  node('series', 'series', null),
  node('thaw', 'book', 'series', { title: 'Thaw' }),
  node('t1', 'chapter', 'thaw', { title: 'Meltwater' }), node('t1s', 'scene', 't1', t('standard', { year: 1872, month: 2, day: 1 })),
  node('t2', 'chapter', 'thaw', { title: 'Undated' }),
  node('merrow', 'book', null, { title: '' }),
  node('m1', 'chapter', 'merrow', { title: 'Log' }), node('m1s', 'scene', 'm1', t('watch', { year: 3 })),
]

describe('the Timeline\'s chapters (SL7, ST9)', () => {
  it('lists the books in outline order', () => {
    expect(timelineBooks(nodes, systems).map(b => b.label)).toEqual(['Frost', 'Thaw', 'Book 3'])
  })

  it('dates a chapter by its scenes\' earliest time, numbers it across its book, and keeps reading order', () => {
    const chapters = timelineChapters(nodes, systems)
    expect(chapters.map(c => [c.node.id, c.no, c.name, c.read])).toEqual([
      ['f1', 1, 'The orchard keeper', 0], ['f2', 2, 'Chapter 2', 1], ['f3', 3, 'The First Frost', 2], ['t1', 1, 'Meltwater', 3], ['t2', 2, 'Undated', 4], ['m1', 1, 'Log', 5],
    ])
    expect(chapters[0].time).toEqual({ system: 'tides', values: { year: 412, moon: 2, day: 1 } })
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

describe('the Timeline\'s story order (ST9)', () => {
  it('puts every dated chapter in one order across the calendars, with a row of labels for each calendar used', () => {
    const { sections, undated } = storySections(timelineChapters(nodes, systems), systems)
    expect(sections).toHaveLength(1)
    expect(sections[0].chapters.map(c => c.node.id)).toEqual(['m1', 'f3', 'f1', 'f2', 't1'])
    expect(sections[0].rows.map(r => [r.system.id, r.labels])).toEqual([
      ['watch', ['3', null, null, null, null]],
      ['tides', [null, '398', '412', '412', null]],
      ['standard', [null, null, null, null, '1872']],
    ])
    expect(undated.map(c => c.node.id)).toEqual(['t2'])
  })

  it('counts ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 103].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '103rd'])
  })
})
