import { describe, expect, it } from 'vitest'
import { emptyItem, emptyPhase, emptyPlan, type LibraryEntry, type Pledge } from '../../api/scheduleApi'
import { expectedMinutes, learnt, recordTime } from './expected'
import { measure, presetGoal, ruleShare, type GoalFacts, type Thing } from './goals'
import { meter, phaseWeekly, pledgedOn, projectWeekly, weeklyPledge } from './pledge'

const line = (id: string, categoryId: string, values: Record<string, number>): Thing => ({ id, title: id, categoryId, elementId: 'conflict', values })
const FACTS: GoalFacts = {
  plotlines: [
    line('heist', 'main', { description: 1, keywords: 2, plotpoints: 20 }),
    line('ferry', 'setting', { description: 0, keywords: 1, plotpoints: 10 }),
    line('ash', 'romance', { description: 1, keywords: 5, plotpoints: 12 }),
  ],
  characters: [], items: [], places: [],
  chapters: [
    { id: 'c1', title: 'One', bookId: 'b1', values: { words: 3000, status: 2 }, wordGoal: 3000 },
    { id: 'c2', title: 'Two', bookId: 'b1', values: { words: 1500, status: 1 }, wordGoal: 3000 },
    { id: 'c3', title: 'Three', bookId: 'b2', values: { words: 0, status: 0 }, wordGoal: 2500 },
  ],
  words: 4500, wordsByBook: { b1: 4500 },
}

describe('measured goals', () => {
  it('complete plotlines: each counts for its share; a description is optional by default', () => {
    const got = measure(presetGoal('plotline'), FACTS)
    const row = Object.fromEntries(got.rows.map(r => [r.id, r]))
    expect(row.heist.share).toBe(1)
    expect(row.ferry.share).toBeCloseTo((1 + 1 + 0.5) / 3) // title, keywords between 1 and 3, half its plotpoints
    expect(row.ash.missing).toEqual(['keywords', 'plotpoints'])
    expect(got.of).toBe(3)
    expect(got.have).toBeCloseTo(1 + 2.5 / 3 + (1 + 3 / 5 + 12 / 20) / 3)
  })
  it('a category can have rules of its own, and a goal can count only what is whole', () => {
    const goal = { ...presetGoal('plotline'), categoryRules: { romance: [{ key: 'plotpoints', op: 'atLeast' as const, min: 12, max: null }] } }
    expect(measure(goal, FACTS).rows.find(r => r.id === 'ash')?.missing).toEqual(['keywords'])
    expect(measure({ ...presetGoal('plotline'), partial: false }, FACTS).have).toBe(1)
    expect(measure({ ...presetGoal('plotline'), part: 'category', partIds: ['setting'] }, FACTS).of).toBe(1)
  })
  it('drafted chapters reach their word goal and a status; words written can be a book\'s', () => {
    const drafted = measure(presetGoal('drafted'), FACTS)
    expect(drafted.rows.map(r => r.share)).toEqual([1, (0.5 + 0.5) / 2, 0])
    expect(measure({ ...presetGoal('words'), words: 9000, part: 'book', partIds: ['b1'] }, FACTS)).toMatchObject({ have: 4500, of: 9000, share: 0.5 })
    expect(ruleShare({ key: 'revisions', op: 'between', min: 0, max: 0 }, { id: 'c', title: 'c', values: { revisions: 2 } })).toBe(0)
  })
})

describe('expected times', () => {
  const entry: LibraryEntry = { id: 'lib', kind: 'routine', title: 'Plot sprints', item: null, phase: null, durations: [50, 70], timesDone: 2, usedIn: [] }
  it('a template learns its time once done three times, from its last five', () => {
    expect(learnt(entry)).toBeNull()
    let e = recordTime(entry, 60)
    expect(learnt(e)).toBe(60)
    for (const m of [90, 90, 90, 90]) e = recordTime(e, m)
    expect(e.durations).toEqual([60, 90, 90, 90, 90])
    expect(learnt(e)).toBe(84)
    const item = { ...emptyItem('x', 'routine'), templateId: 'lib', estimateMinutes: 45 }
    expect(expectedMinutes(item, [entry])).toBe(45)
    expect(expectedMinutes(item, [e])).toBe(84)
  })
})

describe('the pledge', () => {
  const pledge: Pledge = { low: 10, high: 14, per: 'week', times: [{ days: [0, 1, 2, 3, 4], time: { start: 360, end: 480 } }, { days: [5], time: { start: 540, end: 720 } }], shares: { glass: 70, salt: 30 } }
  it('is hours a week, shared among the projects', () => {
    expect(weeklyPledge({ ...pledge, per: 'day', low: 1, high: 2 })).toEqual([7, 14])
    expect(projectWeekly(pledge, 'glass')).toEqual([7, 9.8])
    expect(pledgedOn(pledge, '2027-01-16').map(t => t.time.start)).toEqual([540])
  })
  it('a phase shares its project\'s hours with the others under way, or uses what was logged', () => {
    const plan = { ...emptyPlan(), phases: [{ ...emptyPhase('PL'), start: '2026-11-09' }, { ...emptyPhase('RS'), start: '2026-12-02', estimate: { hours: 20, basis: 'logged' as const } }, emptyPhase('DR')] }
    const weekly = phaseWeekly(plan, { today: '2027-01-13', pledge, projectId: 'glass', logged: [5, 7] })
    expect(weekly(plan.phases[0])).toEqual([3.5, 4.9])
    expect(weekly(plan.phases[1])).toEqual([2.5, 3.5])
    expect(weekly(plan.phases[2])).toEqual([7, 9.8])
  })
  it('the meter says what is used and what is left', () => {
    const m = meter(pledge, { glass: 290, salt: 90 })
    expect(m).toMatchObject({ usedMinutes: 380, toLow: 220, toHigh: 460, met: false })
    expect(m.shares.find(s => s.projectId === 'salt')).toMatchObject({ usedMinutes: 90, low: 3, high: 4.2 })
    expect(meter(pledge, { glass: 700 }).met).toBe(true)
  })
})
