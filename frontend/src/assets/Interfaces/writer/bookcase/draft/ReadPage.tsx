import { memo, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, forwardRef, type KeyboardEvent } from 'react'
import { CheckIcon, ReactionHeartIcon } from '../../../../icons'
import MarkedText, { offsetIn, sentencesOf } from './MarkedText'
import type { TextRange } from './editor/layers'
import type { PoppedWords } from './NotePop'
import type { Passage } from './passages'

// The page to be read: the same rows as the writer's page, laid out as a book's page, a manuscript's, or to be heard, with the reactions in the left margin, the
// notes and revisions at the right and the footnotes under their passage. Words that are highlighted, or a sentence that is pressed, open the notes on them; the
// up and down keys go from sentence to sentence and Enter opens the one they are at.
export interface ReadRow { key: string; head: 'chapter' | 'act' | null; name: string; title: string; text: { name: string; body: string } | null }
export interface ReadHandle { show: (key: string, start: number) => void }
export type Spoken = { key: string; start: number } | null

const NONE: Passage[] = [], NO_RANGES: TextRange[] = []
const LOOK = { note: 'bkNoted', flag: 'bkFlagged' } as const

const ReadPassage = memo(function ReadPassage({ name, body, notes, numbers, found, spoken, here, onResolve }: {
  name: string
  body: string
  notes: Passage[]
  numbers: Map<string, number>
  found: TextRange[]
  spoken: number | null
  here: number | null
  onResolve: (p: Passage) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const ranges = useMemo<TextRange[]>(() => [...notes.flatMap((p): TextRange[] => (p.kind === 'footnote' ? [{ start: p.start, end: p.end, className: '', id: p.id, after: String(numbers.get(p.id) ?? ''), title: p.text }]
    : p.kind === 'reaction' ? [] : [{ start: p.start, end: p.end, className: LOOK[p.kind], id: p.id, title: `${p.label}${p.text ? `: ${p.text}` : ''}` }])), ...found], [notes, numbers, found])
  const hearts = useMemo(() => notes.filter(p => p.kind === 'reaction'), [notes])
  const [tops, setTops] = useState<Record<string, number>>({})
  useLayoutEffect(() => {
    const el = box.current
    if (!el || hearts.length === 0) return undefined
    const measure = () => {
      const top = el.getBoundingClientRect().top, spans = [...el.querySelectorAll<HTMLElement>('[data-at]')], taken: number[] = []
      const next: Record<string, number> = {}
      for (const h of hearts) {
        const span = spans.filter(s => Number(s.dataset.at) <= h.start).pop()
        let at = span ? (span.getClientRects()[0] ?? span.getBoundingClientRect()).top - top : 0
        while (taken.some(t => Math.abs(t - at) < 22)) at += 22
        taken.push(at)
        next[h.id] = Math.round(at)
      }
      setTops(prev => (Object.keys(next).length === Object.keys(prev).length && Object.entries(next).every(([k, v]) => prev[k] === v) ? prev : next))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const seen = new ResizeObserver(measure)
    seen.observe(el)
    return () => seen.disconnect()
  }, [hearts, body])
  const feet = notes.filter(p => p.kind === 'footnote'), side = notes.filter(p => p.kind === 'note' || p.kind === 'flag')
  return (
    <div className="bkReadRow" data-read={name}>
      <div className="bkHearts">{hearts.map(h => { const level = Math.max(1, Math.min(3, Math.abs(h.value))) as 1 | 2 | 3, say = `${h.value > 0 ? 'Liked' : 'Disliked'}, ${level} of 3`; return <span key={h.id} role="img" className={h.value > 0 ? 'bkHeartAt' : 'bkHeartAt bkHeartAt--dis'} style={{ top: tops[h.id] ?? 0 }} aria-label={say} title={say}><ReactionHeartIcon kind={h.value > 0 ? 'like' : 'dislike'} level={level} size={20} /></span> })}</div>
      <div ref={box}>
        <MarkedText body={body} ranges={ranges} spoken={spoken} here={here} />
        {feet.length > 0 && <div className="bkFeet" role="note" aria-label="Footnotes">{feet.map(f => <p key={f.id}><sup>{numbers.get(f.id)}</sup> {f.text}</p>)}</div>}
      </div>
      <div className="bkReadSide">{side.map(p => (
        <div key={p.id} className="bkReadNote"><div className="bkRow"><b className="bkGrow">{p.label}</b><button type="button" className="bkIcon" aria-label={`Resolve: ${p.text || p.snippet}`} title="Resolved" onClick={() => onResolve(p)}><CheckIcon size={13} /></button></div>
          <q className="bkSerif">{p.snippet.length > 80 ? `${p.snippet.slice(0, 80).trimEnd()}\u2026` : p.snippet}</q>{p.text && <span>{p.text}</span>}</div>
      ))}</div>
    </div>
  )
})

export default forwardRef<ReadHandle, {
  rows: ReadRow[]
  look: 'book' | 'manuscript' | 'aloud'
  notes: (name: string) => Passage[]
  numbers: Map<string, number>
  found: (name: string) => TextRange[] | undefined
  spoken: Spoken
  onWords: (at: PoppedWords) => void
  onResolve: (p: Passage) => void
  // The desk's pages (D9): what is gone to is not scrolled to, it is said, and its page is turned to.
  onReveal?: (el: HTMLElement) => void
}>(function ReadPage({ rows, look, notes, numbers, found, spoken, onWords, onResolve, onReveal }, handle) {
  const root = useRef<HTMLDivElement>(null)
  const [here, setHere] = useState<{ key: string; start: number } | null>(null)
  const texts = rows.flatMap(r => (r.text ? [r.text] : []))
  const passage = (key: string) => [...(root.current?.querySelectorAll<HTMLElement>('[data-read]') ?? [])].find(el => el.dataset.read === key)
  const sentenceEl = (key: string, start: number) => [...(passage(key)?.querySelectorAll<HTMLElement>('[data-sentence]') ?? [])].filter(s => Number(s.dataset.sentence) <= start).pop() ?? passage(key)
  const bring = (el: HTMLElement | null | undefined, block: 'center' | 'nearest') => { if (!el) return; if (onReveal) onReveal(el); else el.scrollIntoView?.({ block }) }
  const show = useCallback((key: string, start: number) => {
    const el = sentenceEl(key, start)
    bring(el, 'center')
    if (el?.dataset.sentence) setHere({ key, start: Number(el.dataset.sentence) })
  }, [onReveal]) // eslint-disable-line react-hooks/exhaustive-deps
  useImperativeHandle(handle, () => ({ show }), [show])
  // What is being read stays in view.
  useLayoutEffect(() => { if (spoken) bring(sentenceEl(spoken.key, spoken.start), 'nearest') }, [spoken]) // eslint-disable-line react-hooks/exhaustive-deps

  const open = (key: string, start: number, end: number, box: DOMRect) => {
    const body = texts.find(t => t.name === key)?.body ?? ''
    onWords({ key, start, end, text: body.slice(start, end), rect: { left: box.left, right: box.right, top: box.top, bottom: box.bottom } })
  }
  const openSentence = (el: HTMLElement | null) => {
    const key = el?.closest<HTMLElement>('[data-read]')?.dataset.read, start = Number(el?.dataset.sentence), body = texts.find(t => t.name === key)?.body
    const s = body === undefined ? undefined : sentencesOf(body).find(x => x.start === start)
    if (el && key && s) { setHere({ key, start }); open(key, s.start, s.end, el.getBoundingClientRect()) }
  }
  const pressed = (target: HTMLElement) => {
    const sel = window.getSelection()
    if (sel && !sel.isCollapsed && sel.rangeCount) {
      const r = sel.getRangeAt(0), holder = (n: Node) => (n instanceof HTMLElement ? n : n.parentElement)?.closest<HTMLElement>('[data-read]')?.dataset.read
      const key = holder(r.startContainer), start = offsetIn(r.startContainer, r.startOffset), end = holder(r.endContainer) === key ? offsetIn(r.endContainer, r.endOffset) : null
      if (key && start !== null) { const to = end ?? texts.find(t => t.name === key)?.body.length ?? start; if (to > start) open(key, start, to, r.getBoundingClientRect()) }
      return
    }
    openSentence(target.closest<HTMLElement>('[data-sentence]'))
  }
  const keys = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (e.key === 'Enter' && here) { e.preventDefault(); openSentence(sentenceEl(here.key, here.start) ?? null); return }
    if (!by || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
    const list = texts.flatMap(t => sentencesOf(t.body).map(s => ({ key: t.name, start: s.start })))
    if (!list.length) return
    e.preventDefault()
    const at = here ? list.findIndex(x => x.key === here.key && x.start === here.start) : -1, next = list[at < 0 ? 0 : Math.max(0, Math.min(list.length - 1, at + by))]
    setHere(next)
    const el = sentenceEl(next.key, next.start)
    el?.focus({ preventScroll: true })
    bring(el, 'nearest')
  }
  return (
    <div ref={root} className={`bkSheet bkRead bkRead--${look === 'manuscript' ? 'manuscript' : 'book'}`} role="document" aria-label="The page to read. The up and down keys go through its sentences, Enter opens the notes on one" tabIndex={0}
      onKeyDown={keys} onMouseUp={e => { if (e.button === 0 && !(e.target as HTMLElement).closest('button')) pressed(e.target as HTMLElement) }}>
      {rows.map(r => (
        <section key={r.key} aria-label={r.name || undefined}>
          {r.head === 'chapter' && <header className="bkReadHead"><span className="bkDKick">{r.name}</span><h4 className="bkDTitle">{r.title || 'Untitled'}</h4></header>}
          {r.head === 'act' && <h5 className="bkReadAct">{r.title || r.name}</h5>}
          {r.text && <ReadPassage name={r.text.name} body={r.text.body} notes={notes(r.text.name) ?? NONE} numbers={numbers} found={found(r.text.name) ?? NO_RANGES} spoken={spoken?.key === r.text.name ? spoken.start : null} here={here?.key === r.text.name ? here.start : null} onResolve={onResolve} />}
        </section>
      ))}
    </div>
  )
})
