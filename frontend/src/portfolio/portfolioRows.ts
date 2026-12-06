import type { AccountPlan, AccountView, CurriculumService, TrainingCourse, TrainingProject, TrainingState } from '../api/types'
import { courseProgress, curriculaOf, indexOf, practicesOf, progressText } from '../assets/Interfaces/learning/learningContent'
import { MAX_STEP } from '../lib/plans'
import { addDays, weekOf } from '../lib/projection'
import type { RoleKey } from '../schedule/roleCalendar'

// UUI Account › Portfolio (U7): learning progress only (the books a writer writes are on the Writer's Dash). What each course built (a writing
// course's project becomes a project shelf once the course is complete; a reading course's, an annotated copy), the courses with how far along
// each is, the quizzes, tests and exams with their scores, a certificate for each course finished, and the work done each week. It reads what
// Learning keeps (the courses and one learner's progress); where a course project went is kept in the settings store.

export const PLACEMENTS_KEY = 'scriblr.portfolio.placements'
// A course project's place: the Writer project it became, or null when it was cleared (the course, its scores and certificate stay).
export type Placements = Record<string, { projectId: string | null; at: string }>

export const serviceOf = (state: TrainingState, course: TrainingCourse): CurriculumService => curriculaOf(state.content, course.id)[0]?.service ?? 'user'
// A course's colour is its service's role: writing, reading, or learning (user training).
export const ROLE_OF_SERVICE: Record<CurriculumService, RoleKey> = { writer: 'writing', reader: 'reading', user: 'learning' }
export const SERVICE_WORD: Record<CurriculumService, string> = { writer: 'writing', reader: 'reading', user: 'user training' }
const enrolledCourses = (state: TrainingState) => state.content.courses.filter(c => state.progress.enrolled[c.id] || state.progress.completed[c.id])

export interface CourseRow { course: TrainingCourse; service: CurriculumService; pct: number; text: string; completeAt: string | null }
export function courseRows(state: TrainingState): CourseRow[] {
  return enrolledCourses(state).map(course => {
    const p = courseProgress(course, state.progress)
    const completeAt = state.progress.completed[course.id] ?? null
    const pct = completeAt ? 100 : p.lessons ? Math.round((p.lessonsDone / p.lessons) * 100) : 0
    return { course, service: serviceOf(state, course), pct, text: progressText(course, state.progress), completeAt }
  })
}

export type BuiltState = 'building' | 'pending' | 'placed' | 'cleared'
export interface BuiltRow {
  course: TrainingCourse
  project: TrainingProject
  service: CurriculumService
  done: number
  total: number
  state: BuiltState
  projectId: string | null
  completeAt: string | null
  // A writing course's Writer project, made at enrolment (LUI L5): it is put on a shelf once the course is complete. None for a course taken before.
  courseProjectId: string | null
}

// Each enrolled course's projects: being built while the course runs; once it is complete a writing course's project waits for a shelf, then is
// on one (or was cleared).
export function builtRows(state: TrainingState, placements: Placements): BuiltRow[] {
  return enrolledCourses(state).flatMap(course => course.projects.map(project => {
    const completeAt = state.progress.completed[course.id] ?? null
    const practice = practicesOf(course)
    const done = practice.filter(p => state.progress.completed[p.practice.id]).length
    const placed = placements[project.id]
    const service = serviceOf(state, course)
    const built: BuiltState = placed ? (placed.projectId ? 'placed' : 'cleared') : completeAt && service === 'writer' ? 'pending' : 'building'
    return { course, project, service, done, total: practice.length, state: built, projectId: placed?.projectId ?? null, completeAt, courseProjectId: state.progress.projects?.[course.id] ?? null }
  }))
}

export interface AssessmentRow { id: string; kind: 'quiz' | 'test' | 'exam'; title: string; course: string; score: number; passed: boolean; at: string }
export function assessmentRows(state: TrainingState): AssessmentRow[] {
  const index = indexOf(state.content)
  const titles = new Map<string, string>()
  const courseOf = new Map<string, string>()
  for (const course of state.content.courses) {
    for (const x of course.exams) { titles.set(x.id, x.title); courseOf.set(x.id, course.title) }
    for (const m of course.modules) {
      for (const t of m.tests) { titles.set(t.id, t.title); courseOf.set(t.id, course.title) }
      for (const l of m.lessons) for (const q of l.quizzes) { titles.set(q.id, q.title); courseOf.set(q.id, course.title) }
    }
  }
  return Object.entries(state.progress.attempts).flatMap(([id, attempts]) => {
    const last = attempts[attempts.length - 1]
    const kind = index.get(id)?.kind
    if (!last || (kind !== 'quiz' && kind !== 'test' && kind !== 'exam')) return []
    return [{ id, kind, title: titles.get(id) ?? id, course: courseOf.get(id) ?? '', score: Math.round(last.score), passed: last.passed, at: last.at }]
  }).sort((a, b) => b.at.localeCompare(a.at))
}

export const certificates = (state: TrainingState): Array<{ course: TrainingCourse; at: string }> =>
  state.content.courses.flatMap(course => (state.progress.completed[course.id] ? [{ course, at: state.progress.completed[course.id] }] : [])).sort((a, b) => b.at.localeCompare(a.at))

// What was done in each of the last `weeks` weeks (completions and attempts): Learning does not record time spent yet.
export function weeklyWork(state: TrainingState, today: string, weeks = 8): Array<{ week: string; items: number }> {
  const first = addDays(weekOf(today), -7 * (weeks - 1))
  const out = Array.from({ length: weeks }, (_, i) => ({ week: addDays(first, i * 7), items: 0 }))
  const stamp = (iso: string) => {
    const d = new Date(iso)
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const slot = out.find(w => day >= w.week && day < addDays(w.week, 7))
    if (slot) slot.items += 1
  }
  for (const at of Object.values(state.progress.completed)) stamp(at)
  for (const attempts of Object.values(state.progress.attempts)) for (const a of attempts) stamp(a.at)
  return out
}

// The shelves the plan holds that no project is on.
export const freeShelves = (account: Pick<AccountView, 'limits' | 'usage'>): number => Math.max(0, account.limits.shelves - account.usage.projects)

// "Buy another shelf": the plan a step up on the Writer side (Free becomes Writer, Reader becomes Both), or null at the top step.
export function moreShelves(plan: AccountPlan): AccountPlan | null {
  if (plan.kind === 'free') return { ...plan, kind: 'writer', writerStep: 0 }
  if (plan.kind === 'reader') return { ...plan, kind: 'both', writerStep: 0 }
  return plan.writerStep >= MAX_STEP ? null : { ...plan, writerStep: plan.writerStep + 1 }
}
