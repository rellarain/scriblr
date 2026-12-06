import { describe, expect, it } from 'vitest'
import { sampleContent } from '../../../designSystem/mockLearning'
import { DESK, focusOf, levelsOf, openArticle, openArticleIn, openCourse, openLesson, openModule, promote, resolvePath, sizesFor } from './learningPath'

const content = sampleContent()
const lesson = () => openLesson(openModule(openCourse('scenes'), 'scenes-m1'), 'scenes-l1')

describe('the levels on the path', () => {
  it('is the Desk alone until a course is open, then adds a level for each thing opened, down to the article', () => {
    expect(levelsOf(DESK)).toEqual(['desk'])
    expect(levelsOf(openCourse('scenes'))).toEqual(['desk', 'course'])
    expect(levelsOf(openModule(openCourse('scenes'), 'scenes-m1'))).toEqual(['desk', 'course', 'module'])
    expect(levelsOf(lesson())).toEqual(['desk', 'course', 'module', 'lesson'])
    const article = openArticle(lesson(), 'scenes-a1')
    expect(levelsOf(article)).toEqual(['desk', 'course', 'module', 'lesson', 'article'])
    expect(focusOf(article)).toBe('article')
  })

  it('opens an article anywhere in a course straight away (from the project’s practice)', () => {
    expect(openArticleIn('scenes', 'scenes-m2', 'scenes-l2', 'scenes-a3')).toEqual({ courseId: 'scenes', moduleId: 'scenes-m2', lessonId: 'scenes-l2', articleId: 'scenes-a3' })
  })

  it('closes what is below the level opened', () => {
    expect(openModule(lesson(), 'scenes-m1').lessonId).toBeNull()
    expect(openCourse('close')).toEqual({ ...DESK, courseId: 'close' })
    const deep = openArticle(lesson(), 'scenes-a1')
    expect(promote(deep, 'lesson').articleId).toBeNull()
    expect(levelsOf(promote(deep, 'module'))).toEqual(['desk', 'course', 'module'])
    expect(levelsOf(promote(deep, 'course'))).toEqual(['desk', 'course'])
    expect(promote(deep, 'desk')).toEqual(DESK)
    expect(promote(deep, 'article')).toBe(deep)
  })
})

describe('the size of each level', () => {
  it('gives the deepest level Max, the one above it Mid and the rest Min', () => {
    expect(sizesFor(DESK)).toEqual({ desk: 'max' })
    expect(sizesFor(openCourse('scenes'))).toEqual({ desk: 'mid', course: 'max' })
    expect(sizesFor(lesson())).toEqual({ desk: 'min', course: 'min', module: 'mid', lesson: 'max' })
    expect(sizesFor(openArticle(lesson(), 'scenes-a1'))).toEqual({ desk: 'min', course: 'min', module: 'min', lesson: 'mid', article: 'max' })
  })

  it('lets a level above the focus be toggled, never the focused one', () => {
    expect(sizesFor(lesson(), { course: 'mid', desk: 'mid' })).toEqual({ desk: 'mid', course: 'mid', module: 'mid', lesson: 'max' })
    expect(sizesFor(lesson(), { lesson: 'min', module: 'min' })).toEqual({ desk: 'min', course: 'min', module: 'min', lesson: 'max' })
  })
})

describe('resolving a stored path', () => {
  it('cuts the path where an id is not a course, module, lesson or article of the courses', () => {
    expect(resolvePath({ ...DESK, courseId: 'nope' }, content)).toEqual(DESK)
    expect(resolvePath({ courseId: 'scenes', moduleId: 'nope', lessonId: 'scenes-l1', articleId: null }, content)).toEqual(openCourse('scenes'))
    expect(resolvePath({ courseId: 'scenes', moduleId: 'scenes-m1', lessonId: 'nope', articleId: null }, content)).toEqual(openModule(openCourse('scenes'), 'scenes-m1'))
    expect(resolvePath({ ...lesson(), articleId: 'scenes-a3' }, content)).toEqual(lesson()) // an article of another lesson
  })

  it('cuts a path stored before articles at its lesson', () => {
    const old = { courseId: 'scenes', moduleId: 'scenes-m1', lessonId: 'scenes-l1', work: { kind: 'exercise', id: 'x' } } as unknown as Parameters<typeof resolvePath>[0]
    expect(resolvePath(old, content)).toEqual(lesson())
  })

  it('keeps a good path as it is', () => {
    const deep = openArticle(lesson(), 'scenes-a2')
    expect(resolvePath(deep, content)).toEqual(deep)
  })
})
