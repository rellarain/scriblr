import { describe, expect, it } from 'vitest'
import type { TrainingProgress } from '../../../api/types'
import { emptyProgress } from '../../../designSystem/mockLearning'
import type { RoleBlock } from '../../../schedule/roleCalendar'
import { courseMinutes, courseTimeText, dayMinutes, hoursText, localSlot, minutesOn, studyMinutes, timeText, weekMinutes } from './learningTime'

const progress = (): TrainingProgress => ({
  ...emptyProgress(),
  time: {
    scenes: {
      '2026-11-30': { learning: [54, 55, 56], writer: [56, 57] }, // Monday: 09:00-09:40, 09:20 in both
      '2026-12-02': { learning: [], writer: [80] },
      '2026-11-20': { learning: [10], writer: [] }, // the week before
    },
    close: { '2026-11-30': { learning: [90, 91], writer: [] } },
  },
})

const block = (over: Partial<RoleBlock>): RoleBlock => ({
  id: 'b1', role: 'learning', kind: 'study', title: '', date: '2026-11-30', startSlot: 60, endSlot: 66, allDay: false,
  recurrence: null, pauses: [], skipped: [], overrides: {}, note: '', ...over,
})

describe('learning time (LUI L6)', () => {
  it('counts a 10-minute block once, in Learning or the Writer, and says how much was in the Writer', () => {
    expect(dayMinutes({ learning: [54, 55, 56], writer: [56, 57] })).toEqual({ minutes: 40, writer: 20 })
    expect(dayMinutes(undefined)).toEqual({ minutes: 0, writer: 0 })
  })

  it('adds up a course’s days, all of them or between two dates', () => {
    expect(courseMinutes(progress(), 'scenes')).toEqual({ minutes: 60, writer: 30 })
    expect(courseMinutes(progress(), 'scenes', '2026-11-30', '2026-12-06')).toEqual({ minutes: 50, writer: 30 })
    expect(courseMinutes(progress(), 'nope')).toEqual({ minutes: 0, writer: 0 })
  })

  it('adds every course together for a day, and for each day of a week', () => {
    expect(minutesOn(progress(), '2026-11-30')).toBe(60)
    expect(weekMinutes(progress(), '2026-11-30').map(d => d.minutes)).toEqual([60, 0, 10, 0, 0, 0, 0])
    expect(weekMinutes(progress(), '2026-11-30')[6].date).toBe('2026-12-06')
  })

  it('takes the study sessions planned on the Schedule, repeats included, and leaves out deadlines and all-day blocks', () => {
    const weekly = block({ recurrence: { kind: 'weekly', every: 1, unit: 'week', days: [0, 2], rangeMax: null, anchor: '2026-11-30', until: null } })
    const blocks = [weekly, block({ id: 'd', kind: 'deadline', allDay: true }), block({ id: 'a', role: 'admin', kind: 'block' }), block({ id: 'x', allDay: true })]
    expect(studyMinutes(blocks, '2026-11-30')).toEqual([60, 0, 60, 0, 0, 0, 0])
  })

  it('writes the time in hours and minutes', () => {
    expect([0, 50, 60, 160].map(timeText)).toEqual(['0 min', '50 min', '1 h', '2 h 40 min'])
    expect(hoursText(70)).toBe('1.2 h')
    expect(courseTimeText({ minutes: 380, writer: 50 })).toBe('6 h 20 min (50 min of it in the Writer, on its project)')
    expect(courseTimeText({ minutes: 50, writer: 0 })).toBe('50 min')
  })

  it('finds the local day and block of a moment', () => {
    expect(localSlot(new Date(2026, 11, 7, 9, 19))).toEqual({ date: '2026-12-07', slot: 55 })
    expect(localSlot(new Date(2026, 11, 7, 23, 59))).toEqual({ date: '2026-12-07', slot: 143 })
  })
})
