import { describe, expect, it } from 'vitest'
import { emptyProgress, sampleContent } from '../../../designSystem/mockLearning'
import {
  articleOf, articlesOf, assessmentResult, courseById, courseHue, courseProgress, curriculaOf, indexOf, lessonOf, looseCourses, moduleOf, practicesOf, progressText,
  projectOf, resultText,
} from './learningContent'

const content = () => sampleContent()
const scenes = () => courseById(content(), 'scenes')!

describe('looking things up', () => {
  it('finds a course, module, lesson, article and project by id, and nothing for an id that is not there or null', () => {
    const c = content()
    const course = courseById(c, 'scenes')
    const mod = moduleOf(course, 'scenes-m1')
    const lesson = lessonOf(mod, 'scenes-l1')
    expect(course?.title).toBe('Scenes that turn')
    expect(mod?.title).toBe('Goals and stakes')
    expect(lesson?.title).toBe('Wants and needs')
    expect(articleOf(lesson, 'scenes-a2')?.title).toBe('The need')
    expect(projectOf(course)?.title).toBe('Lighthouse Exercises')
    expect(projectOf(courseById(c, 'close'))).toBeUndefined()
    expect(courseById(c, 'nope')).toBeUndefined()
    expect(courseById(c, null)).toBeUndefined()
    expect(moduleOf(undefined, 'x')).toBeUndefined()
    expect(lessonOf(mod, 'scenes-l2')).toBeUndefined()
  })

  it('says what every id is and what it sits in', () => {
    const index = indexOf(content())
    expect(index.get('writer')).toEqual({ kind: 'curriculum', parent: null })
    expect(index.get('scenes')).toEqual({ kind: 'course', parent: null })
    expect(index.get('scenes-m1')).toEqual({ kind: 'module', parent: 'scenes' })
    expect(index.get('scenes-l1')).toEqual({ kind: 'lesson', parent: 'scenes-m1' })
    expect(index.get('scenes-a1')).toEqual({ kind: 'article', parent: 'scenes-l1' })
    expect(index.get('scenes-a1-ex')).toEqual({ kind: 'exercises', parent: 'scenes-a1' })
    expect(index.get('scenes-a1-pr')).toEqual({ kind: 'practice', parent: 'scenes-a1' })
    expect(index.get('scenes-q1')).toEqual({ kind: 'quiz', parent: 'scenes-l1' })
    expect(index.get('scenes-t1')).toEqual({ kind: 'test', parent: 'scenes-m1' })
    expect(index.get('scenes-x')).toEqual({ kind: 'exam', parent: 'scenes' })
    expect(index.get('scenes-p')).toEqual({ kind: 'project', parent: 'scenes' })
    expect(index.get('nope')).toBeUndefined()
  })

  it('lists a course’s articles in reading order, and every article’s practice with where it is', () => {
    expect(articlesOf(scenes()).map(a => a.id)).toEqual(['scenes-a1', 'scenes-a2', 'scenes-a3'])
    expect(practicesOf(scenes()).map(p => [p.practice.id, p.article.title, p.lesson.title, p.module.title])).toEqual([
      ['scenes-a1-pr', 'The want', 'Wants and needs', 'Goals and stakes'],
      ['scenes-a3-pr', 'When they collide', 'Collisions', 'Turning points'],
    ])
  })
})

describe('curricula, which collect courses', () => {
  it('lists the curricula a course is in, in their order, and the courses that are in none', () => {
    const c = content()
    c.curricula.push({ id: 'craft', title: 'Craft', description: '', hue: 90, service: 'writer' as const, courseIds: ['scenes'] })
    c.courses.push({ id: 'loose', title: 'Loose', description: '', hue: null, requires: [], waitHours: 0, covers: {}, modules: [], projects: [], exams: [] })
    expect(curriculaOf(c, 'scenes').map(x => x.id)).toEqual(['writer', 'craft'])
    expect(curriculaOf(c, 'loose')).toEqual([])
    expect(looseCourses(c).map(x => x.id)).toEqual(['loose'])
  })

  it('colours a course with its own hue, else its first curriculum\'s that has one, else none', () => {
    const c = content()
    expect(courseHue(c, scenes())).toBe(30)
    c.courses.find(x => x.id === 'scenes')!.hue = 200
    expect(courseHue(c, courseById(c, 'scenes'))).toBe(200)
    const hueless = { id: 'h', title: 'H', description: '', hue: null, service: 'reader' as const, courseIds: ['close'] }
    c.curricula.unshift(hueless)
    expect(courseHue(c, courseById(c, 'close'))).toBe(280) // skips the curriculum with no hue
    c.curricula = [hueless]
    expect(courseHue(c, courseById(c, 'close'))).toBeUndefined()
    expect(courseHue(c, undefined)).toBeUndefined()
  })
})

describe('progress', () => {
  it('counts the lessons, modules, articles and practice marked complete', () => {
    const progress = { ...emptyProgress(), completed: { 'scenes-l1': 'x', 'scenes-a1': 'x', 'scenes-a3-pr': 'x', 'close-m1': 'x' } }
    expect(courseProgress(scenes(), progress)).toEqual({ lessons: 2, lessonsDone: 1, modules: 2, modulesDone: 0, articles: 3, articlesDone: 1, practice: 2, practiceDone: 1 })
    expect(courseProgress(scenes(), emptyProgress()).lessonsDone).toBe(0)
  })

  it('says how far through a course is, or that it is complete', () => {
    expect(progressText(scenes(), emptyProgress())).toBe('0 of 2 lessons complete')
    expect(progressText(scenes(), { ...emptyProgress(), completed: { 'scenes-l1': 'x' } })).toBe('1 of 2 lessons complete')
    expect(progressText(scenes(), { ...emptyProgress(), completed: { scenes: 'x' } })).toBe('Complete')
    const none = { ...scenes(), modules: [] }
    expect(progressText(none, emptyProgress())).toBe('No lessons yet')
  })

  it('reads the results of an assessment: attempts, best, latest, and whether it was ever passed', () => {
    const progress = { ...emptyProgress(), attempts: { q: [{ score: 40, passed: false, at: 'a' }, { score: 90, passed: true, at: 'b' }, { score: 60, passed: false, at: 'c' }] } }
    expect(assessmentResult(progress, 'q')).toEqual({ attempts: 3, best: 90, latest: { score: 60, passed: false, at: 'c' }, passed: true })
    expect(assessmentResult(progress, 'none')).toEqual({ attempts: 0, best: null, latest: null, passed: false })
  })

  it('words a result', () => {
    expect(resultText({ attempts: 0, best: null, latest: null, passed: false })).toBe('Not tried yet')
    expect(resultText({ attempts: 1, best: 85.55, latest: null, passed: true })).toBe('Best 85.6%, passed')
    expect(resultText({ attempts: 1, best: 40, latest: null, passed: false })).toBe('Best 40%, not passed')
  })
})
