import { useState } from 'react'
import type { TrainingDispute } from '../../../api/types'
import { matchesTextAnswer } from '../../../lib/markup/answers'
import { questionKind, scoreQuestion, type Response } from '../../../lib/markup/score'
import { CloseIcon, FlagIcon, OutboxIcon } from '../../icons'
import { sendDispute, useLearning } from './learningStore'
import type { SittingQuestion } from './learningSitting'

// A dispute (LUI L7): under a checked question whose answer was marked wrong (or earned only part), the learner can ask the instructors to count
// it, saying why. Only a typed answer checked against accepted answers can be disputed (a choice, check boxes, a keyword check and free writing
// cannot). Once sent it waits for an instructor (the Office Inbox's Disputes), and then says what was decided; the learner is told in
// Notifications too.

const share = (credit: number) => (credit >= 1 ? 'full credit' : credit === 0.5 ? 'half credit' : `${Math.round(credit * 100)}% credit`)

export function disputeWords(d: TrainingDispute): string {
  if (d.status === 'waiting') return 'Disputed: waiting for an instructor.'
  if (d.status === 'approved') return `Your dispute was accepted: “${d.answer}” now earns ${share(d.awarded ?? 1)}.${d.explanation ? ` ${d.explanation}` : ''}`
  return `Your dispute was declined: ${d.explanation}`
}

export function DisputeBox({ n, sq, response, checkId }: { n: number; sq: SittingQuestion; response: Response; checkId: string }) {
  const { training } = useLearning()
  const [open, setOpen] = useState(false)
  const [why, setWhy] = useState('')
  const kind = questionKind(sq.q)
  const credit = scoreQuestion(sq.q, response)
  const text = response.kind === 'text' ? response.text.trim() : ''
  if ((kind !== 'fill' && kind !== 'short') || credit === null || credit >= 1 || text === '' || text.startsWith('+')) return null
  const mine = training?.progress.disputes.filter(d => d.key === sq.key && matchesTextAnswer(text, [d.answer])).at(-1)
  if (mine) return <p className={`lrDisputeState lrDisputeState--${mine.status}`} role="status">{disputeWords(mine)}</p>
  if (!open) {
    return (
      <div className="mkQuestionBar">
        <button type="button" className="mkIconBtn" aria-label={`Dispute question ${n}`} title="Dispute this answer: ask the instructors to count it" onClick={() => setOpen(true)}><FlagIcon size={16} /></button>
      </div>
    )
  }
  const send = async () => {
    await sendDispute({ key: sq.key, checkId, answer: text, credit, rationale: why.trim() })
  }
  return (
    <div className="lrDispute">
      <label className="lrDisputeLabel">
        Why “{text}” should count
        <textarea className="mkAnswerField mkAnswerField--long" rows={3} maxLength={1000} value={why} onChange={e => setWhy(e.target.value)} />
      </label>
      <div className="mkQuestionBar">
        <button type="button" className="mkIconBtn mkIconBtn--wide" aria-label="Send to the instructors" title="Send to the instructors" disabled={why.trim() === ''} onClick={() => { void send() }}><OutboxIcon size={16} /></button>
        <button type="button" className="mkIconBtn" aria-label="Cancel the dispute" title="Cancel" onClick={() => { setOpen(false); setWhy('') }}><CloseIcon size={16} /></button>
      </div>
      <p className="lrCheckAbout">An instructor decides it: approved, your answer counts (and the attempts that gave it are scored again); declined, you are told why. You hear back in Notifications.</p>
    </div>
  )
}
