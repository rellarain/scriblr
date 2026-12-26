import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { PAGE_SIZES, type BookMatter, type PageSetup, type PreviewFormat, type RunningHead } from '../../../../../api/types'
import { tellRanges, tokens, type DraftAnalysis, type Tell, type TellKind } from '../../../../../lib/draftAnalysis'
import { PAGE_NAME, marginsOf, matterOf, pageOf } from '../../../../../lib/desk/readPages'
import { CloseIcon, NoteIcon } from '../../../../icons'
import { FormatFields } from '../../outline/PreviewFormatFields'
import { gradeLabel } from '../../styleAids'
import { sentencesOf } from '../../bookcase/draft/MarkedText'
import { PLAIN_FORMAT } from '../../bookcase/draft/pageFormat'

// The columns that open beside Read's page, inside the Draft (the Writer as a desk, D9): the page's set-up, and what a reading-over found.

export function ReadCol({ name, onClose, children }: { name: string; onClose: () => void; children: ReactNode }) {
  return (
    <aside className="dkReadCol" aria-label={name}>
      <div className="bkRow"><span className="bkLab bkGrow">{name}</span><button type="button" className="bkIcon" aria-label={`Close ${name.toLowerCase()}`} title="Close" onClick={onClose}><CloseIcon size={14} /></button></div>
      {children}
    </aside>
  )
}

const HEADS: Array<[RunningHead, string]> = [['none', 'Nothing'], ['author', 'The author'], ['title', 'The title'], ['chapter', 'The chapter']]
const MARGINS: Array<['marginInside' | 'marginOutside' | 'marginTop' | 'marginBottom', 'inside' | 'outside' | 'top' | 'bottom', string]> = [['marginInside', 'inside', 'Inside'], ['marginOutside', 'outside', 'Outside'], ['marginTop', 'top', 'Top'], ['marginBottom', 'bottom', 'Bottom']]

// The page's set-up: its size and margins, how a chapter opens, the running heads and the numbers, the front and back pages, and how the text looks.
// It is the project's own (its draft format), so the Book look and a PDF on the book's own page are set the same.
export function PageSetupCol({ format, onChange, onClose }: { format: PreviewFormat; onChange: (next: PreviewFormat) => void; onClose: () => void }) {
  const page = pageOf(format.page), matter = matterOf(format.matter), given = marginsOf({ ...page, marginInside: null, marginOutside: null, marginTop: null, marginBottom: null })
  const setPage = (patch: Partial<PageSetup>) => onChange({ ...format, page: { ...page, ...patch } })
  const setMatter = (patch: Partial<BookMatter>) => onChange({ ...format, matter: { ...matter, ...patch } })
  const plain = (Object.keys(PLAIN_FORMAT) as Array<keyof typeof PLAIN_FORMAT>).every(k => format[k] === PLAIN_FORMAT[k])
  const check = (label: string, on: boolean, set: (to: boolean) => void) => <label className="bkCheck"><input type="checkbox" checked={on} onChange={e => set(e.target.checked)} /><span>{label}</span></label>
  const words = (label: string, value: string, set: (to: string) => void, max: number, hint: string) => <textarea className="bkSerif" rows={3} maxLength={max} aria-label={label} placeholder={hint} value={value} onChange={e => set(e.target.value)} />
  return (
    <ReadCol name="The page" onClose={onClose}>
      <p className="bkSoft dkColSay">For the Book look, and for a PDF made on the book&rsquo;s own page.</p>
      <fieldset className="dkColSet"><legend className="bkLab">Size and margins</legend>
        <select aria-label="Page size" value={page.size} onChange={e => setPage({ size: e.target.value as PageSetup['size'] })}>{PAGE_SIZES.map(s => <option key={s} value={s}>{PAGE_NAME[s]}</option>)}</select>
        <div className="dkColGrid">{MARGINS.map(([field, key, label]) => (
          <label key={field}><span>{label}</span><input type="number" min={0.25} max={2.5} step={0.05} aria-label={`${label} margin, in inches`} placeholder={String(given[key])} value={page[field] ?? ''} onChange={e => { const n = Number(e.target.value); setPage({ [field]: e.target.value === '' || !Number.isFinite(n) ? null : Math.max(0.25, Math.min(2.5, n)) }) }} /></label>
        ))}</div>
        <span className="bkSoft dkColSay">In inches. Left empty, a margin is what the size gives.</span>
      </fieldset>
      <fieldset className="dkColSet"><legend className="bkLab">A chapter opens</legend>
        {check('On a new page', page.chapterNewPage, to => setPage({ chapterNewPage: to }))}
        <select aria-label={'Where a chapter\u2019s heading sits'} value={page.chapterSink} onChange={e => setPage({ chapterSink: e.target.value as PageSetup['chapterSink'] })}><option value="top">At the top of the page</option><option value="third">A third of the way down</option><option value="half">Halfway down</option></select>
        <select aria-label={'What a chapter\u2019s heading says'} value={page.chapterHead} onChange={e => setPage({ chapterHead: e.target.value as PageSetup['chapterHead'] })}><option value="number-title">Its number and its title</option><option value="number">Its number only</option><option value="title">Its title only</option></select>
        {check('With a large first letter', page.dropCap, to => setPage({ dropCap: to }))}
      </fieldset>
      <fieldset className="dkColSet"><legend className="bkLab">Running heads and numbers</legend>
        <label className="dkColLine"><span>Left-hand page</span><select aria-label="At the head of a left-hand page" value={page.runningLeft} onChange={e => setPage({ runningLeft: e.target.value as RunningHead })}>{HEADS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label className="dkColLine"><span>Right-hand page</span><select aria-label="At the head of a right-hand page" value={page.runningRight} onChange={e => setPage({ runningRight: e.target.value as RunningHead })}>{HEADS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label className="dkColLine"><span>Page number</span><select aria-label="Where the page number is" value={page.pageNumber} onChange={e => setPage({ pageNumber: e.target.value as PageSetup['pageNumber'] })}><option value="none">None</option><option value="foot-centre">At the foot, in the middle</option><option value="foot-outside">At the foot, at the edge</option><option value="head-outside">At the head, at the edge</option></select></label>
      </fieldset>
      <fieldset className="dkColSet"><legend className="bkLab">Front and back pages</legend>
        {check('A title page', matter.titlePage, to => setMatter({ titlePage: to }))}
        {check('A copyright page', matter.copyright, to => setMatter({ copyright: to }))}
        {matter.copyright && words('The copyright page\u2019s words', matter.copyrightText, to => setMatter({ copyrightText: to }), 2000, 'Left empty: Copyright, the year and the author.')}
        {check('A dedication', matter.dedication, to => setMatter({ dedication: to }))}
        {matter.dedication && words('The dedication', matter.dedicationText, to => setMatter({ dedicationText: to }), 2000, 'For\u2026')}
        {check('Contents', matter.contents, to => setMatter({ contents: to }))}
        {check('About the author, at the end', matter.about, to => setMatter({ about: to }))}
        {matter.about && words('About the author', matter.aboutText, to => setMatter({ aboutText: to }), 4000, 'A few lines about you.')}
      </fieldset>
      <FormatFields name="How the text looks" format={format} custom={!plain} resetSays="Back to the plain page" onChange={onChange} onReset={() => onChange({ ...PLAIN_FORMAT, page: format.page, matter: format.matter })} />
    </ReadCol>
  )
}

export interface FoundAt { key: string; start: number; end: number }
export interface FindHint { id: string; title: string; look: CSSProperties; words: string[] }
const fmt = (n: number) => n.toLocaleString('en-US')
const LONG = 5

// What a reading-over found, as a list beside the page: nothing is marked on the page. A finding pressed goes to where it is, the next place at each
// press; its note button makes it a note on that sentence.
export function Findings({ texts, found, stale, hints, where, onRun, onGo, onNote, onHint, onDismiss, onClose }: {
  texts: Array<{ key: string; body: string }>
  found: DraftAnalysis | null
  // The text has changed since it was read over.
  stale: boolean
  hints: FindHint[]
  where: string
  onRun: () => void
  onGo: (at: FoundAt) => void
  onNote: (at: FoundAt, message: string) => void
  onHint: (id: string) => void
  onDismiss: (id: string) => void
  onClose: () => void
}) {
  // The place each finding was last gone to.
  const [seen, setSeen] = useState<Record<string, number>>({})
  const places = (kind: TellKind, key: string): FoundAt[] => texts.flatMap(t => tellRanges(t.body, kind, key).map(r => ({ key: t.key, ...r })))
  const sentenceAt = (at: FoundAt): FoundAt => { const s = sentencesOf(texts.find(t => t.key === at.key)?.body ?? '').filter(x => x.start <= at.start).pop(); return s ? { key: at.key, start: s.start, end: s.end } : at }
  const longest = useMemo(() => (found ? texts.flatMap(t => sentencesOf(t.body).map(s => ({ key: t.key, start: s.start, end: s.end, words: tokens(t.body.slice(s.start, s.end)).length, text: t.body.slice(s.start, s.end).trim() }))).sort((a, b) => b.words - a.words).slice(0, LONG).filter(s => s.words >= 25) : []), [found, texts])
  const group = (title: string, list: Tell[], kind: TellKind, said: string) => (
    <div className="bkStack bkStack--close"><span className="bkLab">{title}</span>
      {list.length === 0 ? <span className="bkSoft">None.</span> : (
        <div className="dkFinds" role="list" aria-label={title}>{list.map(t => {
          const id = `${kind}:${t.key}`, all = places(kind, t.key), at = seen[id]
          return (
            <div key={id} role="listitem" className="dkFind">
              <button type="button" className="bkGrow dkFindGo" disabled={all.length === 0} title={all.length ? 'Go to it: the next place at each press' : undefined} onClick={() => { const next = at === undefined ? 0 : (at + 1) % all.length; setSeen(prev => ({ ...prev, [id]: next })); onGo(all[next]) }}>
                <b>{t.text}</b> <span className="bkNum">{`\u00d7${t.count}`}</span>{at !== undefined && all.length > 1 && <span className="bkSoft"> {at + 1} of {all.length}</span>}
              </button>
              <button type="button" className="bkIcon" disabled={all.length === 0} aria-label={`Make a note of ${t.text}`} title="Make it a note on its sentence" onClick={() => onNote(sentenceAt(all[at ?? 0]), `${said}: \u201c${t.text}\u201d, ${t.count} times ${where}.`)}><NoteIcon size={13} /></button>
            </div>
          )
        })}</div>
      )}
    </div>
  )
  return (
    <ReadCol name="Findings" onClose={onClose}>
      <div className="bkRow bkRow--wrap"><button type="button" className="bkBtn bkBtn--main" onClick={onRun}>{found ? 'Read it over again' : 'Read this text over'}</button></div>
      {!found && <p className="bkSoft dkColSay">Repeated words and phrases, long sentences, the reading level, and plotlines {where === 'in this chapter' ? 'this chapter' : 'this text'} may belong to. It runs only when you press it, and marks nothing on the page.</p>}
      {stale && <p role="status">The text has changed since this was counted.</p>}
      {hints.length > 0 && (
        <div className="bkStack bkStack--close"><span className="bkLab">It may belong to</span>
          {hints.map(h => (
            <div key={h.id} className="bkRow bkRow--wrap"><span className="bkChip bkChip--hued bkHued" style={h.look}>{h.title}</span><span className="bkGrow">It mentions {h.words.map(x => `\u201c${x}\u201d`).join(' and ')}.</span>
              <button type="button" className="bkBtn" aria-label={`Make ${h.title} relevant here`} onClick={() => onHint(h.id)}>Make relevant</button>
              <button type="button" className="bkIcon" aria-label={`Not ${h.title}`} title="Not this one" onClick={() => onDismiss(h.id)}><CloseIcon size={13} /></button></div>
          ))}
        </div>
      )}
      {found && (
        <>
          {group('Repeated words', found.repeats, 'word', 'A repeated word')}
          {group('Repeated phrases', found.phrases, 'run', 'A repeated phrase')}
          {group('Adverbs', found.adverbs, 'form', 'An adverb')}
          {group('Filter words', found.filters, 'form', 'A filter word')}
          <div className="bkStack bkStack--close"><span className="bkLab">Long sentences</span>
            {longest.length === 0 ? <span className="bkSoft">None over 25 words.</span> : (
              <div className="dkFinds" role="list" aria-label="Long sentences">{longest.map(s => (
                <div key={`${s.key}:${s.start}`} role="listitem" className="dkFind">
                  <button type="button" className="bkGrow dkFindGo" title="Go to it" onClick={() => onGo(s)}><span className="bkNum">{s.words} words</span> <q className="bkSerif">{s.text.length > 60 ? `${s.text.slice(0, 60).trimEnd()}\u2026` : s.text}</q></button>
                  <button type="button" className="bkIcon" aria-label={`Make a note of the sentence of ${s.words} words`} title="Make it a note on the sentence" onClick={() => onNote(s, `A long sentence: ${s.words} words.`)}><NoteIcon size={13} /></button>
                </div>
              ))}</div>
            )}
          </div>
          <div className="bkStack bkStack--close"><span className="bkLab">Reading level</span><b>{found.grade === null ? 'Too short to tell' : gradeLabel(found.grade).replace(/^g/, 'G')}</b><span className="bkSoft">{found.dialogue}% dialogue, {fmt(found.words)} words.</span></div>
        </>
      )}
    </ReadCol>
  )
}
