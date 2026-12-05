import { describe, expect, it } from 'vitest'
import { busiest, headerChanges, limitsOf, overLimits, planName, samePlan } from './plans'

const usage = {
  projects: 4,
  perProject: [
    { projectId: 'a', title: 'Harbour Lights', maps: 6, characters: 41, items: 128 },
    { projectId: 'b', title: 'Salt', maps: 2, characters: 3, items: 300 },
  ],
}

describe('plans (UUI U1, U3)', () => {
  it('names a plan and works out its limits as the backend does', () => {
    expect(planName({ kind: 'both', writerStep: 1, readerStep: 0 })).toBe('Both: Writer+ and Reader')
    expect(planName({ kind: 'reader', writerStep: 3, readerStep: 2 })).toBe('Reader++')
    expect(planName({ kind: 'free', writerStep: 3, readerStep: 2 })).toBe('Free')
    expect(limitsOf({ kind: 'both', writerStep: 1, readerStep: 0 })).toEqual({ shelves: 6, maps: 10, characters: 60, items: 200, creditsPerMonth: 10, creditsKept: 30 })
    expect(limitsOf({ kind: 'reader', writerStep: 5, readerStep: 1 })).toEqual({ shelves: 0, maps: 0, characters: 0, items: 0, creditsPerMonth: 20, creditsKept: 60 })
  })

  it('treats a step the plan does not open as the same plan', () => {
    expect(samePlan({ kind: 'writer', writerStep: 1, readerStep: 0 }, { kind: 'writer', writerStep: 1, readerStep: 4 })).toBe(true)
    expect(samePlan({ kind: 'writer', writerStep: 1, readerStep: 0 }, { kind: 'writer', writerStep: 2, readerStep: 0 })).toBe(false)
    expect(samePlan({ kind: 'both', writerStep: 1, readerStep: 0 }, { kind: 'writer', writerStep: 1, readerStep: 0 })).toBe(false)
  })

  it('says what a change opens and hides in the header', () => {
    expect(headerChanges({ kind: 'both', writerStep: 0, readerStep: 0 }, { kind: 'free', writerStep: 0, readerStep: 0 })).toEqual({ opens: [], hides: ['Writer', 'Reader'] })
    expect(headerChanges({ kind: 'writer', writerStep: 0, readerStep: 0 }, { kind: 'reader', writerStep: 0, readerStep: 0 })).toEqual({ opens: ['Reader'], hides: ['Writer'] })
  })

  it('lists what a plan would not hold, and the busiest project of each kind', () => {
    expect(overLimits(usage, limitsOf({ kind: 'both', writerStep: 2, readerStep: 0 }))).toEqual([])
    expect(overLimits(usage, limitsOf({ kind: 'writer', writerStep: 0, readerStep: 0 }))).toEqual([
      '4 projects on 3 shelves', 'Harbour Lights: 6 maps of 5, 41 characters of 30, 128 items of 100', 'Salt: 300 items of 100',
    ])
    expect(overLimits(usage, limitsOf({ kind: 'reader', writerStep: 0, readerStep: 0 }))).toEqual(['4 projects on 0 shelves'])
    expect(busiest(usage, 'items')).toEqual({ title: 'Salt', n: 300 })
    expect(busiest(usage, 'characters')).toEqual({ title: 'Harbour Lights', n: 41 })
    expect(busiest({ projects: 0, perProject: [] }, 'maps')).toBeNull()
  })
})
