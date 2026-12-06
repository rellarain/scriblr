import type { TrainingContent, TrainingCourse, TrainingProgress } from '../../../../api/types'
import { normalizeAnswer } from '../../../../lib/markup/answers'
import { inlineText } from '../../../../lib/markup/inline'
import { questionKind } from '../../../../lib/markup/score'
import { courseMinutes } from '../../learning/learningTime'
import { coursePercent, lastWorked, nextStep } from '../../learning/learningPlan'
import { bankQuestions, coversOf } from '../../learning/learningSitting'

// A course's figures for its instructors (AUI > Instructor > Figures, LUI L7): each question's share of wrong answers, the wrong answers given most
// and its disputes; how far the learners are; and the helpers who completed the course. Scriblr keeps one learner's progress on this machine, so the
// figures are that learner's: every kept sitting's answers (a quiz's, test's or exam's), and the latest answer to each exercise.

export interface WrongAnswer { text: string; n: number; credit: number | null }
export interface QuestionFigure {
  key: string
  prompt: string
  covers: string[]
  free: boolean
  answered: number
  wrong: number
  // wrong / scored answers; null when it has none (or is free writing)
  share: number | null
  wrongMost: WrongAnswer[]
  disputes: { waiting: number; approved: number; declined: number }
}

// Every question the course itself holds (its articles' exercises, its quizzes, tests and exam), each once: a pulled-in question is its owner's.
function courseQuestions(content: TrainingContent, course: TrainingCourse) {
  const owners: Array<{ id: string; text: string }> = [
    ...course.modules.flatMap(m => [
      ...m.lessons.flatMap(l => [...l.articles.map(a => ({ id: a.exercises.id, text: a.exercises.text })), ...l.quizzes.map(q => ({ id: q.id, text: q.text }))]),
      ...m.tests.map(t => ({ id: t.id, text: t.text })),
    ]),
    ...course.exams.map(x => ({ id: x.id, text: x.text })),
  ]
  return owners.flatMap(o => bankQuestions(content, o.id, o.text).filter(sq => sq.ownerId === o.id))
}

export function questionFigures(content: TrainingContent, progress: TrainingProgress, course: TrainingCourse): QuestionFigure[] {
  // every answer kept: each sitting's (attempts keep their answers since L7) and, for an exercise, the latest
  const given = new Map<string, Array<{ text: string; credit: number | null }>>()
  const add = (key: string, a: { text: string; credit: number | null }) => given.set(key, [...(given.get(key) ?? []), a])
  for (const attempts of Object.values(progress.attempts)) for (const att of attempts) for (const a of att.answers ?? []) add(a.key, a)
  const questions = courseQuestions(content, course)
  const sitting = new Set<string>()
  for (const attempts of Object.values(progress.attempts)) for (const att of attempts) for (const a of att.answers ?? []) sitting.add(a.key)
  for (const sq of questions) {
    const latest = progress.answers[sq.key]
    if (latest && !sitting.has(sq.key)) add(sq.key, latest)
  }
  const out = questions.map(sq => {
    const answers = given.get(sq.key) ?? []
    const scored = answers.filter(a => a.credit !== null)
    const wrongAnswers = scored.filter(a => (a.credit ?? 0) < 1)
    const tally = new Map<string, WrongAnswer>()
    for (const a of wrongAnswers) {
      const norm = normalizeAnswer(a.text)
      if (!norm) continue
      const was = tally.get(norm)
      tally.set(norm, was ? { ...was, n: was.n + 1 } : { text: a.text.trim(), n: 1, credit: a.credit })
    }
    const disputes = progress.disputes.filter(d => d.key === sq.key)
    const free = questionKind(sq.q) === 'free'
    return {
      key: sq.key, prompt: inlineText(sq.q.prompt), covers: coversOf(course, sq), free,
      answered: answers.length, wrong: wrongAnswers.length, share: free || scored.length === 0 ? null : wrongAnswers.length / scored.length,
      wrongMost: [...tally.values()].sort((a, b) => b.n - a.n).slice(0, 2),
      disputes: { waiting: disputes.filter(d => d.status === 'waiting').length, approved: disputes.filter(d => d.status === 'approved').length, declined: disputes.filter(d => d.status === 'declined').length },
    }
  })
  // the most often wrong first; questions with no answers yet last
  return out.sort((a, b) => (b.share ?? -1) - (a.share ?? -1) || b.answered - a.answered)
}

export interface ProgressFigures {
  enrolledAt: string | null
  completeAt: string | null
  percent: number
  testedOut: number
  minutes: number
  writer: number
  // Where the learner stopped: their next step, once nothing has been done in the course for 30 days; null when they have not stopped.
  stoppedAt: string | null
}

export const IDLE_DAYS = 30

export function progressFigures(progress: TrainingProgress, course: TrainingCourse, now: Date = new Date()): ProgressFigures {
  const enrolledAt = progress.enrolled[course.id] ?? null
  const completeAt = progress.completed[course.id] ?? null
  const time = courseMinutes(progress, course.id)
  const last = enrolledAt ? lastWorked(course, progress) : ''
  const idle = last !== '' && now.getTime() - new Date(last).getTime() >= IDLE_DAYS * 86_400_000
  const step = enrolledAt && !completeAt && idle ? nextStep(course, progress) : null
  return {
    enrolledAt, completeAt, percent: enrolledAt ? coursePercent(course, progress) : 0,
    testedOut: progress.pretests[course.id]?.testedOut.length ?? 0,
    minutes: time.minutes, writer: time.writer, stoppedAt: step?.words ?? null,
  }
}
