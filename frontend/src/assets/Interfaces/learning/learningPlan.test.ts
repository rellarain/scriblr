import { describe, expect, it } from 'vitest'
import type { TrainingProgress } from '../../../api/types'
import { emptyProgress, sampleContent } from '../../../designSystem/mockLearning'
import { courseById } from './learningContent'
import {
  canEnrol, continueOrder, courseNeeds, coursePercent, homeCounts, isLocked, itemNeeds, itemState, lastWorked, lengthText, needsText, nextStep, suggestedCourses,
} from './learningPlan'

const content = sampleContent()
const scenes = courseById(content, 'scenes')!
const revise = courseById(content, 'revise')!
const close = courseById(content, 'close')!
const with_ = (p: Partial<TrainingProgress>): TrainingProgress => ({ ...emptyProgress(), ...p })

describe('courses and what they require', () => {
  it('says which required courses are not complete, and enrols only once they are (or if enrolled already)', () => {
    expect(courseNeeds(content, emptyProgress(), revise).map(c => c.id)).toEqual(['scenes'])
    expect(canEnrol(content, emptyProgress(), revise)).toBe(false)
    expect(canEnrol(content, with_({ completed: { scenes: 'x' } }), revise)).toBe(true)
    expect(canEnrol(content, with_({ enrolled: { revise: 'x' } }), revise)).toBe(true)
    expect(canEnrol(content, emptyProgress(), scenes)).toBe(true)
    expect(needsText(['Story basics', 'Craft', 'Voice'])).toBe('Story basics, Craft and Voice complete')
  })

  it('says how long a course is', () => {
    expect(lengthText(scenes)).toBe('2 modules · 2 lessons · 3 articles')
    expect(lengthText(close)).toBe('1 module · 1 lesson · 1 article')
  })

  it('suggests the courses that follow on from courses complete, not ones enrolled in or complete', () => {
    expect([...suggestedCourses(content, emptyProgress())]).toEqual([])
    expect([...suggestedCourses(content, with_({ completed: { scenes: 'x' } }))]).toEqual(['revise'])
    expect([...suggestedCourses(content, with_({ completed: { scenes: 'x' }, enrolled: { revise: 'x' } }))]).toEqual([])
    expect([...suggestedCourses(content, with_({ completed: { scenes: 'x', revise: 'y' } }))]).toEqual([])
  })
})

describe('modules and lessons', () => {
  it('locks a module until what it requires is complete, and a lesson with its module', () => {
    expect(itemNeeds(scenes, emptyProgress(), 'scenes-m2')).toEqual(['Goals and stakes'])
    expect(itemNeeds(scenes, emptyProgress(), 'scenes-l2')).toEqual(['Goals and stakes'])
    expect(isLocked(scenes, emptyProgress(), 'scenes-m1')).toBe(false)
    expect(isLocked(scenes, with_({ completed: { 'scenes-m1': 'x' } }), 'scenes-l2')).toBe(false)
  })

  it('locks a lesson by its own requirements too, each named once', () => {
    const course = structuredClone(scenes)
    course.modules[1].lessons[0].requires = ['scenes-l1', 'scenes-m1']
    expect(itemNeeds(course, emptyProgress(), 'scenes-l2')).toEqual(['Goals and stakes', 'Wants and needs'])
    expect(itemNeeds(course, with_({ completed: { 'scenes-m1': 'x' } }), 'scenes-l2')).toEqual(['Wants and needs'])
  })

  it('says whether each is complete, locked, in progress or open', () => {
    expect(itemState(scenes, emptyProgress(), 'scenes-m1')).toBe('open')
    expect(itemState(scenes, emptyProgress(), 'scenes-m2')).toBe('locked')
    expect(itemState(scenes, with_({ completed: { 'scenes-a1': 'x' } }), 'scenes-m1')).toBe('progress')
    expect(itemState(scenes, with_({ completed: { 'scenes-a1': 'x' } }), 'scenes-l1')).toBe('progress')
    expect(itemState(scenes, with_({ attempts: { 'scenes-t1': [{ score: 10, passed: false, at: 'x' }] } }), 'scenes-m1')).toBe('progress')
    expect(itemState(scenes, with_({ completed: { 'scenes-m1': 'x' } }), 'scenes-m1')).toBe('complete')
  })
})

describe('the next step', () => {
  it('goes through each lesson’s articles, then its quiz, then the module’s test, opening the right level and tab', () => {
    expect(nextStep(scenes, emptyProgress())).toMatchObject({ kind: 'article', id: 'scenes-a1', words: 'Wants and needs › The want', level: 'article', tab: 'reading', path: { courseId: 'scenes', moduleId: 'scenes-m1', lessonId: 'scenes-l1', articleId: 'scenes-a1' } })
    const read = { 'scenes-a1': 'x', 'scenes-a2': 'x' }
    expect(nextStep(scenes, with_({ completed: read }))).toMatchObject({ kind: 'quiz', id: 'scenes-q1', words: 'Wants and needs › Wants and needs', level: 'lesson', tab: 'quizzes', path: { lessonId: 'scenes-l1', articleId: null } })
    expect(nextStep(scenes, with_({ completed: read, attempts: { 'scenes-q1': [{ score: 90, passed: true, at: 'x' }] } }))).toMatchObject({ kind: 'test', id: 'scenes-t1', level: 'module', tab: 'tests' })
  })

  it('goes past a locked module to the practice, then the exam; none once the course is complete', () => {
    const passed = [{ score: 90, passed: true, at: 'x' }]
    const m1 = { 'scenes-a1': 'x', 'scenes-a2': 'x', 'scenes-l1': 'x' }
    // the test passed but the module not marked complete: Turning points stays locked, so the practice of The want is next
    const locked = with_({ completed: m1, attempts: { 'scenes-t1': passed } })
    expect(nextStep(scenes, locked)).toMatchObject({ kind: 'practice', id: 'scenes-a1-pr', words: 'Practice: The want', level: 'article', tab: 'practice' })
    const open = with_({ completed: { ...m1, 'scenes-m1': 'x', 'scenes-a1-pr': 'x' }, attempts: { 'scenes-t1': passed } })
    expect(nextStep(scenes, open)).toMatchObject({ kind: 'article', id: 'scenes-a3', words: 'Collisions › When they collide' })
    const all = with_({ completed: { ...m1, 'scenes-m1': 'x', 'scenes-a1-pr': 'x', 'scenes-a3': 'x', 'scenes-a3-pr': 'x' }, attempts: { 'scenes-t1': passed } })
    expect(nextStep(scenes, all)).toMatchObject({ kind: 'exam', id: 'scenes-x', level: 'course', tab: 'exams', path: { moduleId: null } })
    expect(nextStep(scenes, with_({ ...all, attempts: { 'scenes-t1': passed, 'scenes-x': passed } }))).toBeNull()
    expect(nextStep(scenes, with_({ completed: { scenes: 'x' } }))).toBeNull()
  })
})

describe('how far along', () => {
  it('counts what is done of each part, a quiz or test counting once its lesson or module is complete', () => {
    expect(homeCounts(scenes, emptyProgress())).toEqual({ articles: [0, 3], quizzes: [0, 1], tests: [0, 1], practice: [0, 2] })
    expect(homeCounts(scenes, with_({ completed: { 'scenes-a1': 'x', 'scenes-l1': 'x', 'scenes-a3-pr': 'x' } }))).toEqual({ articles: [1, 3], quizzes: [1, 1], tests: [0, 1], practice: [1, 2] })
  })

  it('gives the share done, each article, quiz, test, practice and exam one step; a complete course is 100', () => {
    expect(coursePercent(scenes, emptyProgress())).toBe(0)
    expect(coursePercent(scenes, with_({ completed: { 'scenes-a1': 'x', 'scenes-a2': 'x' } }))).toBe(25)
    expect(coursePercent(scenes, with_({ completed: { scenes: 'x' } }))).toBe(100)
    expect(coursePercent({ ...scenes, modules: [], exams: [] }, emptyProgress())).toBe(0)
  })
})

describe('Continue', () => {
  it('knows when a course was last worked on: its enrolment, what was marked complete in it and attempts at its checks', () => {
    expect(lastWorked(scenes, emptyProgress())).toBe('')
    const p = with_({ enrolled: { scenes: '2026-11-01' }, completed: { 'scenes-a2': '2026-11-03', 'close-a1': '2026-12-01' }, attempts: { 'scenes-q1': [{ score: 1, passed: false, at: '2026-11-04' }] } })
    expect(lastWorked(scenes, p)).toBe('2026-11-04')
    expect(lastWorked(close, p)).toBe('2026-12-01')
  })

  it('lists the courses enrolled in, the one worked on last first, complete ones last', () => {
    const p = with_({
      enrolled: { scenes: '2026-11-01', close: '2026-11-02', revise: '2026-11-03' },
      completed: { 'scenes-a1': '2026-11-09', revise: '2026-11-10' },
    })
    expect(continueOrder(content, p).map(c => c.id)).toEqual(['scenes', 'close', 'revise'])
    expect(continueOrder(content, emptyProgress())).toEqual([])
  })
})
