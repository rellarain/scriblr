import { describe, expect, it } from 'vitest'
import { MAX_STEP } from '../lib/plans'
import { portfolioTraining } from './portfolioFixture'
import { assessmentRows, builtRows, certificates, courseRows, freeShelves, moreShelves, weeklyTime } from './portfolioRows'

describe('the Portfolio (UUI U7)', () => {
  it('says what each course built: a running course’s project is being built, a finished writing course’s waits for a shelf', () => {
    const rows = builtRows(portfolioTraining(), {})
    expect(rows.map(r => [r.project.title, r.state, `${r.done}/${r.total}`, r.service])).toEqual([
      ['Lighthouse Exercises', 'building', '1/2', 'writer'],
      ['Story Basics Workbook', 'pending', '1/1', 'writer'],
      ['The Salt Road, annotated', 'building', '0/0', 'reader'],
    ])
    const placed = builtRows(portfolioTraining(), { 'pj-work': { projectId: 'p9', at: '' }, 'pj-light': { projectId: null, at: '' } })
    expect(placed.map(r => [r.state, r.projectId])).toEqual([['cleared', null], ['placed', 'p9'], ['building', null]])
  })

  it('lists the courses with how far along, the latest scores newest first, and a certificate for each course finished', () => {
    const state = portfolioTraining()
    expect(courseRows(state).map(r => [r.course.title, r.pct, r.text])).toEqual([
      ['Scenes that turn', 50, '1 of 2 lessons complete'], ['Story basics', 100, 'Complete'], ['Close reading', 100, 'Complete'],
    ])
    expect(assessmentRows(state).map(r => [r.kind, r.title, r.course, r.score, r.passed])).toEqual([
      ['quiz', 'Scene goals', 'Scenes that turn', 82, true],
      ['exam', 'Close reading', 'Close reading', 91, true],
      ['exam', 'Story basics', 'Story basics', 88, true],
    ])
    expect(certificates(state).map(c => c.course.title)).toEqual(['Close reading', 'Story basics'])
  })

  it('adds up the time learned each week, for eight weeks up to this one (every course, a block in Learning and the Writer once)', () => {
    const weeks = weeklyTime(portfolioTraining(), '2026-12-05')
    expect(weeks.map(w => w.week)).toEqual(['2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30'])
    expect(weeks.map(w => w.minutes)).toEqual([0, 0, 0, 0, 0, 40, 0, 50])
  })

  it('works out the free shelves and the step up that buys another', () => {
    expect(freeShelves({ limits: { shelves: 6 } as never, usage: { projects: 6, perProject: [] } })).toBe(0)
    expect(freeShelves({ limits: { shelves: 6 } as never, usage: { projects: 4, perProject: [] } })).toBe(2)
    expect(moreShelves({ kind: 'free', writerStep: 0, readerStep: 0 })).toEqual({ kind: 'writer', writerStep: 0, readerStep: 0 })
    expect(moreShelves({ kind: 'reader', writerStep: 0, readerStep: 2 })).toEqual({ kind: 'both', writerStep: 0, readerStep: 2 })
    expect(moreShelves({ kind: 'writer', writerStep: 1, readerStep: 0 })).toEqual({ kind: 'writer', writerStep: 2, readerStep: 0 })
    expect(moreShelves({ kind: 'both', writerStep: MAX_STEP, readerStep: 0 })).toBeNull()
  })
})
