import { useId, useState } from 'react'
import { CheckIcon, CloseIcon, EyeIcon, SparkleIcon } from '../../assets/icons'
import type { QuestionBlock } from '../../lib/markup/parse'
import { keywordsUsed, noCreditMatch } from '../../lib/markup/answers'
import { answered, emptyResponse, questionKind, scoreQuestion, type Response } from '../../lib/markup/score'
import { renderInline } from './renderInline'

// A knowledge check. `QuestionView` is the question and its controls (radio buttons for multiple choice, check boxes, a text field, or a box
// for a longer answer or free writing) with the hints shown so far; once revealed, the right options are highlighted, the others dimmed,
// every explanation shown and, for a text field, the accepted answers (with the share each earns and why it counts) or the keyword check's
// terms, those used marked. `PracticeQuestion` is a practice question in an article or a lesson: Hint (one hint a press), Check, and Show the
// answer at any time; either of the last two reveals it, and it stays answered. Nothing is saved.

export function QuestionView({ q, response, onChange, revealed, hints }: {
  q: QuestionBlock
  response: Response
  onChange: (r: Response) => void
  revealed: boolean
  hints: number
}) {
  const id = useId()
  const promptId = `${id}-prompt`
  const state = (correct: boolean, chosen: boolean) => (!revealed ? '' : correct ? ' mkOption--right' : chosen ? ' mkOption--wrong' : ' mkOption--dim')
  return (
    <>
      <p id={promptId} className="mkPrompt">{renderInline(q.prompt)}</p>
      {q.type === 'text' && response.kind === 'text' && (
        <>
          {questionKind(q) === 'keywords' || questionKind(q) === 'free'
            ? (
              <textarea
                className="mkAnswerField mkAnswerField--long" rows={4} placeholder={q.placeholder} aria-label="Your answer" aria-describedby={promptId} value={response.text}
                disabled={revealed} onChange={e => onChange({ kind: 'text', text: e.target.value })}
              />
            )
            : (
              <input
                className="mkAnswerField" type="text" placeholder={q.placeholder} aria-label="Your answer" aria-describedby={promptId} value={response.text}
                disabled={revealed} onChange={e => onChange({ kind: 'text', text: e.target.value })}
              />
            )}
          {revealed && q.accepted.some(a => a.credit > 0) && (
            <div className="mkAccepted">
              <p className="mkAcceptedList">
                <span className="mkAcceptedLabel">Accepted:</span>{' '}
                {q.accepted.filter(a => a.credit > 0).map((a, k) => <span key={k} className="mkAcceptedAnswer">{a.text}{a.credit < 1 ? ` (${Math.round(a.credit * 100)}%)` : ''}</span>)}
              </p>
              {q.accepted.filter(a => a.credit > 0 && a.why.length > 0).map((a, k, shown) => (
                <p key={k} className="mkExplanation">{shown.length > 1 && <b>{a.text}: </b>}{a.why.map((w, j) => <span key={j}>{j > 0 && <br />}{renderInline(w)}</span>)}</p>
              ))}
            </div>
          )}
          {revealed && (() => {
            // an answer that earns nothing ({0%}, a declined dispute), with why, to whoever gives it
            const k = noCreditMatch(response.text, q.accepted)
            if (k < 0) return null
            const a = q.accepted[k]
            return (
              <div className="mkAccepted">
                <p className="mkAcceptedList"><span className="mkAcceptedLabel">Not accepted:</span> <span className="mkAcceptedAnswer mkAcceptedAnswer--missing">{a.text}</span></p>
                {a.why.length > 0 && <p className="mkExplanation">{a.why.map((w, j) => <span key={j}>{j > 0 && <br />}{renderInline(w)}</span>)}</p>}
              </div>
            )
          })()}
          {revealed && q.keywords.length > 0 && (
            <div className="mkAccepted">
              <p className="mkAcceptedList">
                <span className="mkAcceptedLabel">Keyword check:</span>{' '}
                {q.keywords.map((k, j) => {
                  const used = keywordsUsed(response.text, q.keywords).found.includes(k)
                  return <span key={j} className={`mkAcceptedAnswer${used ? '' : ' mkAcceptedAnswer--missing'}`}>{k}{used ? ' (used)' : ' (not used)'}</span>
                })}
              </p>
              {q.keywordsWhy.length > 0 && <p className="mkExplanation">{q.keywordsWhy.map((w, j) => <span key={j}>{j > 0 && <br />}{renderInline(w)}</span>)}</p>}
            </div>
          )}
        </>
      )}
      {(q.type === 'choice' || q.type === 'checkbox') && (
        <div className="mkOptions" role={q.type === 'choice' ? 'radiogroup' : 'group'} aria-labelledby={promptId}>
          {q.options.map((o, k) => {
            const chosen = response.kind === 'choice' ? response.picked === k : response.kind === 'checkbox' && response.ticked.includes(k)
            return (
              <div key={o.line} className={`mkOption${state(o.correct, chosen)}`}>
                <label className="mkOptionLabel">
                  <input
                    type={q.type === 'choice' ? 'radio' : 'checkbox'} name={`${id}-options`} checked={chosen} disabled={revealed}
                    onChange={() => onChange(response.kind === 'checkbox'
                      ? { kind: 'checkbox', ticked: chosen ? response.ticked.filter(x => x !== k) : [...response.ticked, k].sort((a, b) => a - b) }
                      : { kind: 'choice', picked: k })}
                  />
                  <span className="mkOptionText">{renderInline(o.inline)}</span>
                  {revealed && o.correct && <span className="mkOptionMark" aria-label="right" role="img"><CheckIcon size={14} /></span>}
                  {revealed && !o.correct && chosen && <span className="mkOptionMark" aria-label="wrong" role="img"><CloseIcon size={14} /></span>}
                </label>
                {revealed && o.explanation.length > 0 && <p className="mkExplanation">{o.explanation.map((e, j) => <span key={j}>{j > 0 && <br />}{renderInline(e)}</span>)}</p>}
              </div>
            )
          })}
        </div>
      )}
      {hints > 0 && (
        <ul className="mkHints" role="list" aria-label="Hints">
          {q.hints.slice(0, hints).map((h, k) => <li key={k} className="mkHint">{renderInline(h)}</li>)}
        </ul>
      )}
    </>
  )
}

export function PracticeQuestion({ q }: { q: QuestionBlock }) {
  const [response, setResponse] = useState<Response>(() => emptyResponse(q))
  const [hints, setHints] = useState(0)
  const [state, setState] = useState<'asking' | 'checked' | 'shown'>('asking')
  const revealed = state !== 'asking'
  const share = scoreQuestion(q, response)
  const right = q.options.filter(o => o.correct).length
  const result = state !== 'checked' ? '' : resultWords(q, share, right, 'Not quite.')
  return (
    <div className={`mkQuestion${revealed ? ' mkQuestion--revealed' : ''}`} role="group" aria-label="Practice question">
      <QuestionView q={q} response={response} onChange={setResponse} revealed={revealed} hints={hints} />
      {q.type !== null && (
        <div className="mkQuestionBar">
          {q.hints.length > 0 && (
            <button type="button" className="mkIconBtn" aria-label="Hint" title={`Hint (${Math.min(hints, q.hints.length)} of ${q.hints.length})`} disabled={revealed || hints >= q.hints.length} onClick={() => setHints(h => h + 1)}><SparkleIcon size={16} /></button>
          )}
          <button type="button" className="mkIconBtn" aria-label="Check" title="Check" disabled={revealed || !answered(response)} onClick={() => setState('checked')}><CheckIcon size={16} /></button>
          <button type="button" className="mkIconBtn" aria-label="Show the answer" title="Show the answer" disabled={revealed} onClick={() => setState('shown')}><EyeIcon size={16} /></button>
          <span className="mkResult" role="status">{result}</span>
        </div>
      )}
    </div>
  )
}

export default PracticeQuestion

// What a checked question says: Right, a share (2 of 3 boxes, half credit, 2 of 3 terms), or that it was not right; free writing is kept.
export function resultWords(q: QuestionBlock, share: number | null, right: number, wrong: string): string {
  if (share === null) return 'Kept: free writing has no score.'
  if (share === 1) return 'Right.'
  if (share > 0 && q.type === 'checkbox') return `${Math.round(share * right)} of ${right}.`
  if (share > 0 && q.keywords.length > 0) return `${Math.round(share * q.keywords.length)} of ${q.keywords.length} terms.`
  if (share > 0) return `${Math.round(share * 100)}% credit.`
  return wrong
}
