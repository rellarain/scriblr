import { describe, expect, it } from 'vitest'
import type { TrainingCourse } from '../api/types'
import { emptyProgress, sampleContent } from '../designSystem/mockLearning'
import { nextStep, recertBy, recertDue } from '../assets/Interfaces/learning/learningPlan'
import { lapsesAt, roleGaps, rolesText, standing } from './roleGates'

// Role gates and recertification (LUI L8).

const content = sampleContent()
content.courses.find(c => c.id === 'close')!.roles = ['helper', 'admin']
content.courses.find(c => c.id === 'close')!.recertifyMonths = 12
const close = content.courses.find(c => c.id === 'close')!
const person = (id: string, courses?: Record<string, string>) => ({ id, courses })

describe('role gates (LUI L8)', () => {
  it('says what a course is needed for, and how long it lasts', () => {
    expect(rolesText(close)).toBe('Needed for the Helper and Admin roles · recertify every 12 months')
    expect(rolesText({ ...close, roles: ['instructor'], recertifyMonths: 0 })).toBe('Needed for the Instructor role')
    expect(rolesText({ ...close, roles: [] })).toBe('')
  })

  it('lapses a role course its months after it was finished', () => {
    expect(lapsesAt(close, '2026-01-10T09:00:00.000Z')?.toISOString().slice(0, 10)).toBe('2027-01-10')
    expect(lapsesAt({ ...close, recertifyMonths: 0 } as TrainingCourse, '2026-01-10T09:00:00.000Z')).toBeNull()
    expect(standing(close, undefined)).toBe('missing')
    expect(standing(close, '2026-01-10T09:00:00.000Z', new Date('2026-06-01'))).toBe('current')
    expect(standing(close, '2026-01-10T09:00:00.000Z', new Date('2027-02-01'))).toBe('lapsed')
  })

  it('lists the courses someone still needs for a role: none for the owner', () => {
    const progress = emptyProgress()
    const now = new Date('2026-12-06T10:00:00.000Z')
    expect(roleGaps(person('hlp-a'), 'helper', content, progress, now)).toEqual(['Close reading'])
    expect(roleGaps(person('hlp-a', { close: '2026-11-01T10:00:00.000Z' }), 'helper', content, progress, now)).toEqual([])
    expect(roleGaps(person('hlp-a', { close: '2025-10-01T10:00:00.000Z' }), 'helper', content, progress, now)).toEqual(['Close reading'])
    expect(roleGaps(person('hlp-a'), 'instructor', content, progress, now)).toEqual([])
    expect(roleGaps(person('owner'), 'helper', content, progress, now)).toEqual([])
  })

  it('asks the learner to recertify a role course past its time: the post-test again', () => {
    const scenes = { ...content.courses.find(c => c.id === 'scenes')!, roles: ['helper' as const], recertifyMonths: 12 }
    const progress = { ...emptyProgress(), enrolled: { scenes: 'a' }, completed: { scenes: '2025-10-01T10:00:00.000Z' } }
    expect(recertBy(scenes, progress)?.toISOString().slice(0, 10)).toBe('2026-10-01')
    expect(recertDue(scenes, progress, new Date('2026-12-06'))).toBe(true)
    expect(nextStep(scenes, progress, new Date('2026-12-06'))).toMatchObject({ id: 'scenes-x', words: 'Recertify: the post-test', level: 'course', tab: 'exams' })
    expect(nextStep(scenes, progress, new Date('2026-06-01'))).toBeNull()
    expect(recertBy({ ...scenes, roles: [] }, progress)).toBeNull() // only a role's course is recertified
  })
})
