import type { TrainingContent } from '../../../api/types'
import { articleOf, courseById, lessonOf, moduleOf } from './learningContent'

// Where the user is in Learning: the open course, module, lesson and, deepest, the article. Learning is stacked levels (Desk, Course, Module,
// Lesson, Article) like the Writer's; the levels shown are the ones on this path, the deepest has the focus (Max), the one above it is Mid and the
// rest Min (the same rule as writer/levels/levelSizes.ts).
export type LearningLevel = 'desk' | 'course' | 'module' | 'lesson' | 'article'
export interface LearningPath {
  courseId: string | null
  moduleId: string | null
  lessonId: string | null
  articleId: string | null
}
export type LevelSize = 'min' | 'mid' | 'max'
// A level's own Min/Mid toggle (the focused level is always Max).
export type SizeOverrides = Partial<Record<LearningLevel, 'min' | 'mid'>>

export const DESK: LearningPath = { courseId: null, moduleId: null, lessonId: null, articleId: null }
export const LEVELS: LearningLevel[] = ['desk', 'course', 'module', 'lesson', 'article']

// The path cut to what exists in the courses: a module with no course, or an id the courses do not have, ends the path where it stops making
// sense (a path stored before articles had none, and stops at its lesson).
export function resolvePath(p: Partial<LearningPath>, content: TrainingContent): LearningPath {
  const course = courseById(content, p.courseId ?? null)
  if (!course) return DESK
  const mod = moduleOf(course, p.moduleId ?? null)
  const lesson = mod ? lessonOf(mod, p.lessonId ?? null) : undefined
  const article = lesson ? articleOf(lesson, p.articleId ?? null) : undefined
  return { courseId: course.id, moduleId: mod?.id ?? null, lessonId: lesson?.id ?? null, articleId: article?.id ?? null }
}

// The levels on the path, top-down.
export function levelsOf(p: LearningPath): LearningLevel[] {
  const out: LearningLevel[] = ['desk']
  if (!p.courseId) return out
  out.push('course')
  if (p.moduleId) out.push('module')
  if (p.moduleId && p.lessonId) out.push('lesson')
  if (p.moduleId && p.lessonId && p.articleId) out.push('article')
  return out
}

export const focusOf = (p: LearningPath): LearningLevel => levelsOf(p).at(-1)!

// The size of each level shown: the deepest Max, the level above it Mid, the rest Min, unless the user toggled a level.
export function sizesFor(p: LearningPath, overrides: SizeOverrides = {}): Partial<Record<LearningLevel, LevelSize>> {
  const shown = levelsOf(p)
  const sizes: Partial<Record<LearningLevel, LevelSize>> = {}
  shown.forEach((level, i) => {
    const fromEnd = shown.length - 1 - i
    const base: LevelSize = fromEnd === 0 ? 'max' : fromEnd === 1 ? 'mid' : 'min'
    sizes[level] = fromEnd === 0 ? 'max' : overrides[level] ?? base
  })
  return sizes
}

export const openCourse = (courseId: string): LearningPath => ({ ...DESK, courseId })
export const openModule = (p: LearningPath, moduleId: string): LearningPath => ({ courseId: p.courseId, moduleId, lessonId: null, articleId: null })
export const openLesson = (p: LearningPath, lessonId: string): LearningPath => ({ courseId: p.courseId, moduleId: p.moduleId, lessonId, articleId: null })
export const openArticle = (p: LearningPath, articleId: string): LearningPath => ({ ...p, articleId })
// Straight to an article anywhere in a course (from the project's practice).
export const openArticleIn = (courseId: string, moduleId: string, lessonId: string, articleId: string): LearningPath => ({ courseId, moduleId, lessonId, articleId })

// Bring a level to the focus: everything below it is closed.
export function promote(p: LearningPath, level: LearningLevel): LearningPath {
  switch (level) {
    case 'desk': return DESK
    case 'course': return { ...DESK, courseId: p.courseId }
    case 'module': return { ...p, lessonId: null, articleId: null }
    case 'lesson': return { ...p, articleId: null }
    case 'article': return p
  }
}
