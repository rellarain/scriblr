import type { TrainingCourse, TrainingState } from '../../../../api/types'
import { OWNER_ID } from '../../../../feedback/staffStore'
import { useRoster } from '../../../../staff/rosterStore'
import type { Person } from '../../../../staff/staffTypes'
import { useQueues } from '../../../../support/supportStores'
import type { QueueRow } from '../../../../support/supportTypes'
import { whenText } from '../../learning/LearningCheck'
import { courseTimeText } from '../../learning/learningTime'
import { IDLE_DAYS, progressFigures, questionFigures } from './figures'

// AUI > Instructor > Figures (LUI L7): a course's question statistics (how often each question is answered wrong, the wrong answers given most, its
// disputes), its learners' progress (how far, tested out, time spent, where they stopped) and the helpers who completed it, with their status now
// (as the Queue console has it: active, on a break, idle, inactive). Scriblr keeps one learner's progress on this machine: the figures are theirs.

const pct = (share: number) => `${Math.round(share * 100)}%`
const disputeWords = (d: { waiting: number; approved: number; declined: number }) =>
  [d.waiting ? `${d.waiting} waiting in the Inbox` : '', d.approved ? `${d.approved} approved` : '', d.declined ? `${d.declined} declined` : ''].filter(Boolean).join(' · ') || 'none'

type Live = 'active' | 'break' | 'idle' | 'inactive'
const LIVE_WORD: Record<Live, string> = { active: 'active', break: 'on a break', idle: 'idle', inactive: 'inactive' }

// A person's status now: active on any queue, else on a break, else idle; inactive when they are on no queue (or have left).
function liveOf(p: Person, queues: QueueRow[]): Live {
  if (!p.active) return 'inactive'
  const states = queues.flatMap(q => q.staff.filter(s => s.id === p.id).map(s => s.state))
  return states.includes('active') ? 'active' : states.includes('break') ? 'break' : states.includes('idle') ? 'idle' : 'inactive'
}

// The helpers (and admins with helper hours) who completed the course: a finished course recorded on the roster (`courses`), or the owner, this
// machine's learner, once Learning has the course complete.
export function qualifiedPeople(people: Person[], training: TrainingState, courseId: string): Array<{ person: Person; at: string }> {
  return people.flatMap(p => {
    const at = p.courses?.[courseId] ?? (p.id === OWNER_ID ? training.progress.completed[courseId] : undefined)
    return at && (p.kind === 'helper' || p.allotment) ? [{ person: p, at }] : []
  })
}

export function CourseFigures({ training, course }: { training: TrainingState; course: TrainingCourse }) {
  const questions = questionFigures(training.content, training.progress, course)
  const progress = progressFigures(training.progress, course)
  const roster = useRoster()
  const { view: queues } = useQueues()
  const qualified = qualifiedPeople(roster.view?.people ?? [], training, course.id)
  return (
    <div className="instEditor instFigures" role="region" aria-label={`Figures of ${course.title}`}>
      <section className="instField" aria-label="Question statistics">
        <h3 className="instLabel">Question statistics</h3>
        <p className="instHint">Each question’s share of wrong answers (every kept sitting, and the latest answer to an exercise), the wrong answers given most, and its disputes (judged in the Office Inbox).</p>
        {questions.length === 0
          ? <p className="instHint">No questions in this course yet.</p>
          : (
            <table className="instTable">
              <thead><tr><th scope="col">Question</th><th scope="col">Covers</th><th scope="col" className="instNum">Answered</th><th scope="col" className="instNum">Wrong</th><th scope="col">Given most when wrong</th><th scope="col">Disputes</th></tr></thead>
              <tbody>
                {questions.map(q => (
                  <tr key={q.key}>
                    <td>{q.prompt}</td>
                    <td>{q.covers.join(', ') || '—'}</td>
                    <td className="instNum">{q.answered}</td>
                    <td className="instNum">{q.free ? 'free writing' : q.share === null ? '—' : pct(q.share)}</td>
                    <td>{q.wrongMost.length ? q.wrongMost.map(w => `“${w.text}” ${w.n}`).join(' · ') : '—'}</td>
                    <td>{disputeWords(q.disputes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </section>
      <section className="instField" aria-label="Course progress">
        <h3 className="instLabel">Course progress</h3>
        <dl className="instFacts">
          <dt>Enrolled</dt><dd>{progress.enrolledAt ? `Yes, since ${whenText(new Date(progress.enrolledAt))}` : 'No learner yet'}</dd>
          <dt>Complete</dt><dd>{progress.completeAt ? `Yes, ${whenText(new Date(progress.completeAt))}, with a certificate` : 'Not yet'}</dd>
          <dt>How far</dt><dd>{progress.percent}%</dd>
          <dt>Tested out</dt><dd>{progress.testedOut} {progress.testedOut === 1 ? 'article' : 'articles'}, from the pre-test</dd>
          <dt>Time spent</dt><dd>{courseTimeText({ minutes: progress.minutes, writer: progress.writer })}</dd>
          <dt>Where they stop</dt><dd>{progress.stoppedAt ? `${progress.stoppedAt}: nothing done in ${IDLE_DAYS} days` : `No learner has stopped (nothing done in ${IDLE_DAYS} days)`}</dd>
        </dl>
      </section>
      <section className="instField" aria-label="Qualified helpers, live">
        <h3 className="instLabel">Qualified helpers, live</h3>
        <p className="instHint">Helpers who completed this course, with their status now, as the Queue console shows it.</p>
        {qualified.length === 0
          ? <p className="instHint">No helper has completed this course yet.</p>
          : (
            <ul className="instPeople">
              {qualified.map(({ person, at }) => {
                const live = liveOf(person, queues?.queues ?? [])
                return (
                  <li key={person.id} className="instPerson">
                    <span className={`instLive instLive--${live}`} aria-hidden="true" />
                    <span><b>{person.name}</b> · {LIVE_WORD[live]}</span>
                    <span className="instHint">complete {whenText(new Date(at))}</span>
                  </li>
                )
              })}
            </ul>
          )}
      </section>
    </div>
  )
}
