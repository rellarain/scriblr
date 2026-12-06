import type { TrainingContent, TrainingCourse, TrainingProgress } from '../../../api/types'
import { assessmentResult, practicesOf } from './learningContent'
import type { LearningLevel, LearningPath } from './learningPath'
import { lapsesAt } from '../../../staff/roleGates'

// What a learner can do in a course, from its prerequisites and their progress (LUI L2, L4): what is locked and what it needs, each module's and
// lesson's state, the next step (Continue), how far along the course is, which course was worked on last, what the Catalog suggests next, and the
// exam both ways (the pre-test, due before the first article; the post-test, open once the rest is complete). Pure: the content and the progress
// are passed in.

const and = (words: string[]) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`)
const done = (progress: TrainingProgress, id: string) => id in progress.completed
const passed = (progress: TrainingProgress, id: string) => assessmentResult(progress, id).passed

// ---- courses ----

// The courses a course requires that are not complete yet (a requirement that names no course is ignored).
export function courseNeeds(content: TrainingContent, progress: TrainingProgress, course: TrainingCourse): TrainingCourse[] {
  return course.requires.flatMap(id => content.courses.filter(c => c.id === id)).filter(c => !done(progress, c.id))
}

// "Story basics and Craft complete", for what a locked course or item still needs.
export const needsText = (titles: string[]): string => `${and(titles)} complete`

// A course can be enrolled in when everything it requires is complete (or it is enrolled in already).
export const canEnrol = (content: TrainingContent, progress: TrainingProgress, course: TrainingCourse): boolean =>
  course.id in progress.enrolled || courseNeeds(content, progress, course).length === 0

// "4 modules · 11 lessons · 32 articles".
export function lengthText(course: TrainingCourse): string {
  const lessons = course.modules.flatMap(m => m.lessons)
  const n = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`
  return [n(course.modules.length, 'module'), n(lessons.length, 'lesson'), n(lessons.reduce((s, l) => s + l.articles.length, 0), 'article')].join(' · ')
}

// What the Catalog suggests taking next: courses not enrolled in or complete that follow on from courses complete (they require at least one
// course, and every course they require is complete).
export function suggestedCourses(content: TrainingContent, progress: TrainingProgress): Set<string> {
  return new Set(content.courses
    .filter(c => !(c.id in progress.enrolled) && !done(progress, c.id) && c.requires.length > 0 && courseNeeds(content, progress, c).length === 0)
    .map(c => c.id))
}

// ---- modules and lessons ----

// The titles of what a module or lesson still needs: its own requirements not complete and, for a lesson, its module's. Empty: it is open.
export function itemNeeds(course: TrainingCourse, progress: TrainingProgress, id: string): string[] {
  // once the post-test has been taken, everything is open (to review what it pointed to)
  if (course.exams.some(x => (progress.attempts[x.id]?.length ?? 0) > 0)) return []
  const titles = new Map<string, string>()
  for (const m of course.modules) {
    titles.set(m.id, m.title)
    for (const l of m.lessons) titles.set(l.id, l.title)
  }
  const missing = (requires: string[]) => requires.filter(r => titles.has(r) && !done(progress, r)).map(r => titles.get(r)!)
  for (const m of course.modules) {
    if (m.id === id) return missing(m.requires)
    const lesson = m.lessons.find(l => l.id === id)
    if (lesson) return [...new Set([...missing(m.requires), ...missing(lesson.requires)])]
  }
  return []
}

export const isLocked = (course: TrainingCourse, progress: TrainingProgress, id: string): boolean => itemNeeds(course, progress, id).length > 0

export type ItemState = 'tested' | 'complete' | 'progress' | 'locked' | 'open'
export const STATE_LABEL: Record<ItemState, string> = { tested: 'Tested out', complete: 'Complete', progress: 'In progress', locked: 'Locked', open: 'Open' }

// The articles of a module or lesson.
function articleIdsIn(course: TrainingCourse, id: string): string[] {
  for (const m of course.modules) {
    if (m.id === id) return m.lessons.flatMap(l => l.articles.map(a => a.id))
    const lesson = m.lessons.find(l => l.id === id)
    if (lesson) return lesson.articles.map(a => a.id)
  }
  return []
}

// Whether the pre-test tested out of an article, or of every article of a module or lesson.
export function testedOut(course: TrainingCourse, progress: TrainingProgress, id: string): boolean {
  const out = new Set(progress.pretests[course.id]?.testedOut ?? [])
  if (out.has(id)) return true
  const ids = articleIdsIn(course, id)
  return ids.length > 0 && ids.every(a => out.has(a))
}

// A module's or lesson's state: tested out of (the pre-test), complete when marked so, locked while it needs something, in progress once anything
// in it is done or tried, else open.
export function itemState(course: TrainingCourse, progress: TrainingProgress, id: string): ItemState {
  if (done(progress, id) && testedOut(course, progress, id)) return 'tested'
  if (done(progress, id)) return 'complete'
  if (isLocked(course, progress, id)) return 'locked'
  const tried = (aid: string) => (progress.attempts[aid]?.length ?? 0) > 0
  for (const m of course.modules) {
    const lessons = m.id === id ? m.lessons : m.lessons.filter(l => l.id === id)
    if (lessons.length === 0) continue
    const started = lessons.some(l => done(progress, l.id) || l.quizzes.some(q => tried(q.id)) || l.articles.some(a => done(progress, a.id) || (a.practice && done(progress, a.practice.id))))
      || (m.id === id && m.tests.some(t => tried(t.id)))
    return started ? 'progress' : 'open'
  }
  return 'open'
}

// ---- the next step ----

export type StepKind = 'pretest' | 'article' | 'quiz' | 'test' | 'practice' | 'exam'
export interface Step {
  kind: StepKind
  // The thing to do: an article, a quiz, test or exam, a practice.
  id: string
  // Where it is, in words: "Collisions › When they collide", "Wants and needs › Quiz", "Practice: The want", "the exam".
  words: string
  // Where Continue goes, and the tab it opens there.
  path: LearningPath
  level: LearningLevel
  tab: string
}

// The first thing in the course not done yet: the pre-test while it is due; then, in reading order, skipping what is locked, each lesson's articles,
// then its quiz; each module's test after its lessons; then the practice not met; then the post-test. None: everything is done.
// When a complete staff role course must be recertified (its months after completion), or null when it lasts (LUI L8).
export function recertBy(course: TrainingCourse, progress: TrainingProgress): Date | null {
  const at = progress.completed[course.id]
  return at && (course.roles ?? []).length > 0 ? lapsesAt(course, at) : null
}
export const recertDue = (course: TrainingCourse, progress: TrainingProgress, now: Date = new Date()): boolean => {
  const by = recertBy(course, progress)
  return by !== null && by.getTime() <= now.getTime()
}

export function nextStep(course: TrainingCourse, progress: TrainingProgress, now: Date = new Date()): Step | null {
  if (done(progress, course.id)) {
    // a staff role's course past its time: recertify by passing the post-test again (LUI L8)
    return recertDue(course, progress, now) && course.exams[0]
      ? { kind: 'exam', id: course.exams[0].id, words: 'Recertify: the post-test', path: { courseId: course.id, moduleId: null, lessonId: null, articleId: null }, level: 'course', tab: 'exams' }
      : null
  }
  const at = (moduleId: string | null, lessonId: string | null = null, articleId: string | null = null): LearningPath => ({ courseId: course.id, moduleId, lessonId, articleId })
  if (pretestDue(course, progress)) return { kind: 'pretest', id: course.exams[0].id, words: 'the pre-test', path: at(null), level: 'course', tab: 'exams' }
  for (const m of course.modules) {
    if (isLocked(course, progress, m.id)) continue
    for (const l of m.lessons) {
      if (isLocked(course, progress, l.id)) continue
      const article = l.articles.find(a => !done(progress, a.id))
      if (article) return { kind: 'article', id: article.id, words: `${l.title} › ${article.title}`, path: at(m.id, l.id, article.id), level: 'article', tab: 'reading' }
      const quiz = l.quizzes.find(q => !passed(progress, q.id))
      if (quiz && !done(progress, l.id)) return { kind: 'quiz', id: quiz.id, words: `${l.title} › ${quiz.title}`, path: at(m.id, l.id), level: 'lesson', tab: 'quizzes' }
    }
    const test = m.tests.find(t => !passed(progress, t.id))
    if (test && !done(progress, m.id) && m.lessons.every(l => !isLocked(course, progress, l.id))) {
      return { kind: 'test', id: test.id, words: `${m.title} › ${test.title}`, path: at(m.id), level: 'module', tab: 'tests' }
    }
  }
  const practice = practicesOf(course).find(p => !done(progress, p.practice.id) && !isLocked(course, progress, p.lesson.id))
  if (practice) {
    return { kind: 'practice', id: practice.practice.id, words: `Practice: ${practice.article.title}`, path: at(practice.module.id, practice.lesson.id, practice.article.id), level: 'article', tab: 'practice' }
  }
  const exam = course.exams.find(x => !passed(progress, x.id))
  if (exam && postOpen(course, progress)) return { kind: 'exam', id: exam.id, words: 'the post-test', path: at(null), level: 'course', tab: 'exams' }
  return null
}

// ---- the exam: the pre-test and the post-test (LUI L4) ----

export interface RestLeft { articles: number; quizzes: number; tests: number; practice: number }

// What of a course is still to do before its post-test: articles not done, quizzes and tests not passed (or their lesson or module not complete),
// practice not met. (The server holds the post-test by the same count.)
export function restLeft(course: TrainingCourse, progress: TrainingProgress): RestLeft {
  const lessons = course.modules.flatMap(m => m.lessons)
  return {
    articles: lessons.reduce((n, l) => n + l.articles.filter(a => !done(progress, a.id)).length, 0),
    quizzes: lessons.reduce((n, l) => n + l.quizzes.filter(q => !passed(progress, q.id) && !done(progress, l.id)).length, 0),
    tests: course.modules.reduce((n, m) => n + m.tests.filter(t => !passed(progress, t.id) && !done(progress, m.id)).length, 0),
    practice: practicesOf(course).filter(p => !done(progress, p.practice.id)).length,
  }
}

export const restDone = (left: RestLeft): boolean => left.articles + left.quizzes + left.tests + left.practice === 0

// "18 articles, 7 quizzes, 3 tests and 7 practice to go".
export function restLeftText(left: RestLeft): string {
  const n = (count: number, one: string, many: string) => (count === 0 ? [] : [`${count} ${count === 1 ? one : many}`])
  const parts = [...n(left.articles, 'article', 'articles'), ...n(left.quizzes, 'quiz', 'quizzes'), ...n(left.tests, 'test', 'tests'), ...n(left.practice, 'practice', 'practice')]
  return parts.length === 0 ? 'nothing to go' : `${and(parts)} to go`
}

// The post-test is open once the rest of the course is complete.
export const postOpen = (course: TrainingCourse, progress: TrainingProgress): boolean => course.exams.length > 0 && restDone(restLeft(course, progress))

// The pre-test is due while the course has an exam with questions, it was neither taken nor skipped, and no article of the course is done yet.
export function pretestDue(course: TrainingCourse, progress: TrainingProgress): boolean {
  if (!course.exams[0] || course.exams[0].text.trim() === '' || course.id in progress.pretests) return false
  return !course.modules.some(m => m.lessons.some(l => l.articles.some(a => done(progress, a.id))))
}

// ---- how far along ----

export interface HomeCounts {
  articles: [number, number]; quizzes: [number, number]; tests: [number, number]; practice: [number, number]
  // The articles the pre-test tested out of, and the lessons with a quiz whose articles it all tested out of.
  articlesTestedOut: number; lessonsTestedOut: number
}

// What is done of each part: articles done, quizzes and tests passed (or their lesson or module complete), practice met.
export function homeCounts(course: TrainingCourse, progress: TrainingProgress): HomeCounts {
  const lessons = course.modules.flatMap(m => m.lessons)
  const articles = lessons.flatMap(l => l.articles)
  const quizzes = lessons.flatMap(l => l.quizzes.map(q => ({ q, owner: l.id })))
  const tests = course.modules.flatMap(m => m.tests.map(q => ({ q, owner: m.id })))
  const practice = practicesOf(course)
  const checked = (list: Array<{ q: { id: string }; owner: string }>) => list.filter(x => passed(progress, x.q.id) || done(progress, x.owner)).length
  return {
    articles: [articles.filter(a => done(progress, a.id)).length, articles.length],
    quizzes: [checked(quizzes), quizzes.length],
    tests: [checked(tests), tests.length],
    practice: [practice.filter(p => done(progress, p.practice.id)).length, practice.length],
    articlesTestedOut: articles.filter(a => testedOut(course, progress, a.id)).length,
    lessonsTestedOut: lessons.filter(l => l.quizzes.length > 0 && testedOut(course, progress, l.id)).length,
  }
}

// The share of the course done, 0-100: its articles, quizzes, tests, practice and exam, each one step; a course marked complete is 100.
export function coursePercent(course: TrainingCourse, progress: TrainingProgress): number {
  if (done(progress, course.id)) return 100
  const c = homeCounts(course, progress)
  const exams = course.exams.length
  const total = c.articles[1] + c.quizzes[1] + c.tests[1] + c.practice[1] + exams
  if (total === 0) return 0
  const got = c.articles[0] + c.quizzes[0] + c.tests[0] + c.practice[0] + course.exams.filter(x => passed(progress, x.id)).length
  return Math.round((got / total) * 100)
}

// ---- Continue ----

// When the course was last worked on: the latest of its enrolment, what in it was marked complete and the attempts at its checks (ISO times).
export function lastWorked(course: TrainingCourse, progress: TrainingProgress): string {
  const ids = new Set<string>([course.id])
  const banks = new Set<string>(course.exams.map(x => x.id))
  for (const m of course.modules) {
    ids.add(m.id)
    m.tests.forEach(t => banks.add(t.id))
    for (const l of m.lessons) {
      ids.add(l.id)
      l.quizzes.forEach(q => banks.add(q.id))
      for (const a of l.articles) { ids.add(a.id); if (a.practice) ids.add(a.practice.id) }
    }
  }
  let latest = progress.enrolled[course.id] ?? ''
  for (const [id, at] of Object.entries(progress.completed)) if (ids.has(id) && at > latest) latest = at
  for (const [id, list] of Object.entries(progress.attempts)) if (banks.has(id)) for (const a of list) if (a.at > latest) latest = a.at
  return latest
}

// The courses enrolled in, the one worked on last first; complete courses after the rest.
export function continueOrder(content: TrainingContent, progress: TrainingProgress): TrainingCourse[] {
  const enrolled = content.courses.filter(c => c.id in progress.enrolled)
  const rank = (c: TrainingCourse) => (done(progress, c.id) ? 1 : 0)
  return enrolled
    .map((c, i) => ({ c, i, at: lastWorked(c, progress) }))
    .sort((a, b) => rank(a.c) - rank(b.c) || (a.at === b.at ? a.i - b.i : a.at < b.at ? 1 : -1))
    .map(x => x.c)
}
