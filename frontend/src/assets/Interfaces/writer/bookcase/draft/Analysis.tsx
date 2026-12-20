import { analyseDraft, sentenceBars, type DraftAnalysis, type Tell, type TellKind } from '../../../../../lib/draftAnalysis'
import { gradeLabel } from '../../styleAids'
import { CloseIcon } from '../../../../icons'
import type { RowLine } from './DraftRow'

// The analysis at the end of the Draft's page: what a close reading of these words would count. It is run only when it is asked for; a word or a phrase pressed is
// marked everywhere on the page.
export interface TellAt { kind: TellKind; key: string }
export interface HintLine extends RowLine { words: string[] }

const fmt = (n: number) => n.toLocaleString('en-US')
const mean = (list: number[]) => Math.round(list.reduce((a, b) => a + b, 0) / Math.max(1, list.length))

export default function Analysis({ found, stale, shown, hints, where, onRun, onShow, onHint, onDismiss }: {
  found: DraftAnalysis | null
  // The text has changed since it was read over.
  stale: boolean
  shown: TellAt | null
  hints: HintLine[]
  where: string
  onRun: () => void
  onShow: (tell: TellAt | null) => void
  onHint: (id: string) => void
  onDismiss: (id: string) => void
}) {
  const chips = (title: string, list: Tell[], kind: TellKind) => (
    <div className="bkStack bkStack--close"><span className="bkLab">{title}</span>
      {list.length === 0 ? <span>None.</span> : <div className="bkChips">{list.map(t => {
        const on = shown?.kind === kind && shown.key === t.key
        return <button key={t.key} type="button" className="bkBtn" aria-pressed={on} title={on ? 'Stop marking it' : 'Mark it on the page'} onClick={() => onShow(on ? null : { kind, key: t.key })}>{t.text} <span className="bkNum">{`\u00d7${t.count}`}</span></button>
      })}</div>}
    </div>
  )
  const longest = found ? Math.max(1, ...found.sentences) : 1, bars = found ? sentenceBars(found.sentences) : []
  const spread = found && found.sentences.length ? `${Math.min(...found.sentences)} to ${longest} words, ${mean(found.sentences)} on average` : 'No sentences yet.'
  return (
    <section className="bkAnalysis" aria-label="Analysis">
      <div className="bkRow bkRow--wrap"><b className="bkGrow">Analysis</b><button type="button" className="bkBtn bkBtn--main" onClick={onRun}>{found ? 'Read it over again' : 'Read this text over'}</button></div>
      {!found && <p>Repeated words and phrases, reading level, rhythm, and plotlines {where} may belong to. It runs only when you press it.</p>}
      {stale && <p role="status">The text has changed since this was counted.</p>}
      {hints.length > 0 && (
        <div className="bkStack bkStack--close"><span className="bkLab">{where.charAt(0).toUpperCase() + where.slice(1)} may belong to</span>
          {hints.map(h => (
            <div key={h.id} className="bkRow bkRow--wrap"><span className="bkChip bkChip--hued bkHued" style={h.look}>{h.title}</span><span className="bkGrow">It mentions {h.words.map(x => `\u201c${x}\u201d`).join(' and ')}.</span>
              <button type="button" className="bkBtn" aria-label={`Make ${h.title} relevant here`} onClick={() => onHint(h.id)}>Make relevant</button>
              <button type="button" className="bkIcon" aria-label={`Not ${h.title}`} title="Not this one" onClick={() => onDismiss(h.id)}><CloseIcon size={13} /></button></div>
          ))}
        </div>
      )}
      {found && (
        <div className="bkAnalysisGrid">
          {chips('Repeated words', found.repeats, 'word')}
          {chips('Repeated phrases', found.phrases, 'run')}
          {chips('Adverbs', found.adverbs, 'form')}
          {chips('Filter words', found.filters, 'form')}
          <div className="bkStack bkStack--close"><span className="bkLab">Sentence length</span><div className="bkBars" role="img" aria-label={`The sentences in order: ${spread}`}>{bars.map((n, i) => <i key={i} style={{ height: `${Math.max(4, (n / longest) * 100)}%` }} title={`${Math.round(n)} words`} />)}</div><span>{spread}</span></div>
          <div className="bkStack bkStack--close"><span className="bkLab">Reading level</span><b className="bkBig">{found.grade === null ? 'Too short to tell' : gradeLabel(found.grade).replace(/^g/, 'G')}</b><span>{found.dialogue}% dialogue, {fmt(found.words)} words</span></div>
        </div>
      )}
    </section>
  )
}
export { analyseDraft }
