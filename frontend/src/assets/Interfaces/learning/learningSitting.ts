import type { TrainingAnswerIn, TrainingContent, TrainingCourse, TrainingProgress } from '../../../api/types'
import { readLink } from '../../../lib/markup/inline'
import { parseCached, type QuestionBlock } from '../../../lib/markup/parse'
import { resolvePullIn } from '../../../lib/markup/pullIns'
import { questionKind, scoreQuestion, type Response } from '../../../lib/markup/score'
import type { LearningPath } from './learningPath'

// A check's questions as the learner takes them (LUI L3): a bank's questions with their own keys (`<owner id>#<question id>`, a pulled-in question
// keeping its own owner, so what it covers stays where it was written), a sitting drawn from them, what each covers, when a failed test or exam
// opens again, and what wrong answers have flagged for review. Pure: the courses and the progress are passed in.

export interface SittingQuestion {
  key: string
  // The quiz, test, exam or article's exercises the question was written in.
  ownerId: string
  q: QuestionBlock
}

// The owner of a pulled-in question, from its link path (`@training@course[@module[@lesson[@article]]]`): the course's exam, a module's test, a
// lesson's quiz or an article's exercises.
function ownerAt(content: TrainingContent, path: string[]): string | null {
  if (path[0] !== 'training') return null
  const course = content.courses.find(c => c.id === path[1])
  const mod = course?.modules.find(m => m.id === path[2])
  const lesson = mod?.lessons.find(l => l.id === path[3])
  if (path.length >= 5) return lesson?.articles.find(a => a.id === path[4])?.exercises.id ?? null
  if (path.length === 4) return lesson?.quizzes[0]?.id ?? null
  if (path.length === 3) return mod?.tests[0]?.id ?? null
  return course?.exams[0]?.id ?? null
}

// Every question a bank (or an article's exercises) holds, in order: its own (by id; one not saved yet by its line) and those it pulls in from
// Learning. A pull-in that goes nowhere, or to the Resources, is left out.
export function bankQuestions(content: TrainingContent, ownerId: string, text: string): SittingQuestion[] {
  const out: SittingQuestion[] = []
  const seen = new Set<string>()
  const add = (sq: SittingQuestion) => { if (!seen.has(sq.key)) { seen.add(sq.key); out.push(sq) } }
  for (const b of parseCached(text).blocks) {
    if (b.kind === 'question') add({ key: `${ownerId}#${b.id ?? `line${b.line}`}`, ownerId, q: b })
    else if (b.kind === 'pullin') {
      const r = resolvePullIn(b.ref, { resources: null, training: content, headings: [] })
      if (r.status !== 'ok' || !r.question.id) continue
      const owner = ownerAt(content, readLink(b.ref.trim(), 0, false).token.path)
      if (owner) add({ key: `${owner}#${r.question.id}`, ownerId: owner, q: r.question })
    }
  }
  return out
}

// A sitting: the bank shuffled, and the first `draw` of it (0, or a bank no bigger than the draw: all of it, shuffled).
export function drawSitting(questions: SittingQuestion[], draw: number, random: () => number = Math.random): SittingQuestion[] {
  const out = [...questions]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return draw > 0 ? out.slice(0, draw) : out
}

interface Place { id: string; title: string; path: LearningPath }

// Every module, lesson and article of a course with its title and where it opens.
function placesOf(course: TrainingCourse): Map<string, Place> {
  const out = new Map<string, Place>()
  for (const m of course.modules) {
    out.set(m.id, { id: m.id, title: m.title, path: { courseId: course.id, moduleId: m.id, lessonId: null, articleId: null } })
    for (const l of m.lessons) {
      out.set(l.id, { id: l.id, title: l.title, path: { courseId: course.id, moduleId: m.id, lessonId: l.id, articleId: null } })
      for (const a of l.articles) out.set(a.id, { id: a.id, title: a.title, path: { courseId: course.id, moduleId: m.id, lessonId: l.id, articleId: a.id } })
    }
  }
  return out
}

// The home of a question's owner: an exercise's article, a quiz's lesson, a test's module (an exam's own questions have none).
function homeOf(course: TrainingCourse, ownerId: string): string | null {
  for (const m of course.modules) {
    if (m.tests.some(t => t.id === ownerId)) return m.id
    for (const l of m.lessons) {
      if (l.quizzes.some(q => q.id === ownerId)) return l.id
      const article = l.articles.find(a => a.exercises.id === ownerId)
      if (article) return article.id
    }
  }
  return null
}

// What a question covers: what the instructor tagged it with, else its home. (The server flags the same when an answer is wrong.)
export function coveredIds(course: TrainingCourse, sq: SittingQuestion): string[] {
  return course.covers[sq.key] ?? [homeOf(course, sq.ownerId)].filter((x): x is string => x !== null)
}

// What a question covers, by title.
export function coversOf(course: TrainingCourse, sq: SittingQuestion): string[] {
  const places = placesOf(course)
  return coveredIds(course, sq).flatMap(id => (places.has(id) ? [places.get(id)!.title] : []))
}

// The exam's sitting, the pre-test's and the post-test's alike (LUI L4): at least one question an article (for each article, one of the questions
// that cover it, at random), and the questions that cover no article; shuffled. So no two sittings need be the same exam.
export function examSitting(course: TrainingCourse, bank: SittingQuestion[], random: () => number = Math.random): SittingQuestion[] {
  const articles = course.modules.flatMap(m => m.lessons.flatMap(l => l.articles.map(a => a.id)))
  const isArticle = new Set(articles)
  const chosen = new Set<string>()
  for (const a of articles) {
    const pool = bank.filter(sq => !chosen.has(sq.key) && coveredIds(course, sq).includes(a))
    if (pool.length > 0) chosen.add(pool[Math.floor(random() * pool.length)].key)
  }
  return drawSitting(bank.filter(sq => chosen.has(sq.key) || !coveredIds(course, sq).some(id => isArticle.has(id))), 0, random)
}

// What a learner's response says, kept with the answer: the option or options chosen, or the words typed.
export function responseText(q: QuestionBlock, r: Response): string {
  if (r.kind === 'text') return r.text.trim()
  const words = (k: number) => q.options[k]?.inline.map(p => ('text' in p ? p.text : '')).join('').trim() ?? ''
  if (r.kind === 'choice') return r.picked === null ? '' : words(r.picked)
  return r.ticked.map(words).join('; ')
}

// The answers a check sends: each question's key, its credit (null for free writing) and the response in words.
export function answersOf(questions: SittingQuestion[], responses: Record<string, Response>, empty: (q: QuestionBlock) => Response): TrainingAnswerIn[] {
  return questions.map(({ key, q }) => {
    const r = responses[key] ?? empty(q)
    return { key, credit: scoreQuestion(q, r), text: responseText(q, r) }
  })
}

// Whether a question of an article's exercises is answered: right (full credit), or, for free writing, written.
export function isAnswered(progress: TrainingProgress, sq: SittingQuestion): boolean {
  const a = progress.answers[sq.key]
  if (!a) return false
  return questionKind(sq.q) === 'free' ? a.text.trim() !== '' : a.credit === 1
}

// When a test or exam failed last time opens again: the course's wait after that attempt. Null when it is open (always, for a quiz).
export function nextTryAt(course: TrainingCourse, progress: TrainingProgress, assessmentId: string, now: Date = new Date()): Date | null {
  const isTestOrExam = course.exams.some(x => x.id === assessmentId) || course.modules.some(m => m.tests.some(t => t.id === assessmentId))
  const latest = progress.attempts[assessmentId]?.at(-1)
  if (!isTestOrExam || !latest || latest.passed || course.waitHours === 0) return null
  const opens = new Date(new Date(latest.at).getTime() + course.waitHours * 3_600_000)
  return opens.getTime() > now.getTime() ? opens : null
}

export interface ReviewItem {
  id: string
  // "Wants and needs › The need" for an article, the title for a lesson or module.
  words: string
  path: LearningPath
  // The check that flagged it, in words ("Quiz: Wants and needs", "Exercises of The need", "The pre-test"), when, and how many answers were wrong.
  from: string
  at: string
  wrong: number
  // To review (wrong answers), or to refresh (the pre-test found it partly known).
  kind: 'review' | 'refresh'
}

// What a course has to review, in reading order: the articles, lessons and modules wrong answers point to, each opening its place.
export function reviewItems(course: TrainingCourse, progress: TrainingProgress): ReviewItem[] {
  const places = placesOf(course)
  const source = (id: string): string => {
    if (course.exams.some(x => x.id === id)) return 'The post-test'
    for (const m of course.modules) {
      const test = m.tests.find(t => t.id === id)
      if (test) return `Test: ${test.title}`
      for (const l of m.lessons) {
        const quiz = l.quizzes.find(q => q.id === id)
        if (quiz) return `Quiz: ${quiz.title}`
        const article = l.articles.find(a => a.exercises.id === id)
        if (article) return `Exercises of ${article.title}`
      }
    }
    return 'A check'
  }
  const out: ReviewItem[] = []
  for (const [id, place] of places) {
    const r = progress.review[id]
    if (!r) continue
    const lesson = place.path.articleId ? places.get(place.path.lessonId!) : undefined
    const kind = r.kind ?? 'review'
    out.push({ id, words: lesson ? `${lesson.title} › ${place.title}` : place.title, path: place.path, from: kind === 'refresh' ? 'The pre-test' : source(r.source), at: r.at, wrong: r.wrong, kind })
  }
  return out
}
