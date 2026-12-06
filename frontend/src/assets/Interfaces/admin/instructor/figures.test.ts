import { describe, expect, it } from 'vitest'
import type { TrainingProgress } from '../../../../api/types'
import { emptyProgress, sampleContent } from '../../../../designSystem/mockLearning'
import { progressFigures, questionFigures } from './figures'

// A course's figures for its instructors (LUI L7), from the one learner's progress this machine keeps.

const content = sampleContent()
const scenes = content.courses.find(c => c.id === 'scenes')!

const progress = (over: Partial<TrainingProgress> = {}): TrainingProgress => ({
  ...emptyProgress(),
  enrolled: { scenes: '2026-10-01T10:00:00.000Z' },
  attempts: {
    'scenes-q1': [
      { score: 0, passed: false, at: '2026-10-02T10:00:00.000Z', answers: [{ key: 'scenes-q1#qs01', credit: 0, text: "A list of the castle's rooms" }] },
      { score: 100, passed: true, at: '2026-10-03T10:00:00.000Z', answers: [{ key: 'scenes-q1#qs01', credit: 1, text: 'A quarrel that ends a friendship' }] },
      { score: 0, passed: false, at: '2026-10-01T12:00:00.000Z' }, // kept before L7: no answers
    ],
  },
  answers: { 'scenes-a2-ex#qn01': { credit: 0, at: '2026-10-04T10:00:00.000Z', text: 'overcome' } },
  disputes: [{
    id: 'd1', key: 'scenes-a2-ex#qn01', checkId: 'scenes-a2-ex', answer: 'overcome', credit: 0, rationale: 'why', at: '2026-10-04T11:00:00.000Z', status: 'waiting',
    decidedBy: null, decidedByName: '', decidedAt: null, awarded: null, explanation: '', rescored: 0,
  }],
  ...over,
})

describe('a course’s figures (LUI L7)', () => {
  it('gives each question its share of wrong answers, the wrong answers given most and its disputes, the most often wrong first', () => {
    const figures = questionFigures(content, progress(), scenes)
    const [first, second] = figures
    expect(first).toMatchObject({ key: 'scenes-a2-ex#qn01', answered: 1, wrong: 1, share: 1, wrongMost: [{ text: 'overcome', n: 1 }], disputes: { waiting: 1, approved: 0, declined: 0 } })
    expect(first.covers).toEqual(['The need'])
    expect(second).toMatchObject({ key: 'scenes-q1#qs01', prompt: 'Which of these is a scene?', answered: 2, wrong: 1, share: 0.5 })
    // the exam's pulled-in question is counted once, under the exercises it was written in
    expect(figures.filter(f => f.key.endsWith('#qw01'))).toHaveLength(1)
    expect(figures.find(f => f.key === 'scenes-t1#qt01')).toMatchObject({ answered: 0, share: null })
  })

  it('says how far the learner is, what they tested out of, their time, and where they stopped once idle 30 days', () => {
    const idle = progressFigures(progress({ pretests: { scenes: { at: '2026-10-01T11:00:00.000Z', skipped: false, score: 50, testedOut: ['scenes-a1'], refresh: [] } } }), scenes, new Date('2026-12-06T10:00:00.000Z'))
    expect(idle).toMatchObject({ enrolledAt: '2026-10-01T10:00:00.000Z', completeAt: null, testedOut: 1, minutes: 0 })
    expect(idle.stoppedAt).toBeTruthy()
    const busy = progressFigures(progress(), scenes, new Date('2026-10-10T10:00:00.000Z'))
    expect(busy.stoppedAt).toBeNull()
    expect(progressFigures(emptyProgress(), scenes)).toMatchObject({ enrolledAt: null, percent: 0, stoppedAt: null })
  })
})

describe('qualified helpers (LUI L7)', () => {
  it('lists the helpers, and admins with helper hours, who finished the course: the owner by this machine’s Learning', async () => {
    const { qualifiedPeople } = await import('./CourseFigures')
    const person = (id: string, kind: 'helper' | 'admin', allotment: number | null, courses?: Record<string, string>) =>
      ({ id, name: id, kind, active: true, departmentId: null, teamId: null, allotment, supports: [], training: [], tier: null, courses })
    const training = { content, progress: { ...emptyProgress(), completed: { scenes: '2026-11-30T10:00:00.000Z' } } }
    const people = [person('owner', 'admin', 30), person('hlp-a', 'helper', 10, { scenes: '2026-11-02T10:00:00.000Z' }), person('adm-b', 'admin', null, { scenes: '2026-11-03T10:00:00.000Z' }), person('hlp-c', 'helper', 10)]
    expect(qualifiedPeople(people, training, 'scenes').map(q => [q.person.id, q.at])).toEqual([['owner', '2026-11-30T10:00:00.000Z'], ['hlp-a', '2026-11-02T10:00:00.000Z']])
  })
})
