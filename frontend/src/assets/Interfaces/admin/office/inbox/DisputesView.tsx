import { useEffect, useState } from 'react'
import type { TrainingContent, TrainingDispute } from '../../../../../api/types'
import { renderInline } from '../../../../../components/markup/renderInline'
import { useStaff } from '../../../../../feedback/staffStore'
import { loadRoster, useRoster } from '../../../../../staff/rosterStore'
import { CheckIcon } from '../../../../icons'
import { whenText } from '../../../learning/LearningCheck'
import { bankQuestions } from '../../../learning/learningSitting'
import { decideDispute, loadLearning, useLearning } from '../../../learning/learningStore'

// The Inbox's Disputes (LUI L7): a learner's dispute of an answer marked wrong arrives here as feedback for the instructors: where the question
// is, the question, the answer and what it earned, and why the learner thinks it should count. An instructor (the Office roster) approves it,
// for a share of credit with an optional rationale (the answer becomes an accepted answer of the question, and the kept attempts that gave it
// are scored again), or declines it with why (written under the question, shown to anyone who gives that answer). The learner is told in
// Notifications. Decided disputes are listed after the waiting ones.

const CREDITS: Array<{ value: number; label: string }> = [
  { value: 1, label: 'Full credit' }, { value: 0.75, label: '75%' }, { value: 0.5, label: 'Half credit' }, { value: 0.25, label: '25%' },
]

// The thing holding a question's markup (a quiz, test, exam or an article's exercises): its text, and where it is in words.
function holderOf(content: TrainingContent, ownerId: string): { text: string; where: string } | null {
  for (const course of content.courses) {
    for (const x of course.exams) if (x.id === ownerId) return { text: x.text, where: `${course.title} › Exam: ${x.title}` }
    for (const m of course.modules) {
      for (const t of m.tests) if (t.id === ownerId) return { text: t.text, where: `${course.title} › ${m.title} › Test: ${t.title}` }
      for (const l of m.lessons) {
        for (const q of l.quizzes) if (q.id === ownerId) return { text: q.text, where: `${course.title} › ${l.title} › Quiz: ${q.title}` }
        for (const a of l.articles) if (a.exercises.id === ownerId) return { text: a.exercises.text, where: `${course.title} › ${l.title} › ${a.title} · Exercises` }
      }
    }
  }
  return null
}

const pct = (credit: number) => `${Math.round(credit * 100)}%`
const shareWords = (credit: number) => CREDITS.find(c => c.value === credit)?.label.toLowerCase() ?? pct(credit)

function DisputeCard({ d, content, canJudge, adminId }: { d: TrainingDispute; content: TrainingContent; canJudge: boolean; adminId: string }) {
  const [approve, setApprove] = useState(true)
  const [credit, setCredit] = useState(1)
  const [why, setWhy] = useState('')
  const [owner] = d.key.split('#')
  const holder = holderOf(content, owner)
  const question = holder ? bankQuestions(content, owner, holder.text).find(q => q.key === d.key) : undefined
  const decide = () => { void decideDispute(adminId, d.id, { approve, credit, explanation: why.trim() }) }
  return (
    <article className="fbMessage" aria-label={`Dispute of “${d.answer}”`}>
      <p className="fbMeta"><b>{holder?.where ?? owner}</b> · sent {whenText(new Date(d.at))}</p>
      {question && <p className="fbText">{renderInline(question.q.prompt)}</p>}
      <p className="fbText">Answer: <b>“{d.answer}”</b> · it earned {pct(d.credit)}</p>
      <p className="fbText">Why it should count: {d.rationale}</p>
      <div className="fbControls">
        <span className="fbLabel">Decision</span>
        <div className="fbRow" role="radiogroup" aria-label={`Decision on “${d.answer}”`}>
          <label className="fbRadio"><input type="radio" checked={approve} disabled={!canJudge} onChange={() => setApprove(true)} /> Approve</label>
          <label className="fbRadio"><input type="radio" checked={!approve} disabled={!canJudge} onChange={() => setApprove(false)} /> Decline</label>
        </div>
        {approve && (
          <>
            <span className="fbLabel">Credit</span>
            <select className="fbSelect" aria-label="Credit it earns" value={credit} disabled={!canJudge} onChange={e => setCredit(Number(e.target.value))}>
              {CREDITS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </>
        )}
        <span className="fbLabel">{approve ? 'Rationale (optional)' : 'Why it is declined'}</span>
        <textarea className="fbField" aria-label={approve ? 'Rationale (optional)' : 'Why it is declined'} maxLength={1000} value={why} disabled={!canJudge} onChange={e => setWhy(e.target.value)} />
        <p className="fbMuted">{approve ? `“${d.answer}” becomes an accepted answer of the question; the kept attempts that gave it are scored again.` : 'Written under the question: shown to anyone who gives that answer.'}</p>
        <div className="fbRow">
          <button
            type="button" className="fbIconBtn fbIconBtn--primary" disabled={!canJudge || (!approve && why.trim() === '')}
            aria-label={`Decide the dispute of “${d.answer}”`} title={approve ? `Approve for ${shareWords(credit)}` : 'Decline'} onClick={decide}
          >
            <CheckIcon size={14} /> Decide
          </button>
        </div>
      </div>
    </article>
  )
}

const decidedWords = (d: TrainingDispute) => d.status === 'approved'
  ? `Approved for ${shareWords(d.awarded ?? 1)} by ${d.decidedByName || 'an instructor'}${d.decidedAt ? `, ${whenText(new Date(d.decidedAt))}` : ''}${d.rescored ? ` · ${d.rescored} ${d.rescored === 1 ? 'attempt' : 'attempts'} scored again` : ''}`
  : `Declined by ${d.decidedByName || 'an instructor'}${d.decidedAt ? `, ${whenText(new Date(d.decidedAt))}` : ''}: ${d.explanation}`

export const waitingDisputes = (disputes: TrainingDispute[] | undefined): TrainingDispute[] => (disputes ?? []).filter(d => d.status === 'waiting')

export default function DisputesView() {
  const { training, status, actionError } = useLearning()
  const { adminId } = useStaff()
  const roster = useRoster()
  useEffect(() => { void loadLearning() }, [])
  useEffect(() => { if (roster.status === 'idle') void loadRoster() }, [roster.status])
  if (!training) return <p className="feedbackCardMeta">{status === 'error' ? 'Learning could not be read.' : 'Loading…'}</p>
  const me = roster.view?.people.find(p => p.id === adminId)
  const canJudge = !!me && me.active && !!me.instructor
  const waiting = waitingDisputes(training.progress.disputes)
  const decided = training.progress.disputes.filter(d => d.status !== 'waiting').slice().reverse()
  return (
    <div className="fbList">
      {!canJudge && <p className="fbMuted">Only an instructor judges disputes: act as one (the Acting as chip), or make someone an instructor on the roster (Office › Admin/Helper › Promote).</p>}
      {actionError && <p className="inboxError" role="alert">{actionError}</p>}
      {waiting.length === 0 && <p className="fbMuted">No dispute is waiting.</p>}
      {waiting.map(d => <DisputeCard key={d.id} d={d} content={training.content} canJudge={canJudge} adminId={adminId} />)}
      {decided.length > 0 && (
        <section aria-label="Decided disputes" className="fbList">
          <h3 className="fbLabel">Decided</h3>
          <ul className="fbList">
            {decided.map(d => <li key={d.id} className="fbMuted"><b>“{d.answer}”</b> · {holderOf(training.content, d.key.split('#')[0])?.where ?? d.checkId} · {decidedWords(d)}</li>)}
          </ul>
        </section>
      )}
    </div>
  )
}
