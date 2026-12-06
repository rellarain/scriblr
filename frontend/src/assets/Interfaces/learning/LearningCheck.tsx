import { useState, type ReactNode } from 'react'
import type { TrainingAssessment, TrainingContent, TrainingCourse, TrainingProgress } from '../../../api/types'
import { QuestionView } from '../../../components/markup/QuestionView'
import type { QuestionBlock } from '../../../lib/markup/parse'
import { KIND_LABEL, answered, emptyResponse, questionKind, scoreQuestion, scoreQuiz, type Response } from '../../../lib/markup/score'
import { CheckIcon, PencilIcon, RestoreIcon, SparkleIcon } from '../../icons'
import { recordAttempt, recordExercises, recordPretest } from './learningStore'
import { answersOf, bankQuestions, coversOf, drawSitting, examSitting, isAnswered, nextTryAt, type SittingQuestion } from './learningSitting'
import { useCheckTime } from './useActivityTime'
import { DisputeBox } from './DisputeBox'

// Taking a check in Learning (LUI L3). A quiz, test or exam is a sitting drawn from its bank (a new draw each time), every question on one page:
// Submit scores it (choice, check boxes, accepted answers with their credit, keyword checks; free writing is kept, unscored) and keeps the
// result and the answers; then each question says how it did, why (the explanations, the accepted answers and why they count, the terms used)
// and what it covers, and the score says what to review. An article's exercises are all its questions: Check my answers keeps the ones
// answered, and the article is done once every one is answered right (free writing: once written).

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const two = (n: number) => String(n).padStart(2, '0')
// "Dec 6, 09:00", in local time.
export const whenText = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getDate()}, ${two(d.getHours())}:${two(d.getMinutes())}`

// What a question earned, in a word.
export function verdictOf(credit: number | null): string {
  if (credit === null) return 'Kept'
  if (credit === 1) return 'Right'
  if (credit === 0) return 'Wrong'
  if (credit === 0.5) return 'Half'
  return `${Math.round(credit * 100)}%`
}

// One question: its number and kind, once checked how it did, and what it covers; the question and its controls (the review once checked),
// and Hint while it is open. `disputeIn`: the check it was answered in, where an answer marked wrong can be disputed once checked (L7).
function CheckQuestion({ n, sq, covers, response, onChange, revealed, extra, disputeIn }: {
  n: number
  sq: SittingQuestion
  covers: string[]
  response: Response
  onChange: (r: Response) => void
  revealed: boolean
  extra?: ReactNode
  disputeIn?: string
}) {
  const [hints, setHints] = useState(0)
  const kind = questionKind(sq.q)
  const credit = scoreQuestion(sq.q, response)
  return (
    <div className={`lrCheckQ mkQuestion${revealed ? ' mkQuestion--revealed' : ''}`} role="group" aria-label={`Question ${n}`}>
      <div className="lrCheckHead">
        <span className="lrCheckKind">{n} · {kind ? KIND_LABEL[kind] : 'Question'}</span>
        {revealed && <span className="lrBadge">{verdictOf(credit)}</span>}
        {covers.length > 0 && <span className="lrCheckCovers">covers: {covers.join(', ')}</span>}
        {extra}
      </div>
      <QuestionView q={sq.q} response={response} onChange={onChange} revealed={revealed} hints={hints} />
      {revealed && disputeIn && <DisputeBox n={n} sq={sq} response={response} checkId={disputeIn} />}
      {!revealed && sq.q.hints.length > 0 && (
        <div className="mkQuestionBar">
          <button type="button" className="mkIconBtn" aria-label="Hint" title={`Hint (${hints} of ${sq.q.hints.length})`} disabled={hints >= sq.q.hints.length} onClick={() => setHints(h => h + 1)}><SparkleIcon size={16} /></button>
        </div>
      )}
    </div>
  )
}

// What wrong answers in a sitting point to, by title, with how many answers each: "The need (2 wrong)".
function reviewWords(course: TrainingCourse, questions: SittingQuestion[], responses: Record<string, Response>): string {
  const tally = new Map<string, number>()
  for (const sq of questions) {
    const credit = scoreQuestion(sq.q, responses[sq.key] ?? emptyResponse(sq.q))
    if (credit === null || credit === 1) continue
    for (const title of coversOf(course, sq)) tally.set(title, (tally.get(title) ?? 0) + 1)
  }
  return [...tally].map(([title, n]) => `${title} (${n} wrong)`).join(', ')
}

// Taking a quiz, test or exam: a sitting drawn from its bank, Submit, the review and the score, and Take it again (a new draw; a test or exam
// failed is held for its course's wait). The exam is taken as the pre-test (once: what it answers right is tested out of) or the post-test, each
// sitting at least one question an article.
export function LearningCheck({ content, course, progress, assessment, kind, mode }: {
  content: TrainingContent
  course: TrainingCourse
  progress: TrainingProgress
  assessment: TrainingAssessment
  kind: 'quiz' | 'test' | 'exam'
  mode?: 'pretest' | 'posttest'
}) {
  const bank = bankQuestions(content, assessment.id, assessment.text)
  const draw = () => (mode ? examSitting(course, bank) : drawSitting(bank, assessment.draw))
  const [sitting, setSitting] = useState(draw)
  const [responses, setResponses] = useState<Record<string, Response>>({})
  const [score, setScore] = useState<number | null>(null)
  const revealed = score !== null
  const nextTry = nextTryAt(course, progress, assessment.id)
  // A sitting being taken counts its minutes as the course's learning time (LUI L6).
  useCheckTime(course.id in progress.enrolled ? course.id : null, !revealed)

  const submit = async () => {
    const answers = answersOf(sitting, responses, emptyResponse)
    const next = Math.round(scoreQuiz(answers.map(a => a.credit)) * 10) / 10
    setScore(next)
    if (mode === 'pretest') await recordPretest(course.id, { skip: false, score: next, answers })
    else await recordAttempt(assessment.id, next, answers)
  }
  const again = () => { setSitting(draw()); setResponses({}); setScore(null) }
  const pre = progress.pretests[course.id]
  const toReview = revealed ? reviewWords(course, sitting, responses) : ''

  return (
    <div className="lrCheck">
      <p className="lrCheckAbout">
        {mode
          ? `${sitting.length} ${sitting.length === 1 ? 'question' : 'questions'} drawn from the test bank, at least one an article${mode === 'posttest' ? ` · pass mark ${assessment.passMark}%` : ': what you answer right you test out of'}`
          : `${assessment.draw > 0 && assessment.draw < bank.length ? `${sitting.length} questions drawn from a bank of ${bank.length}` : `${sitting.length} ${sitting.length === 1 ? 'question' : 'questions'}`} · pass mark ${assessment.passMark}%`}
      </p>
      {sitting.length === 0 && <p className="mkEmpty">No questions yet.</p>}
      {sitting.map((sq, k) => (
        <CheckQuestion
          key={sq.key} n={k + 1} sq={sq} covers={coversOf(course, sq)} revealed={revealed}
          response={responses[sq.key] ?? emptyResponse(sq.q)} onChange={r => setResponses(s => ({ ...s, [sq.key]: r }))}
          disputeIn={mode !== 'pretest' && course.id in progress.enrolled ? assessment.id : undefined}
        />
      ))}
      <div className="lrCheckBar">
        {!revealed && (
          <button type="button" className="mkIconBtn mkIconBtn--wide" aria-label="Submit" title="Submit" disabled={sitting.length === 0} onClick={() => { void submit() }}><CheckIcon size={16} /></button>
        )}
        <span className="mkResult" role="status">{!revealed ? '' : mode === 'pretest' ? `Score ${score}%` : `Score ${score}% · ${score! >= assessment.passMark ? 'passed' : 'not passed'} (pass mark ${assessment.passMark}%)`}</span>
        {revealed && mode !== 'pretest' && (
          <button
            type="button" className="mkIconBtn" aria-label="Take it again" title={nextTry ? `The next try opens ${whenText(nextTry)}` : 'Take it again: a new draw from the bank'}
            disabled={!!nextTry} onClick={again}
          ><RestoreIcon size={16} /></button>
        )}
      </div>
      {revealed && mode === 'pretest' && (
        <div className="lrCheckAfter">
          <p>{pre && !pre.skipped ? `You tested out of ${pre.testedOut.length} ${pre.testedOut.length === 1 ? 'article' : 'articles'}${pre.refresh.length ? `; ${pre.refresh.length} to refresh (on the course’s Home and the Desk)` : ''}.` : 'Keeping your answers…'}</p>
          <p>The rest you learn as usual; the post-test comes once the rest of the course is complete.</p>
        </div>
      )}
      {revealed && mode !== 'pretest' && (
        <div className="lrCheckAfter">
          {toReview && <p>To review: {toReview}. It is flagged on the course’s Home and on the Desk.</p>}
          <p>{kind === 'quiz' ? 'Take it again for a new draw from the bank: quizzes open again at once.' : nextTry ? `The next try opens ${whenText(nextTry)}, a new draw from the bank.` : 'Take it again for a new draw from the bank.'}</p>
        </div>
      )}
    </div>
  )
}

// A response put back from the answer kept: the option or options with those words, or the words typed.
function responseFrom(q: QuestionBlock, text: string): Response {
  const words = (k: number) => q.options[k]?.inline.map(p => ('text' in p ? p.text : '')).join('').trim() ?? ''
  if (q.type === 'choice') { const k = q.options.findIndex((_, i) => words(i) === text); return { kind: 'choice', picked: k < 0 ? null : k } }
  if (q.type === 'checkbox') { const said = text.split('; '); return { kind: 'checkbox', ticked: q.options.map((_, i) => i).filter(i => said.includes(words(i))) } }
  return { kind: 'text', text }
}

// An article's exercises: every question; those answered (right, or written) show as answered; Check my answers keeps the rest that have an
// answer, and the ones not right open again with Try again. Free writing can be revised. The article is done once every one is answered.
export function LearningExercises({ content, course, progress, exercisesId, text, title }: {
  content: TrainingContent
  course: TrainingCourse
  progress: TrainingProgress
  exercisesId: string
  text: string
  title: string
}) {
  const questions = bankQuestions(content, exercisesId, text)
  const [responses, setResponses] = useState<Record<string, Response>>({})
  // The questions checked since the last Try again (shown with how they did), and free writing opened again to revise.
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [revising, setRevising] = useState<Set<string>>(new Set())
  const done = (sq: SittingQuestion) => isAnswered(progress, sq) && !revising.has(sq.key)
  const count = questions.filter(done).length
  const open = questions.filter(sq => !done(sq))
  const ready = open.filter(sq => !checked.has(sq.key) && answered(responses[sq.key] ?? emptyResponse(sq.q)))

  const check = async () => {
    const answers = answersOf(ready, responses, emptyResponse)
    const nowDone = new Set([...questions.filter(done).map(q => q.key), ...answers.filter((a, k) => a.credit === 1 || (a.credit === null && questionKind(ready[k].q) === 'free' && a.text !== '')).map(a => a.key)])
    setChecked(new Set([...checked, ...ready.map(q => q.key)]))
    setRevising(new Set())
    await recordExercises(exercisesId, answers, questions.every(q => nowDone.has(q.key)))
  }
  const tryAgain = () => {
    const wrong = [...checked].filter(k => !questions.some(q => q.key === k && isAnswered(progress, q)))
    setResponses(s => Object.fromEntries(Object.entries(s).filter(([k]) => !wrong.includes(k))))
    setChecked(new Set())
  }
  if (questions.length === 0) return <p className="wrMuted lrEmpty">No exercises yet.</p>

  return (
    <div className="lrCheck" aria-label={title} role="region">
      <p className="lrCheckAbout">{count} of {questions.length} answered</p>
      {questions.map((sq, k) => {
        const kept = progress.answers[sq.key]
        const isDone = done(sq)
        const response = isDone && kept ? responseFrom(sq.q, kept.text) : (responses[sq.key] ?? (revising.has(sq.key) && kept ? responseFrom(sq.q, kept.text) : emptyResponse(sq.q)))
        return (
          <CheckQuestion
            key={sq.key} n={k + 1} sq={sq} covers={[]} revealed={isDone || checked.has(sq.key)} response={response}
            onChange={r => setResponses(s => ({ ...s, [sq.key]: r }))}
            disputeIn={course.id in progress.enrolled ? exercisesId : undefined}
            extra={isDone && questionKind(sq.q) === 'free'
              ? <button type="button" className="mkIconBtn" aria-label={`Revise question ${k + 1}`} title="Revise your writing" onClick={() => { setRevising(s => new Set([...s, sq.key])); setChecked(s => new Set([...s].filter(x => x !== sq.key))); setResponses(s => ({ ...s, [sq.key]: { kind: 'text', text: kept?.text ?? '' } })) }}><PencilIcon size={14} /></button>
              : undefined}
          />
        )
      })}
      <div className="lrCheckBar">
        <button type="button" className="mkIconBtn mkIconBtn--wide" aria-label="Check my answers" title="Check my answers" disabled={ready.length === 0} onClick={() => { void check() }}><CheckIcon size={16} /></button>
        {checked.size > 0 && open.some(sq => checked.has(sq.key)) && (
          <button type="button" className="mkIconBtn" aria-label="Try again" title="Try the ones not right again" onClick={tryAgain}><RestoreIcon size={16} /></button>
        )}
        <span className="mkResult" role="status">{count === questions.length ? 'Every question is answered: the article is done.' : ''}</span>
      </div>
      <p className="lrCheckAbout">Free writing counts as done once submitted; it is kept, and you can revise it.</p>
    </div>
  )
}
