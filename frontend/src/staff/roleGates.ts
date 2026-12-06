import type { StaffRole, TrainingContent, TrainingCourse, TrainingProgress } from '../api/types'
import type { Person } from './staffTypes'

// Role gates (LUI L8, as the server's role_gates.py): a course names the staff roles it is needed for and how long it lasts for them
// (`recertifyMonths`, 0: for good); being made one of those roles needs its courses complete and current. Someone's finished courses are the owner's
// own Learning progress (this machine's learner) or, for anyone else, what is recorded on the roster (`Person.courses`). The owner is never held back.

export const ROLES: StaffRole[] = ['helper', 'admin', 'instructor', 'designer', 'organizer', 'manager', 'director', 'planner']
export const ROLE_WORD: Record<StaffRole, string> = {
  helper: 'Helper', admin: 'Admin', instructor: 'Instructor', designer: 'Designer', organizer: 'Organizer', manager: 'Manager', director: 'Director', planner: 'Planner',
}
const OWNER_ID = 'owner'
const DAYS_A_MONTH = 30.437

export const roleCourses = (content: TrainingContent, role: StaffRole): TrainingCourse[] => content.courses.filter(c => (c.roles ?? []).includes(role))

// When a finished role course lapses, or null when it lasts.
export function lapsesAt(course: TrainingCourse, finished: string): Date | null {
  const months = course.recertifyMonths ?? 0
  if (months <= 0) return null
  return new Date(new Date(finished).getTime() + Math.round(months * DAYS_A_MONTH) * 86_400_000)
}

export const finishedOf = (person: Pick<Person, 'id' | 'courses'>, progress: TrainingProgress): Record<string, string> =>
  person.id === OWNER_ID ? progress.completed : person.courses ?? {}

export type CourseStanding = 'current' | 'lapsed' | 'missing'
export function standing(course: TrainingCourse, finished: string | undefined, now: Date = new Date()): CourseStanding {
  if (!finished) return 'missing'
  const until = lapsesAt(course, finished)
  return until && until.getTime() <= now.getTime() ? 'lapsed' : 'current'
}

// The role's courses the person has not completed, or whose certification has lapsed (titles); none for the owner.
export function roleGaps(person: Pick<Person, 'id' | 'courses'>, role: StaffRole, content: TrainingContent, progress: TrainingProgress, now: Date = new Date()): string[] {
  if (person.id === OWNER_ID) return []
  const done = finishedOf(person, progress)
  return roleCourses(content, role).filter(c => standing(c, done[c.id], now) !== 'current').map(c => c.title)
}

const and = (words: string[]) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`)
export const needsWords = (role: StaffRole, gaps: string[]): string => `Needs ${and(gaps)} complete (the ${ROLE_WORD[role]} role’s courses)`

// "Needed for the Helper and Admin roles · recertify every 12 months", or '' for a course no role needs.
export function rolesText(course: TrainingCourse): string {
  const roles = course.roles ?? []
  if (roles.length === 0) return ''
  const months = course.recertifyMonths ?? 0
  return `Needed for the ${and(roles.map(r => ROLE_WORD[r]))} ${roles.length === 1 ? 'role' : 'roles'}${months > 0 ? ` · recertify every ${months} ${months === 1 ? 'month' : 'months'}` : ''}`
}
