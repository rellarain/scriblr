import type {
  CurriculumService, PracticeArea, PracticeCheck, TrainingArticle, TrainingAssessment, TrainingContent, TrainingContentDraft, TrainingCourse, TrainingCurriculum,
  StaffRole, TrainingLesson, TrainingModule, TrainingPractice,
} from '../../../../api/types'
import { indexOf, type LearningItemKind } from '../../learning/learningContent'
import { PRACTICE_WHAT } from '../../learning/practiceChecks'
import { assignQuestionIds } from '../../../../lib/markup/questionIds'
import { parseCached } from '../../../../lib/markup/parse'
import { inlineText } from '../../../../lib/markup/inline'
import { moveBefore, nudge } from '../plot/presetModel'

// The Instructor console's model, pure: the Learning courses as the builder edits them (the draft the server saves whole), the operations on it, and
// what the server would refuse. Every operation returns a new draft (the old one is left as it was), or the same draft when there is nothing to do.
// An id is the key of what a learner did (enrolled, completed, results), so it is made once and never changed: a move keeps it, a rename changes the title.
// The shape is the LUI round's (lui-v1.md): a course has modules (each with a test), lessons (an introduction, articles and a quiz), articles
// (the reading, exercises, and an optional practice with checks on the course project), one project and one exam (the test bank).

export type Draft = TrainingContentDraft
export type Kind = LearningItemKind
export type MakeRandom = () => number

// One quiz per lesson, one test per module, one exam and one project per course: more questions go into the bank.
export const LIMITS = { curricula: 50, courses: 500, modules: 100, lessons: 200, articles: 100, checks: 20, assessments: 1, projects: 1, requires: 50 } as const
export const FIELD_MAX = { title: 200, description: 2000, body: 100_000, within: 200, field: 80, fields: 20 } as const
export const WAIT_MAX = 720

export const KIND_LABEL: Record<Kind, string> = {
  curriculum: 'Curriculum', course: 'Course', module: 'Module', lesson: 'Lesson', article: 'Article', exercises: 'Exercises', practice: 'Practice',
  project: 'Project', quiz: 'Quiz', test: 'Test', exam: 'Exam',
}

export const draftOf = (content: TrainingContent): Draft => ({ curricula: content.curricula, courses: content.courses })

// What can be added inside each kind of thing (a new course may also be made inside a curriculum). An article's exercises come with it.
export const CHILD_KINDS: Partial<Record<Kind, Kind[]>> = {
  curriculum: ['course'], course: ['module', 'project', 'exam'], module: ['lesson', 'test'], lesson: ['article', 'quiz'], article: ['practice'],
}

// ---- ids ----

const CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789'

export function takenIds(draft: Draft): Set<string> {
  return new Set(indexOf({ schemaVersion: 3, ...draft }).keys())
}

// `<kind>-<six characters>`, one no other item has (ids are unique across the whole of the courses).
export function newId(kind: Kind, taken: Set<string>, random: MakeRandom = Math.random): string {
  for (;;) {
    let tail = ''
    for (let i = 0; i < 6; i++) tail += CHARS[Math.floor(random() * CHARS.length) % CHARS.length]
    const id = `${kind}-${tail}`
    if (!taken.has(id)) return id
  }
}

// ---- finding things ----

interface Located {
  kind: Kind
  // The thing itself, in the draft it was found in.
  item: { id: string; title?: string }
  // The id of what holds it (null for a curriculum and a course), and the course it is in.
  parentId: string | null
  course: TrainingCourse | null
  // The list it is in (an article's exercises and practice are in none), and where to put a changed list back.
  list: Array<{ id: string }> | null
  put: (list: Array<{ id: string }>) => void
}

const none = () => {}

function locate(draft: Draft, id: string): Located | null {
  const curriculum = draft.curricula.find(c => c.id === id)
  if (curriculum) return { kind: 'curriculum', item: curriculum, parentId: null, course: null, list: draft.curricula, put: l => { draft.curricula = l as TrainingCurriculum[] } }
  for (const course of draft.courses) {
    if (course.id === id) return { kind: 'course', item: course, parentId: null, course, list: draft.courses, put: l => { draft.courses = l as TrainingCourse[] } }
    const project = course.projects.find(x => x.id === id)
    if (project) return { kind: 'project', item: project, parentId: course.id, course, list: course.projects, put: l => { course.projects = l as never } }
    const exam = course.exams.find(x => x.id === id)
    if (exam) return { kind: 'exam', item: exam, parentId: course.id, course, list: course.exams, put: l => { course.exams = l as never } }
    for (const mod of course.modules) {
      if (mod.id === id) return { kind: 'module', item: mod, parentId: course.id, course, list: course.modules, put: l => { course.modules = l as TrainingModule[] } }
      const test = mod.tests.find(x => x.id === id)
      if (test) return { kind: 'test', item: test, parentId: mod.id, course, list: mod.tests, put: l => { mod.tests = l as never } }
      for (const lesson of mod.lessons) {
        if (lesson.id === id) return { kind: 'lesson', item: lesson, parentId: mod.id, course, list: mod.lessons, put: l => { mod.lessons = l as TrainingLesson[] } }
        const quiz = lesson.quizzes.find(x => x.id === id)
        if (quiz) return { kind: 'quiz', item: quiz, parentId: lesson.id, course, list: lesson.quizzes, put: l => { lesson.quizzes = l as never } }
        for (const article of lesson.articles) {
          if (article.id === id) return { kind: 'article', item: article, parentId: lesson.id, course, list: lesson.articles, put: l => { lesson.articles = l as TrainingArticle[] } }
          if (article.exercises.id === id) return { kind: 'exercises', item: article.exercises, parentId: article.id, course, list: null, put: none }
          if (article.practice?.id === id) return { kind: 'practice', item: article.practice, parentId: article.id, course, list: null, put: () => { article.practice = null } }
        }
      }
    }
  }
  return null
}

export const kindOf = (draft: Draft, id: string): Kind | null => locate(draft, id)?.kind ?? null

export function find(draft: Draft, id: string): { kind: Kind; item: { id: string; title?: string }; parentId: string | null; courseId: string | null } | null {
  const found = locate(draft, id)
  return found ? { kind: found.kind, item: found.item, parentId: found.parentId, courseId: found.course?.id ?? null } : null
}

// What a thing is called: its title, or for an article's exercises and practice, what they are.
export const labelOf = (kind: Kind, title: string | undefined): string => (kind === 'exercises' || kind === 'practice' ? KIND_LABEL[kind] : (title ?? '').trim() || `Untitled ${KIND_LABEL[kind].toLowerCase()}`)

const clone = (draft: Draft): Draft => structuredClone(draft)

// ---- adding ----

const count = (n: number, cap: number, what: string): string | null => (n >= cap ? `There can be at most ${cap} ${what} here.` : null)
// A lesson, module or course has one quiz, test, exam or project; an article one practice.
const one = (n: number, owner: string, what: string, more: string): string | null => (n >= 1 ? `A ${owner} has one ${what}: ${more}` : null)

// Why a thing of this kind cannot be added inside `parentId` (a cap), or null when it can.
export function canAdd(draft: Draft, kind: Kind, parentId: string | null): string | null {
  switch (kind) {
    case 'curriculum': return count(draft.curricula.length, LIMITS.curricula, 'curricula')
    case 'course': return count(draft.courses.length, LIMITS.courses, 'courses in all')
    case 'exercises': return 'An article’s exercises come with it.'
    default: {
      const parent = parentId ? locate(draft, parentId) : null
      if (!parent) return 'There is nothing to add it to.'
      const course = parent.item as TrainingCourse, mod = parent.item as TrainingModule, lesson = parent.item as TrainingLesson, article = parent.item as TrainingArticle
      if (kind === 'module') return count(course.modules.length, LIMITS.modules, 'modules')
      if (kind === 'project') return one(course.projects.length, 'course', 'project', 'it gathers every article’s practice.')
      if (kind === 'exam') return one(course.exams.length, 'course', 'exam', 'write more questions in its test bank.')
      if (kind === 'lesson') return count(mod.lessons.length, LIMITS.lessons, 'lessons')
      if (kind === 'test') return one(mod.tests.length, 'module', 'test', 'write more questions in it.')
      if (kind === 'article') return count(lesson.articles.length, LIMITS.articles, 'articles')
      if (kind === 'practice') return article.practice ? 'An article has one practice: add more checks to it.' : null
      return one(lesson.quizzes.length, 'lesson', 'quiz', 'write more questions in it.')
    }
  }
}

const bank = (id: string, title: string): TrainingAssessment => ({ id, title, description: '', passMark: 70, text: '', draw: 0 })

// A new item of `kind`, last in its list, with a title that is not blank (the server refuses a blank one). A new course made inside a curriculum joins
// it; a new article comes with its exercises. Returns the new draft and the new id (the draft itself when it could not be added).
export function add(draft: Draft, kind: Kind, parentId: string | null, random: MakeRandom = Math.random): { draft: Draft; id: string | null } {
  if (canAdd(draft, kind, parentId)) return { draft, id: null }
  const next = clone(draft)
  const taken = takenIds(next)
  const id = newId(kind, taken, random)
  taken.add(id)
  const title = `New ${KIND_LABEL[kind].toLowerCase()}`
  if (kind === 'curriculum') next.curricula.push({ id, title, description: '', hue: null, service: 'user', courseIds: [] })
  else if (kind === 'course') {
    next.courses.push({ id, title, description: '', hue: null, requires: [], waitHours: 0, covers: {}, modules: [], projects: [], exams: [], roles: [], recertifyMonths: 0 })
    const curriculum = parentId ? next.curricula.find(c => c.id === parentId) : undefined
    if (curriculum) curriculum.courseIds.push(id)
  } else {
    const parent = locate(next, parentId as string)!.item as TrainingCourse & TrainingModule & TrainingLesson & TrainingArticle
    if (kind === 'module') parent.modules.push({ id, title, description: '', requires: [], lessons: [], tests: [] })
    else if (kind === 'project') parent.projects.push({ id, title, description: '' })
    else if (kind === 'exam') parent.exams.push(bank(id, title))
    else if (kind === 'lesson') parent.lessons.push({ id, title, description: '', intro: '', requires: [], articles: [], quizzes: [] })
    else if (kind === 'test') parent.tests.push(bank(id, title))
    else if (kind === 'article') parent.articles.push({ id, title, description: '', body: '', exercises: { id: newId('exercises', taken, random), text: '' }, practice: null })
    else if (kind === 'practice') parent.practice = { id, text: '', checks: [] }
    else parent.quizzes.push(bank(id, title))
  }
  return { draft: next, id }
}

// ---- changing ----

// The draft with every question of every bank (quizzes, tests, exams) and every article's exercises given its permanent id (`????#q7f3a`;
// lib/markup/questionIds.ts); the same draft when every question has one.
export function withQuestionIds(draft: Draft, random?: MakeRandom): Draft {
  let changed = false
  const ided = <T extends { text: string }>(a: T): T => {
    const text = assignQuestionIds(a.text ?? '', random)
    if (text === (a.text ?? '')) return a
    changed = true
    return { ...a, text }
  }
  const courses = draft.courses.map(c => ({
    ...c,
    exams: c.exams.map(ided),
    modules: c.modules.map(m => ({
      ...m,
      tests: m.tests.map(ided),
      lessons: m.lessons.map(l => ({ ...l, quizzes: l.quizzes.map(ided), articles: l.articles.map(a => ({ ...a, exercises: ided(a.exercises) })) })),
    })),
  }))
  return changed ? { ...draft, courses } : draft
}

export interface Fields {
  title: string; description: string; hue: number | null; service: CurriculumService
  intro: string; body: string; passMark: number; text: string; draw: number; waitHours: number
  roles: StaffRole[]; recertifyMonths: number
}

export function patch(draft: Draft, id: string, fields: Partial<Fields>): Draft {
  const next = clone(draft)
  const found = locate(next, id)
  if (!found) return draft
  Object.assign(found.item, fields)
  return next
}

// ---- prerequisites ----

// A course's modules and lessons in reading order, with the module each is in (a module is in itself).
function readingOrder(course: TrainingCourse): Array<{ kind: 'module' | 'lesson'; id: string; title: string; moduleId: string; moduleTitle: string }> {
  return course.modules.flatMap(m => [
    { kind: 'module' as const, id: m.id, title: m.title, moduleId: m.id, moduleTitle: m.title },
    ...m.lessons.map(l => ({ kind: 'lesson' as const, id: l.id, title: l.title, moduleId: m.id, moduleTitle: m.title })),
  ])
}

// The courses that need `courseId`, directly or through others (they can't be what it needs).
function needing(draft: Draft, courseId: string): Set<string> {
  const out = new Set<string>([courseId])
  let grew = true
  while (grew) {
    grew = false
    for (const c of draft.courses) if (!out.has(c.id) && c.requires.some(r => out.has(r))) { out.add(c.id); grew = true }
  }
  return out
}

// What a course, module or lesson can require: for a course, the courses that don't need it; for a module or lesson, what comes before it in its
// course, never the module it is in.
export function requireChoices(draft: Draft, id: string): Array<{ id: string; label: string }> {
  const found = locate(draft, id)
  if (!found) return []
  if (found.kind === 'course') {
    const blocked = needing(draft, id)
    return draft.courses.filter(c => !blocked.has(c.id)).map(c => ({ id: c.id, label: labelOf('course', c.title) }))
  }
  if ((found.kind !== 'module' && found.kind !== 'lesson') || !found.course) return []
  const order = readingOrder(found.course)
  const at = order.findIndex(o => o.id === id)
  const own = order[at]?.moduleId
  return order.slice(0, at).filter(o => o.id !== own).map(o => ({ id: o.id, label: o.kind === 'module' ? `Module: ${labelOf('module', o.title)}` : `${labelOf('module', o.moduleTitle)} › ${labelOf('lesson', o.title)}` }))
}

export function setRequires(draft: Draft, id: string, ids: string[]): Draft {
  const allowed = new Set(requireChoices(draft, id).map(c => c.id))
  const next = clone(draft)
  const found = locate(next, id)
  if (!found || !('requires' in found.item)) return draft
  ;(found.item as { requires: string[] }).requires = [...new Set(ids)].filter(r => allowed.has(r)).slice(0, LIMITS.requires)
  return next
}

// ---- what a question covers ----

// The question of a bank or an article's exercises, keyed `<owner id>#<question id>`, with its words. Questions get their ids as the courses are
// saved, so a question just written has none yet and is not listed.
export function questionsOf(ownerId: string, text: string): Array<{ key: string; id: string; prompt: string }> {
  return parseCached(text).blocks.flatMap(b => (b.kind === 'question' && b.id ? [{ key: `${ownerId}#${b.id}`, id: b.id, prompt: inlineText(b.prompt) }] : []))
}

// What a question can be tagged with: the course's articles, lessons and modules, in reading order.
export function coverChoices(course: TrainingCourse): Array<{ id: string; label: string }> {
  return course.modules.flatMap(m => [
    { id: m.id, label: `Module: ${labelOf('module', m.title)}` },
    ...m.lessons.flatMap(l => [
      { id: l.id, label: `Lesson: ${labelOf('lesson', l.title)}` },
      ...l.articles.map(a => ({ id: a.id, label: `Article: ${labelOf('article', a.title)}` })),
    ]),
  ])
}

// Where a bank or an article's exercises were written: what its questions cover unless tagged.
export function homeOf(draft: Draft, ownerId: string): string {
  const found = locate(draft, ownerId)
  if (!found) return ''
  const parent = found.parentId ? locate(draft, found.parentId) : null
  if (found.kind === 'exam') return 'the whole course'
  return parent ? labelOf(parent.kind, parent.item.title) : ''
}

export function setCovers(draft: Draft, courseId: string, key: string, items: string[]): Draft {
  const next = clone(draft)
  const course = next.courses.find(c => c.id === courseId)
  if (!course) return draft
  const allowed = new Set(coverChoices(course).map(c => c.id))
  const kept = [...new Set(items)].filter(i => allowed.has(i))
  const covers = { ...course.covers }
  if (kept.length) covers[key] = kept
  else delete covers[key]
  course.covers = covers
  return next
}

// ---- practice checks ----

export function addCheck(draft: Draft, practiceId: string): Draft {
  const next = clone(draft)
  const found = locate(next, practiceId)
  if (!found || found.kind !== 'practice') return draft
  const practice = found.item as TrainingPractice
  if (practice.checks.length >= LIMITS.checks) return draft
  const ids = new Set(practice.checks.map(c => c.id))
  let n = practice.checks.length + 1
  while (ids.has(`c${n}`)) n++
  practice.checks.push({ id: `c${n}`, area: 'outline', what: 'chapter', count: 1, within: '', fields: [] })
  return next
}

// A change of one check; a new area starts on what that area counts first.
export function patchCheck(draft: Draft, practiceId: string, checkId: string, fields: Partial<Omit<PracticeCheck, 'id'>>): Draft {
  const next = clone(draft)
  const found = locate(next, practiceId)
  if (!found || found.kind !== 'practice') return draft
  const check = (found.item as TrainingPractice).checks.find(c => c.id === checkId)
  if (!check) return draft
  Object.assign(check, fields)
  if (fields.area) {
    const area = fields.area as PracticeArea
    if (!PRACTICE_WHAT[area].includes(check.what)) check.what = PRACTICE_WHAT[area][0]
    if (area !== 'world' && area !== 'plot') check.fields = []
  }
  check.count = Math.max(1, Math.min(100_000, Math.round(check.count || 1)))
  check.fields = check.fields.map(f => f.trim()).filter(Boolean).slice(0, FIELD_MAX.fields)
  return next
}

export function removeCheck(draft: Draft, practiceId: string, checkId: string): Draft {
  const next = clone(draft)
  const found = locate(next, practiceId)
  if (!found || found.kind !== 'practice') return draft
  const practice = found.item as TrainingPractice
  practice.checks = practice.checks.filter(c => c.id !== checkId)
  return next
}

// ---- what names what ----

// What the server refuses and a change can leave behind: a curriculum naming a course that is gone, a prerequisite that is gone or no longer comes
// before, a question key whose bank left the course, a tag naming something no longer in the course.
function pruneReferences(draft: Draft): void {
  const courses = new Set(draft.courses.map(c => c.id))
  for (const curriculum of draft.curricula) curriculum.courseIds = curriculum.courseIds.filter(id => courses.has(id))
  for (const course of draft.courses) {
    course.requires = course.requires.filter(id => courses.has(id) && id !== course.id)
    const order = readingOrder(course)
    order.forEach((o, i) => {
      const node = o.kind === 'module' ? course.modules.find(m => m.id === o.id)! : course.modules.flatMap(m => m.lessons).find(l => l.id === o.id)!
      const before = new Set(order.slice(0, i).filter(x => x.id !== o.moduleId).map(x => x.id))
      node.requires = node.requires.filter(id => before.has(id))
    })
    const owners = new Set([
      ...course.exams.map(x => x.id),
      ...course.modules.flatMap(m => [...m.tests.map(t => t.id), ...m.lessons.flatMap(l => [...l.quizzes.map(q => q.id), ...l.articles.map(a => a.exercises.id)])]),
    ])
    const targets = new Set(coverChoices(course).map(c => c.id))
    const covers: Record<string, string[]> = {}
    for (const [key, items] of Object.entries(course.covers)) {
      const kept = items.filter(i => targets.has(i))
      if (owners.has(key.split('#')[0]) && kept.length) covers[key] = kept
    }
    course.covers = covers
  }
}

// Deleting a curriculum leaves its courses (they are in no curriculum then); deleting anything else takes what is inside it, and takes it out of
// what names it. An article's exercises go only with their article.
export function remove(draft: Draft, id: string): Draft {
  const next = clone(draft)
  const found = locate(next, id)
  if (!found || found.kind === 'exercises') return draft
  if (found.list) found.put(found.list.filter(x => x.id !== id))
  else found.put([])
  pruneReferences(next)
  return next
}

// ---- ordering ----

// Move an item before another of the same list (null = to the end).
export function moveItem(draft: Draft, id: string, beforeId: string | null): Draft {
  const next = clone(draft)
  const found = locate(next, id)
  if (!found?.list) return draft
  const list = moveBefore(found.list, id, beforeId)
  if (list === found.list) return draft
  found.put(list)
  pruneReferences(next)
  return next
}

// One place up or down in its list.
export function nudgeItem(draft: Draft, id: string, dir: -1 | 1): Draft {
  const next = clone(draft)
  const found = locate(next, id)
  if (!found?.list) return draft
  const list = nudge(found.list, id, dir)
  if (list === found.list) return draft
  found.put(list)
  pruneReferences(next)
  return next
}

const moveKey = (list: string[], id: string, before: string | null): string[] => {
  if (!list.includes(id) || id === before) return list
  const rest = list.filter(x => x !== id)
  const at = before ? rest.indexOf(before) : -1
  return at >= 0 ? [...rest.slice(0, at), id, ...rest.slice(at)] : [...rest, id]
}

// The ids a curriculum (its courses) or a course, module or lesson (what it requires) names, in order.
export function reorderRefs(draft: Draft, ownerId: string, refId: string, beforeId: string | null): Draft {
  const next = clone(draft)
  const owner = locate(next, ownerId)?.item as { courseIds?: string[]; requires?: string[] } | undefined
  const key = owner?.courseIds ? 'courseIds' : owner?.requires ? 'requires' : null
  if (!owner || !key) return draft
  const list = owner[key] as string[]
  const moved = moveKey(list, refId, beforeId)
  if (moved === list) return draft
  owner[key] = moved
  return next
}

export function nudgeRef(draft: Draft, ownerId: string, refId: string, dir: -1 | 1): Draft {
  const owner = locate(draft, ownerId)?.item as { courseIds?: string[]; requires?: string[] } | undefined
  const list = owner?.courseIds ?? owner?.requires
  if (!list) return draft
  const at = list.indexOf(refId)
  const to = at + dir
  if (at < 0 || to < 0 || to >= list.length) return draft
  return reorderRefs(draft, ownerId, refId, dir < 0 ? list[to] : list[to + 1] ?? null)
}

// ---- what a curriculum names ----

export function setMembership(draft: Draft, courseId: string, curriculumId: string, on: boolean): Draft {
  const curriculum = draft.curricula.find(c => c.id === curriculumId)
  if (!curriculum || !draft.courses.some(c => c.id === courseId) || curriculum.courseIds.includes(courseId) === on) return draft
  if (on && curriculum.courseIds.length >= LIMITS.courses) return draft
  const next = clone(draft)
  const target = next.curricula.find(c => c.id === curriculumId)!
  target.courseIds = on ? [...target.courseIds, courseId] : target.courseIds.filter(id => id !== courseId)
  return next
}

// ---- moving to another parent ----

const PARENT_KIND: Partial<Record<Kind, Kind>> = { module: 'course', lesson: 'module', article: 'lesson', quiz: 'lesson', test: 'module', project: 'course', exam: 'course' }

// Where an item can be moved to (never where it is): the other courses for a module, project or exam, the modules of every course for a lesson or a
// test, the lessons for an article or a quiz, each with the path to it. A curriculum and a course are not moved: a course is put in curricula
// (setMembership). An article's exercises and practice move with it.
export function parentChoices(draft: Draft, id: string): Array<{ id: string; label: string }> {
  const found = locate(draft, id)
  const want = found ? PARENT_KIND[found.kind] : undefined
  if (!found || !want) return []
  const out: Array<{ id: string; label: string }> = []
  for (const course of draft.courses) {
    const c = labelOf('course', course.title)
    if (want === 'course') out.push({ id: course.id, label: c })
    for (const mod of course.modules) {
      const m = `${c} › ${labelOf('module', mod.title)}`
      if (want === 'module') out.push({ id: mod.id, label: m })
      if (want === 'lesson') for (const lesson of mod.lessons) out.push({ id: lesson.id, label: `${m} › ${labelOf('lesson', lesson.title)}` })
    }
  }
  return out.filter(o => o.id !== found.parentId)
}

const LIST_KEY: Partial<Record<Kind, string>> = { module: 'modules', lesson: 'lessons', article: 'articles', quiz: 'quizzes', test: 'tests', project: 'projects', exam: 'exams' }
const CAP: Record<string, number> = { modules: LIMITS.modules, lessons: LIMITS.lessons, articles: LIMITS.articles, projects: LIMITS.projects, quizzes: 1, tests: 1, exams: 1 }

// Move an item to the end of another parent's list of the same kind. Its id (and what it holds) stays, so what learners did is kept; what named it
// and no longer can (a prerequisite that no longer comes before, a tag in the course it left) stops naming it.
export function moveTo(draft: Draft, id: string, parentId: string): Draft {
  if (!parentChoices(draft, id).some(c => c.id === parentId)) return draft
  const next = clone(draft)
  const found = locate(next, id)!
  const key = LIST_KEY[found.kind]!
  const target = locate(next, parentId)!.item as unknown as Record<string, Array<{ id: string }>>
  const moving = found.list!.find(x => x.id === id)!
  if (target[key].length >= CAP[key]) return draft
  found.put(found.list!.filter(x => x.id !== id))
  // (`found.put` replaced the list inside its owner; the target is another owner, so its list is read again.)
  const refreshed = locate(next, parentId)!.item as unknown as Record<string, Array<{ id: string }>>
  refreshed[key] = [...refreshed[key], moving]
  pruneReferences(next)
  return next
}

// Nothing has been written in it yet: the title it was made with (or none), no description, text or checks, and nothing inside or named. Deleting
// such an item needs no confirmation.
export function isBlank(draft: Draft, id: string): boolean {
  const found = locate(draft, id)
  if (!found) return false
  const item = found.item as unknown as Record<string, unknown>
  if (typeof item.title === 'string') {
    const title = item.title.trim()
    if (title !== '' && title !== `New ${KIND_LABEL[found.kind].toLowerCase()}`) return false
  }
  for (const key of ['description', 'intro', 'body', 'text']) if (typeof item[key] === 'string' && item[key] !== '') return false
  const exercises = item.exercises as { text?: string } | undefined
  if (exercises?.text) return false
  if (item.practice) return false
  for (const key of ['courseIds', 'modules', 'projects', 'exams', 'lessons', 'tests', 'articles', 'quizzes', 'checks', 'requires']) {
    const list = item[key]
    if (Array.isArray(list) && list.length > 0) return false
  }
  return true
}

// ---- what the server would refuse ----

export interface Fault { id: string; message: string }

// A blank title is the one thing an edit can leave that the server refuses (every other limit is held by the page: lengths, pass marks, caps,
// prerequisites and tags, which the operations keep in bounds).
export function faults(draft: Draft): Fault[] {
  const out: Fault[] = []
  const check = (kind: Kind, item: { id: string; title: string }) => { if (item.title.trim() === '') out.push({ id: item.id, message: `${KIND_LABEL[kind]} needs a title.` }) }
  for (const c of draft.curricula) check('curriculum', c)
  for (const course of draft.courses) {
    check('course', course)
    course.projects.forEach(p => check('project', p))
    course.exams.forEach(x => check('exam', x))
    for (const mod of course.modules) {
      check('module', mod)
      mod.tests.forEach(t => check('test', t))
      for (const lesson of mod.lessons) {
        check('lesson', lesson)
        lesson.quizzes.forEach(q => check('quiz', q))
        lesson.articles.forEach(a => check('article', a))
      }
    }
  }
  return out
}

// A course's colour for the editor: its own hue, else its first curriculum's (null when neither has one).
export function inheritedHue(draft: Draft, courseId: string): number | null {
  return draft.curricula.find(c => c.courseIds.includes(courseId) && c.hue !== null)?.hue ?? null
}
