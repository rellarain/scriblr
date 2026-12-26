import { useMemo, useState } from 'react'
import type { OutlineNodeKind } from '../../../../../api/types'
import { KIND_NAME } from '../outline/levels'
import { headingOf, isBreak, paragraphsOf, partsOf, suggestedCuts } from './cuts'

const many = (n: number, kind: OutlineNodeKind) => `${n} ${kind}${n === 1 || kind === 'series' ? '' : 's'}`

// Where a written text is cut into rows: every gap between two paragraphs can be pressed to cut there. Headings and scene breaks are suggested. Nothing changes
// until it is done.
export default function Splitter({ title, body, kinds, first, start, busy, error, onCut, onClose }: {
  title: string
  body: string
  kinds: OutlineNodeKind[]
  first: OutlineNodeKind
  // The cuts it opens with (none: those suggested, at headings and scene breaks).
  start?: number[]
  busy: boolean
  error: string | null
  onCut: (kind: OutlineNodeKind, cuts: number[]) => void
  onClose: () => void
}) {
  const paragraphs = useMemo(() => paragraphsOf(body), [body])
  const [cuts, setCuts] = useState<ReadonlySet<number>>(() => new Set(start ?? suggestedCuts(body)))
  const [kind, setKind] = useState(kinds.includes(first) ? first : kinds[0])
  const parts = partsOf(body, cuts)
  const toggle = (i: number) => setCuts(prev => { const next = new Set(prev); if (!next.delete(i)) next.add(i); return next })
  const starts = [0, ...[...cuts].sort((a, b) => a - b)]
  const name = (i: number) => { const n = starts.indexOf(i), t = parts[n]?.title; return `${KIND_NAME[kind]} ${n + 1}${t ? `: ${t}` : ''}` }
  return (
    <div className="bkSheet" role="group" aria-label={`Cut ${title} into rows`}>
      <div className="bkRow bkRow--wrap">
        <h4 className="bkDTitle bkGrow">{title}</h4>
        {kinds.length > 1 && <select aria-label="Cut it into" value={kind} onChange={e => setKind(e.target.value as OutlineNodeKind)}>{kinds.map(k => <option key={k} value={k}>{KIND_NAME[k]}s</option>)}</select>}
        <button type="button" className="bkBtn" disabled={busy} onClick={onClose}>Not now</button>
        <button type="button" className="bkBtn bkBtn--main" disabled={busy} onClick={() => onCut(kind, [...cuts])}>{parts.length < 2 ? `Put it in one ${kind}` : `Cut into ${many(parts.length, kind)}`}</button>
      </div>
      <p>Press a line to cut there. Nothing is lost: each part keeps its text, in order.</p>
      {error && <p role="alert">{error}</p>}
      <div className="bkProse bkCutText">
        {paragraphs.map((p, i) => {
          const heading = headingOf(p.text)
          return (
            <div key={p.start}>
              {i === 0 ? <b className="bkCutName">{name(0)}</b> : (
                <button type="button" className="bkCut" aria-pressed={cuts.has(i)} aria-label={cuts.has(i) ? `${name(i)} starts here. Press to join it to the one before` : `Cut here, before "${p.text.slice(0, 40)}"`} onClick={() => toggle(i)}>
                  <span>{cuts.has(i) ? name(i) : 'Cut here'}</span>
                </button>
              )}
              {isBreak(p.text) ? <hr /> : heading !== null ? <p data-style="heading">{heading}</p> : <p>{p.text}</p>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
