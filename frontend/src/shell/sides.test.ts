import { describe, expect, it } from 'vitest'
import { railsBySide } from './sides'
import { stripRuns, stripSummary } from '../schedule/roleEntries'
import type { Entry } from '../schedule/roleCalendar'

describe('railsBySide: where the side interfaces go', () => {
  it('puts each rail on the side the user picked, and shows it only to whom it belongs', () => {
    expect(railsBySide({ aui: true, hui: true }, { hui: 'left', aui: 'right' })).toEqual({ left: ['hui'], right: ['aui'] })
    expect(railsBySide({ aui: false, hui: true }, { hui: 'left', aui: 'right' })).toEqual({ left: ['hui'], right: [] })
    expect(railsBySide({ aui: true, hui: false }, { hui: 'right', aui: 'left' })).toEqual({ left: ['aui'], right: [] })
  })

  it('keeps AUI outermost when both are on one side', () => {
    expect(railsBySide({ aui: true, hui: true }, { hui: 'right', aui: 'right' })).toEqual({ left: [], right: ['aui', 'hui'] })
    expect(railsBySide({ aui: true, hui: true }, { hui: 'left', aui: 'left' })).toEqual({ left: ['aui', 'hui'], right: [] })
  })
})

const entry = (role: Entry['role'], startSlot: number, endSlot: number, over: Partial<Entry> = {}): Entry => ({
  id: `${role}-${startSlot}`, role, title: role, sub: '', date: '2026-12-06', startSlot, endSlot, allDay: false, source: { kind: 'block', blockId: 'b', repeats: false }, ...over,
})

describe("the Schedule strip's runs", () => {
  it("turns the day's timed entries into runs of slots by role, the first role in order holding an overlap", () => {
    const runs = stripRuns([entry('helper', 66, 90), entry('writing', 42, 54), entry('admin', 84, 96), entry('learning', 57, 63)], '2026-12-06')
    expect(runs).toEqual([
      { role: 'writing', start: 42, end: 54 }, { role: 'learning', start: 57, end: 63 }, { role: 'helper', start: 66, end: 90 }, { role: 'admin', start: 90, end: 96 },
    ])
    expect(stripSummary(runs)).toBe('Writing 07:00 to 09:00, Learning 09:30 to 10:30, Helper 11:00 to 15:00, Admin 15:00 to 16:00')
  })

  it('leaves out whole-day entries and other days', () => {
    expect(stripRuns([entry('reading', 0, 144, { allDay: true }), entry('writing', 42, 54, { date: '2026-12-07' })], '2026-12-06')).toEqual([])
    expect(stripSummary([])).toBe('nothing scheduled')
  })
})
