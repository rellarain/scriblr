import type {
  CurriculumService, PracticeCheck, TrainingAnswerIn, TrainingArticle, TrainingAssessment, TrainingAttempt, TrainingContent, TrainingContentDraft, TrainingCourse, TrainingPractice,
  TrainingProgress, TrainingState,
} from '../api/types'
import { COMPLETABLE, indexOf } from '../assets/Interfaces/learning/learningContent'
import { restDone, restLeft } from '../assets/Interfaces/learning/learningPlan'
import { localSlot } from '../assets/Interfaces/learning/learningTime'
import { matchesTextAnswer } from '../lib/markup/answers'
import type { MockAnswer } from './mockPresets'

// A pretend Learning API (`/api/training`, under its old name), shared by the design system's previews (mockBackend.ts) and the tests (test/learningBackend.ts): the
// courses and one learner's progress live in memory and answer the way the server does, every route with the whole state. A route returns its
// status and JSON body. `seedContent` is what the backend seeds (the curricula, no courses: the instructors write them); `sampleContent` adds a
// course in the LUI round's shape for the previews and tests (sample wording, not real courses).

const ok = (body: unknown): MockAnswer => ({ status: 200, body })
const fail = (status: number, detail: string): MockAnswer => ({ status, body: { detail } })
const AT = '2026-11-02T12:00:00.000Z'

const SEED: Array<[string, string, number, CurriculumService]> = [['user', 'User', 200, 'user'], ['writer', 'Writer', 30, 'writer'], ['reader', 'Reader', 280, 'reader'], ['admin', 'Admin', 340, 'user']]

export function seedContent(): TrainingContent {
  return {
    schemaVersion: 3,
    curricula: SEED.map(([id, role, hue, service]) => ({ id, title: `${role} Training`, description: `Access ${role.toLowerCase()} training resources here.`, hue, service, courseIds: [] })),
    courses: [],
  }
}

const bank = (id: string, title: string, text = ''): TrainingAssessment => ({ id, title, description: '', passMark: 70, text, draw: 0 })
const article = (id: string, title: string, body: string, questions: string, practice: TrainingPractice | null = null): TrainingArticle => ({
  id, title, description: '', body, exercises: { id: `${id}-ex`, text: questions }, practice,
})
const check = (id: string, area: PracticeCheck['area'], what: string, count = 1, within = '', fields: string[] = []): PracticeCheck => ({ id, area, what, count, within, fields })

// "Scenes that turn" (writing, two modules), "Revision passes" (writing, which requires it) and "Close reading" (reading, one): sample wording to show
// every part of a course.
export function sampleCourses(): TrainingCourse[] {
  return [
    {
      id: 'scenes', title: 'Scenes that turn', description: 'How a scene turns a character’s fortunes.', hue: null, requires: [], waitHours: 24, covers: {},
      modules: [
        {
          id: 'scenes-m1', title: 'Goals and stakes', description: '', requires: [],
          tests: [bank('scenes-t1', 'Goals and stakes', '????#qt01 What does a character chase on the surface?\n?! Their want\n?? Their need')],
          lessons: [{
            id: 'scenes-l1', title: 'Wants and needs', description: '', requires: [], intro: 'A character wants one thing and needs another.',
            quizzes: [{ ...bank('scenes-q1', 'Wants and needs', `????#qs01 Which of these is a scene?\n?! A quarrel that ends a friendship\n!! Something is different afterwards.\n?? A list of the castle's rooms\n!! Nothing changes.`), draw: 1 }],
            articles: [
              article('scenes-a1', 'The want', 'What the character chases on the surface.', '????#qw01 Which can a character get without changing?\n?! A want\n?? A need',
                { id: 'scenes-a1-pr', text: 'Give your hero a want of their own.', checks: [check('c1', 'world', 'character', 1, '', ['Goal'])] }),
              article('scenes-a2', 'The need', 'What the character must face to change.', '????#qn01 A need is what the character must ____ to change.\n? Type a word\n! face\n! learn'),
            ],
          }],
        },
        {
          id: 'scenes-m2', title: 'Turning points', description: '', requires: ['scenes-m1'], tests: [],
          lessons: [{
            id: 'scenes-l2', title: 'Collisions', description: '', requires: [], intro: 'When a want and a need can no longer both be had.', quizzes: [],
            articles: [article('scenes-a3', 'When they collide', 'Build toward it in three beats.', '', { id: 'scenes-a3-pr', text: 'Give a scene of your project a collision.', checks: [check('c1', 'outline', 'scene', 2, 'Chapter 3'), check('c2', 'draft', 'words', 300)] })],
          }],
        },
      ],
      projects: [{ id: 'scenes-p', title: 'Lighthouse Exercises', description: '' }],
      exams: [bank('scenes-x', 'Scenes that turn', '?????@training@scenes@scenes-m1@scenes-l1@scenes-a1#qw01')],
    },
    {
      id: 'revise', title: 'Revision passes', description: 'Reading a draft again, one pass at a time.', hue: null, requires: ['scenes'], waitHours: 0, covers: {},
      modules: [{
        id: 'revise-m1', title: 'Passes', description: '', requires: [], tests: [],
        lessons: [{ id: 'revise-l1', title: 'The first pass', description: '', requires: [], intro: '', quizzes: [], articles: [article('revise-a1', 'Reading for the story', 'Read it through once, for what happens.', '')] }],
      }],
      projects: [], exams: [],
    },
    {
      id: 'close', title: 'Close reading', description: 'Reading for how a book works.', hue: null, requires: [], waitHours: 0, covers: {},
      modules: [{
        id: 'close-m1', title: 'Narrators', description: '', requires: [], tests: [],
        lessons: [{ id: 'close-l1', title: 'Who is telling', description: '', requires: [], intro: '', quizzes: [], articles: [article('close-a1', 'Unreliable narrators', 'A narrator the reader learns to doubt.', '')] }],
      }],
      projects: [], exams: [],
    },
  ]
}

export function sampleContent(): TrainingContent {
  const content = seedContent()
  content.courses = sampleCourses()
  content.curricula.find(c => c.id === 'writer')!.courseIds = ['scenes', 'revise']
  content.curricula.find(c => c.id === 'reader')!.courseIds = ['close']
  return content
}

export const emptyProgress = (): TrainingProgress => ({ schemaVersion: 3, enrolled: {}, completed: {}, attempts: {}, answers: {}, review: {}, pretests: {}, projects: {}, books: {}, time: {}, disputes: [] })

const ASSESSMENT_KINDS = ['quiz', 'test', 'exam']

// `practiceCounts`: what the pretend project holds for a practice's check (`<practice id>#<check id>` -> how many), since it has no real project.
// A question's markup with an answer added under it (as the server's training_disputes.add_answer): after its last check line, with `why` under it.
export function addAnswerTo(text: string, questionId: string, answer: string, credit: number, why: string): string | null {
  const lines = text.split('\n')
  const start = lines.findIndex(l => new RegExp(`^\\s*\\?{4}#${questionId}(\\s|$)`).test(l) && !l.trimStart().startsWith('?????'))
  if (start < 0) return null
  let last = start
  for (let j = start + 1; j < lines.length; j++) {
    const t = lines[j].trim()
    if (!t) continue
    if (t.startsWith('????') || !'?!'.includes(t[0])) break
    last = j
  }
  const pct = Math.round(credit * 100)
  const words = answer.split(/\s+/).join(' ').replace(/([\\*@#[\]])/g, '\\$1')
  const added = [pct >= 100 ? `! ${words}` : `! ${words} {${pct}%}`, ...(why.trim() ? [`!! ${why.trim()}`] : [])]
  return [...lines.slice(0, last + 1), ...added, ...lines.slice(last + 1)].join('\n')
}

export function createMockLearning(initial: TrainingContent = sampleContent(), progress: TrainingProgress = emptyProgress(), practiceCounts: Record<string, number> = {}) {
  const state: TrainingState = { content: structuredClone(initial), progress: structuredClone(progress) }
  const snapshot = () => { settle(); return structuredClone(state) }

  // `parts` is the path after `/training`: [], ['content'], ['enrolments', id], ['completions', id], ['attempts', id].
  // The course an id is in.
  const courseOf = (id: string): TrainingCourse | undefined => {
    const index = indexOf(state.content)
    let at: string | null | undefined = id
    while (at && index.get(at)?.kind !== 'course') at = index.get(at)?.parent
    return state.content.courses.find(c => c.id === at)
  }
  // What a question covers: its tags, else its home (an exercise's article, a quiz's lesson, a test's module; an exam's own question none).
  const coveredBy = (key: string): string[] => {
    const owner = indexOf(state.content).get(key.split('#')[0])
    const tagged = courseOf(key.split('#')[0])?.covers[key]
    return tagged ?? (owner && owner.kind !== 'exam' && owner.parent ? [owner.parent] : [])
  }
  // As the server (training_store._settle): a course enrolled in with no exam is complete once the rest of it is.
  function settle() {
    for (const c of state.content.courses) {
      if (c.id in state.progress.enrolled && !(c.id in state.progress.completed) && !c.exams.length && c.modules.length && restDone(restLeft(c, state.progress))) state.progress.completed[c.id] = AT
    }
  }
  // As the server (training_store._take_answers): keep each answer, flag for review what wrong ones cover (the tags, else the home: an exercise's
  // article, a quiz's lesson, a test's module) and clear what this check covered with only right answers.
  function takeAnswers(answers: TrainingAnswerIn[], source: string, now: string) {
    const index = indexOf(state.content)
    const wrong = new Map<string, number>()
    const right = new Set<string>()
    for (const a of answers) {
      const owner = index.get(a.key.split('#')[0])
      if (!owner || !['exercises', 'quiz', 'test', 'exam'].includes(owner.kind)) continue
      state.progress.answers[a.key] = { credit: a.credit, at: now, text: a.text }
      if (a.credit === null) continue
      for (const item of coveredBy(a.key)) {
        if (a.credit < 1) wrong.set(item, (wrong.get(item) ?? 0) + 1)
        else right.add(item)
      }
    }
    for (const item of right) if (!wrong.has(item)) delete state.progress.review[item]
    for (const [item, n] of wrong) state.progress.review[item] = { at: now, source, wrong: n, kind: 'review' }
  }

  function route(method: string, parts: string[], body: unknown): MockAnswer {
    const [what, id] = parts
    const index = indexOf(state.content)
    if (parts.length === 0 && method === 'GET') return ok(snapshot())
    if (what === 'content' && method === 'PUT') {
      const draft = body as TrainingContentDraft
      state.content = { schemaVersion: 3, curricula: structuredClone(draft.curricula), courses: structuredClone(draft.courses) }
      const kept = indexOf(state.content)
      const kind = (i: string) => kept.get(i)?.kind
      state.progress.enrolled = Object.fromEntries(Object.entries(state.progress.enrolled).filter(([i]) => kind(i) === 'course'))
      state.progress.completed = Object.fromEntries(Object.entries(state.progress.completed).filter(([i]) => COMPLETABLE.includes(kind(i)!)))
      state.progress.attempts = Object.fromEntries(Object.entries(state.progress.attempts).filter(([i]) => ASSESSMENT_KINDS.includes(kind(i)!)))
      state.progress.answers = Object.fromEntries(Object.entries(state.progress.answers).filter(([k]) => ['exercises', ...ASSESSMENT_KINDS].includes(kind(k.split('#')[0])!)))
      state.progress.review = Object.fromEntries(Object.entries(state.progress.review).filter(([i]) => ['article', 'lesson', 'module'].includes(kind(i)!)))
      return ok(snapshot())
    }
    if (what === 'disputes' && method === 'POST' && parts.length === 1) {
      // as the server (training_store.dispute)
      const b = body as { key: string; checkId: string; answer: string; credit?: number; rationale: string }
      const owner = b.key.split('#')[0]
      if (!indexOf(state.content).has(owner) || !indexOf(state.content).has(b.checkId)) return fail(404, `no quiz, test, exam or exercises '${owner}'`)
      if (!b.rationale?.trim() || !b.answer?.trim()) return fail(422, 'a dispute needs its answer and why it should count')
      if (state.progress.disputes.some(d => d.status === 'waiting' && d.key === b.key && matchesTextAnswer(b.answer, [d.answer]))) return fail(409, 'this answer to this question is already waiting for an instructor')
      state.progress.disputes.push({
        id: `dsp-${state.progress.disputes.length + 1}`, key: b.key, checkId: b.checkId, answer: b.answer.trim(), credit: b.credit ?? 0, rationale: b.rationale.trim(),
        at: new Date().toISOString(), status: 'waiting', decidedBy: null, decidedByName: '', decidedAt: null, awarded: null, explanation: '', rescored: 0,
      })
      return ok(snapshot())
    }
    if (!id) return fail(404, 'unknown training route')
    const found = index.get(id)
    if (what === 'enrolments') {
      if (!found) return fail(404, `no course '${id}'`)
      if (found.kind !== 'course') return fail(422, `'${id}' is a ${found.kind}, not a course`)
      if (method === 'PUT') {
        // as the server: a course that requires others opens once they are complete (one enrolled in already stays so)
        const course = state.content.courses.find(c => c.id === id)!
        const missing = course.requires.flatMap(r => state.content.courses.filter(c => c.id === r)).filter(c => !(c.id in state.progress.completed)).map(c => c.title)
        if (!(id in state.progress.enrolled) && missing.length) {
          return fail(422, `${course.title} needs ${missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}`} complete first`)
        }
        state.progress.enrolled[id] ??= AT
        // as the server: a writing course with a project gets its Writer project (a pretend id here)
        const writing = state.content.curricula.find(c => c.courseIds.includes(id))?.service === 'writer'
        if (writing && course.projects.length && !state.progress.projects[id]) state.progress.projects[id] = `prj-${id}`
      } else if (method === 'DELETE') delete state.progress.enrolled[id]
      else return fail(405, 'method not allowed')
      return ok(snapshot())
    }
    if (what === 'completions') {
      if (!found) return fail(404, `no item '${id}'`)
      if (!COMPLETABLE.includes(found.kind)) return fail(422, `'${id}' is a ${found.kind}, not a course, module, lesson, article or practice`)
      if (method === 'PUT') state.progress.completed[id] ??= AT
      else if (method === 'DELETE') delete state.progress.completed[id]
      else return fail(405, 'method not allowed')
      return ok(snapshot())
    }
    if (what === 'attempts' && method === 'POST') {
      if (!found) return fail(404, `no assessment '${id}'`)
      if (!ASSESSMENT_KINDS.includes(found.kind)) return fail(422, `'${id}' is a ${found.kind}, not a quiz, test or exam`)
      const score = (body as { score?: number } | undefined)?.score
      if (typeof score !== 'number' || score < 0 || score > 100) return fail(422, 'a score is 0 to 100')
      const all = state.content.courses.flatMap(c => [...c.exams, ...c.modules.flatMap(m => [...m.tests, ...m.lessons.flatMap(l => l.quizzes)])])
      const mark = all.find(a => a.id === id)?.passMark ?? 70
      // as the server: a test or exam failed last time waits for its course's wait, and the exam (the post-test) for the rest of its course
      const course = courseOf(id)
      if (found.kind === 'exam' && course && !restDone(restLeft(course, state.progress))) return fail(409, 'the post-test opens once the rest of the course is complete')
      const latest = state.progress.attempts[id]?.at(-1)
      if (found.kind !== 'quiz' && course && latest && !latest.passed && course.waitHours > 0) {
        const opens = new Date(new Date(latest.at).getTime() + course.waitHours * 3_600_000)
        if (opens.getTime() > Date.now()) return fail(409, `the next try opens at ${opens.toISOString()}`)
      }
      const now = new Date().toISOString()
      const attempt: TrainingAttempt = { score, passed: score >= mark, at: now, answers: (body as { answers?: TrainingAnswerIn[] }).answers ?? [] }
      state.progress.attempts[id] = [...(state.progress.attempts[id] ?? []), attempt].slice(-20)
      takeAnswers((body as { answers?: TrainingAnswerIn[] }).answers ?? [], id, now)
      if (attempt.passed && found.parent) {
        // a staff role's course with a recertification time: its post-test passed again recertifies (as the server, LUI L8)
        const course = found.kind === 'exam' ? state.content.courses.find(c => c.id === found.parent) : undefined
        if (course && (course.recertifyMonths ?? 0) > 0 && state.progress.completed[found.parent]) state.progress.completed[found.parent] = now
        else state.progress.completed[found.parent] ??= AT
      }
      return ok(snapshot())
    }
    if (what === 'books' && method === 'PUT') {
      if (!found) return fail(404, `no course '${id}'`)
      if (found.kind !== 'course') return fail(422, `'${id}' is a ${found.kind}, not a course`)
      state.progress.books[id] = (body as { bookId: string }).bookId
      return ok(snapshot())
    }
    if (what === 'disputes' && method === 'POST' && parts[2] === 'decision') {
      // as the server (training_store.decide_dispute; the pretend API lets anyone decide: the Inbox itself asks for an instructor)
      const d = state.progress.disputes.find(x => x.id === id)
      if (!d) return fail(404, `no dispute '${id}'`)
      if (d.status !== 'waiting') return fail(409, `this dispute was ${d.status} already`)
      const b = body as { approve: boolean; credit?: number; explanation?: string }
      const explanation = (b.explanation ?? '').trim()
      if (!b.approve && !explanation) return fail(422, 'a declined dispute needs its explanation')
      const [owner, qid] = d.key.split('#')
      const holder = state.content.courses.flatMap(c => [...c.exams, ...c.modules.flatMap(m => [...m.tests, ...m.lessons.flatMap(l => [...l.quizzes, ...l.articles.map(a => a.exercises)])])]).find(x => x.id === owner)
      const credit = b.approve ? (b.credit ?? 1) : 0
      const text = holder ? addAnswerTo(holder.text, qid, d.answer, credit, explanation || (b.approve ? 'Accepted after a learner’s dispute.' : '')) : null
      if (!holder || text === null) return fail(404, `no question '${qid}' in '${owner}'`)
      holder.text = text
      let rescored = 0
      if (b.approve) {
        for (const [checkId, attempts] of Object.entries(state.progress.attempts)) {
          const mark = state.content.courses.flatMap(c => [...c.exams, ...c.modules.flatMap(m => [...m.tests, ...m.lessons.flatMap(l => l.quizzes)])]).find(x => x.id === checkId)?.passMark ?? 70
          for (const att of attempts) {
            let changed = false
            for (const a of att.answers ?? []) if (a.key === d.key && a.credit !== null && a.credit < credit && matchesTextAnswer(a.text, [d.answer])) { a.credit = credit; changed = true }
            if (!changed) continue
            const scored = (att.answers ?? []).map(a => a.credit).filter((c): c is number => c !== null)
            att.score = scored.length ? Math.round((scored.reduce((x, y) => x + y, 0) / scored.length) * 1000) / 10 : 100
            att.passed = att.score >= mark
            rescored += 1
          }
        }
        const latest = state.progress.answers[d.key]
        if (latest && latest.credit !== null && latest.credit < credit && matchesTextAnswer(latest.text, [d.answer])) latest.credit = credit
      }
      Object.assign(d, { status: b.approve ? 'approved' : 'declined', decidedBy: 'owner', decidedByName: 'Owner', decidedAt: new Date().toISOString(), awarded: b.approve ? credit : null, explanation, rescored })
      return ok(snapshot())
    }
    if (what === 'time' && method === 'POST') {
      // as the server (training_store.record_time): the local 10-minute slot, once, for a course enrolled in
      if (!found) return fail(404, `no course '${id}'`)
      if (found.kind !== 'course') return fail(422, `'${id}' is a ${found.kind}, not a course`)
      const where = (body as { where?: string } | undefined)?.where ?? 'learning'
      if (where !== 'learning' && where !== 'writer') return fail(422, `'${where}' is not learning or writer`)
      if (id in state.progress.enrolled) {
        const { date, slot } = localSlot(new Date())
        const day = ((state.progress.time[id] ??= {})[date] ??= { learning: [], writer: [] })
        if (!day[where].includes(slot)) day[where] = [...day[where], slot].sort((x, y) => x - y)
      }
      return ok(snapshot())
    }
    if (what === 'practice' && method === 'POST') {
      // the pretend API has no projects or books to count in: every check counts what `practiceCounts` says (nothing by default)
      if (!found) return fail(404, `no course '${id}'`)
      if (found.kind !== 'course') return fail(422, `'${id}' is a ${found.kind}, not a course`)
      const course = state.content.courses.find(c => c.id === id)!
      const results = course.modules.flatMap(m => m.lessons.flatMap(l => l.articles.flatMap(a => {
        if (!a.practice) return []
        const checks = a.practice.checks.map(c => { const have = practiceCounts[`${a.practice!.id}#${c.id}`] ?? 0; return { id: c.id, have, need: c.count, met: have >= c.count } })
        const met = checks.length > 0 && checks.every(c => c.met)
        if (met) state.progress.completed[a.practice.id] ??= AT
        return [{ practiceId: a.practice.id, checks, met }]
      })))
      return ok({ state: snapshot(), results, projectId: state.progress.projects[id] ?? null, bookId: state.progress.books[id] ?? null })
    }
    if (what === 'pretests' && method === 'POST') {
      // as the server (training_store.record_pretest)
      if (!found) return fail(404, `no course '${id}'`)
      if (found.kind !== 'course') return fail(422, `'${id}' is a ${found.kind}, not a course`)
      const course = state.content.courses.find(c => c.id === id)!
      if (!course.exams.length) return fail(422, `${course.title} has no exam to take as a pre-test`)
      if (state.progress.pretests[id]) return fail(409, 'the pre-test is taken once')
      const articles = course.modules.flatMap(m => m.lessons.flatMap(l => l.articles))
      if (articles.some(a => a.id in state.progress.completed)) return fail(409, 'the pre-test comes before the first article')
      const { skip = false, score = 0, answers = [] } = (body ?? {}) as { skip?: boolean; score?: number; answers?: TrainingAnswerIn[] }
      const now = new Date().toISOString()
      if (skip) { state.progress.pretests[id] = { at: now, skipped: true, score: null, testedOut: [], refresh: [] }; return ok(snapshot()) }
      const credits = new Map<string, number[]>()
      for (const a of answers) {
        const owner = index.get(a.key.split('#')[0])
        if (!owner || !['exercises', 'quiz', 'test', 'exam'].includes(owner.kind)) continue
        state.progress.answers[a.key] = { credit: a.credit, at: now, text: a.text }
        if (a.credit === null) continue
        for (const item of coveredBy(a.key)) credits.set(item, [...(credits.get(item) ?? []), a.credit])
      }
      const testedOut: string[] = [], refresh: string[] = []
      for (const article of articles) {
        const got = credits.get(article.id)
        if (!got?.length) continue
        if (got.every(c => c === 1)) { testedOut.push(article.id); state.progress.completed[article.id] ??= now; delete state.progress.review[article.id] }
        else if (got.some(c => c === 1)) { refresh.push(article.id); state.progress.review[article.id] = { at: now, source: course.exams[0].id, wrong: got.filter(c => c < 1).length, kind: 'refresh' } }
      }
      const out = new Set(testedOut)
      for (const m of course.modules) {
        for (const l of m.lessons) if (l.articles.length && l.articles.every(a => out.has(a.id))) state.progress.completed[l.id] ??= now
        const ids = m.lessons.flatMap(l => l.articles.map(a => a.id))
        if (ids.length && ids.every(a => out.has(a))) state.progress.completed[m.id] ??= now
      }
      state.progress.pretests[id] = { at: now, skipped: false, score, testedOut, refresh }
      return ok(snapshot())
    }
    if (what === 'exercises' && method === 'POST') {
      if (!found) return fail(404, `no exercises '${id}'`)
      if (found.kind !== 'exercises') return fail(422, `'${id}' is a ${found.kind}, not an article's exercises`)
      const { answers = [], done = false } = (body ?? {}) as { answers?: TrainingAnswerIn[]; done?: boolean }
      takeAnswers(answers, id, new Date().toISOString())
      if (done && found.parent) state.progress.completed[found.parent] ??= AT
      return ok(snapshot())
    }
    return fail(404, 'unknown training route')
  }

  return { state, route, practiceCounts }
}
