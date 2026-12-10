import { useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { BagIcon, ChevronDownIcon, ChevronUpIcon, CloseIcon, LinkIcon, MoveToIcon, PinIcon, SplitParagraphIcon } from '../../../icons'
import { AutoTextarea } from '../shared'
import { paragraphAt, paragraphRanges, type Range } from '../paragraphs'
import { longSentences, repeatedWords, type StyleAids } from '../styleAids'
import { findMentions } from '../items/itemModel'
import { sentenceRanges } from '../sentences'

// One moment's draft text with the paragraph tools and the style aids (draft/DraftCards.tsx puts one in each moment's card).
//
// The text box stays one native text box, so typing, selecting, copying and undo work as anywhere. Behind it a copy of the text in the same
// type and size (the mirror, transparent text) marks the style aids (a long sentence underlined with a wave, a repeated word with a bar under
// it) and says where each paragraph is, so its number stands in the gutter beside it. The paragraph the caret is in shows its tools in the
// gutter: up, down, to another moment, split at the caret, join with the next. Under the box a line for that paragraph: its long sentences,
// the plotpoints pinned to it (each moves with it) and a picker to pin one of the moment's plotpoints to it. The names of the project's items are marked
// with a dotted line; a click on one (or the arrow keys onto it, not typing) shows its card under it: what it is, who has it there, and a way to open it.
// While a plotpoint is dragged (the Draft console's plot pane, R5) each sentence takes it: the mirror comes over the text box, and the sentence it is
// let go on is the one it is pinned to (`pinDrag`). A pinned sentence is marked in its plotpoint's place.

export interface MomentDestination { id: string; label: string; detail: string }
export interface ChapterDestination { id: string; label: string; moments: MomentDestination[] }
export interface MomentPin { pointId: string; placementId: string; title: string; paragraph: number | null; sentence?: number | null }
// The items' names in the text: the words that link to each (items/itemModel.ts `nameKeys`), an item's card (null when it is gone) and opening it in Items.
// `extra` is more of the card (the Draft's hand-over), drawn under its buttons.
// `spot` is the items no holding places in the moment's scene: their names are marked to record.
export interface NameLinks { keys: Map<string, string>; card: (id: string) => { name: string; detail: string } | null; open: (id: string) => void; extra?: (id: string) => ReactNode; spot?: Set<string> }

export interface MomentTools {
  move: (paragraph: number, by: -1 | 1) => number | null
  split: (offset: number) => number | null
  join: (paragraph: number) => number | null
  moveTo: (paragraph: number, chapterId: string, momentId: string, where: 'start' | 'end') => Promise<void>
  busy: boolean
}

// A mark of the mirror; `at` marks an item's name, so its card can be put under it; `sent` a sentence ("paragraph:sentence") that takes a pin.
interface Mark extends Range { cls: string; at?: number; sent?: string }

// The mirror's content: the paragraphs as spans (measured for the gutter), each cut where a mark starts or ends.
function mirror(body: string, paragraphs: Range[], marks: Mark[], spans: Map<number, HTMLSpanElement>): ReactNode[] {
  const out: ReactNode[] = []
  let at = 0
  paragraphs.forEach((p, i) => {
    if (p.start > at) out.push(body.slice(at, p.start))
    const cuts = new Set([p.start, p.end])
    for (const m of marks) {
      if (m.start > p.start && m.start < p.end) cuts.add(m.start)
      if (m.end > p.start && m.end < p.end) cuts.add(m.end)
    }
    const points = [...cuts].sort((a, b) => a - b)
    const pieces: ReactNode[] = []
    for (let k = 0; k + 1 < points.length; k += 1) {
      const [from, to] = [points[k], points[k + 1]]
      const over = marks.filter(m => m.start <= from && to <= m.end)
      const cls = over.map(m => m.cls).join(' ')
      const at = over.find(m => m.at !== undefined)?.at
      const sent = over.find(m => m.sent !== undefined)?.sent
      const text = body.slice(from, to)
      pieces.push(cls ? <span key={from} className={cls} data-m={at} data-s={sent}>{text}</span> : text)
    }
    out.push(<span key={`p${i}`} ref={el => { if (el) spans.set(i, el); else spans.delete(i) }}>{pieces}</span>)
    at = p.end
  })
  if (at < body.length) out.push(body.slice(at))
  out.push('​') // a final line break still makes a line, as it does in the text box
  return out
}

const TOOLBAR_HEIGHT = 5 * 26 + 4 * 2
// The keys that move the caret without typing: an item's card shows when they put it on a name.
// The width of an item's card (.wrItemCard), so it is kept inside the text box.
const CARD_WIDTH = 320
const NAV_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'])

export function MomentDraft({ momentId, label, placeholder, value, onChange, aids, tools, destinations, chapterId, pins, onPin, keyField, links, pinDrag }: {
  momentId: string
  label: string
  placeholder: string
  value: string
  onChange: (text: string) => void
  aids: StyleAids
  // None for a draft with nowhere to move to (a chapter's free draft with no outline).
  tools: MomentTools | null
  destinations: ChapterDestination[]
  chapterId: string
  // The moment's own placements (a plotpoint on this moment), pinned to a paragraph or not.
  pins: MomentPin[]
  onPin: (pointId: string, placementId: string, paragraph: number | null) => void
  keyField?: 'draft'
  links?: NameLinks
  // A plotpoint is being dragged: each sentence takes it, pinned to the one it is let go on.
  pinDrag?: { active: boolean; onPinSentence: (paragraph: number, sentence: number) => void }
}) {
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const fieldRef = useRef<HTMLDivElement>(null)
  const spans = useRef(new Map<number, HTMLSpanElement>())
  const [caret, setCaret] = useState<number | null>(null)
  const [tops, setTops] = useState<number[]>([])
  const [moving, setMoving] = useState(false)
  const pendingCaret = useRef<number | null>(null)
  // Where the caret was put by a click or the arrow keys (null after typing): an item's card shows when it is on a name.
  const reveal = useRef(false)
  const [linkAt, setLinkAt] = useState<number | null>(null)
  const [cardPos, setCardPos] = useState<{ top: number; left: number } | null>(null)

  const paragraphs = useMemo(() => paragraphRanges(value), [value])
  const long = useMemo(() => (aids.long ? longSentences(value, aids.longWords) : []), [value, aids.long, aids.longWords])
  const linkKeys = links?.keys
  const spot = links?.spot
  const mentions = useMemo(() => (linkKeys ? findMentions(value, linkKeys) : []), [value, linkKeys])
  const sentences = useMemo(() => sentenceRanges(value), [value])
  const pinning = pinDrag?.active ?? false
  // The sentence a dragged plotpoint is over ("paragraph:sentence").
  const [overSent, setOverSent] = useState<string | null>(null)
  useEffect(() => { if (!pinning) setOverSent(null) }, [pinning])
  const pinnedSentences = useMemo(() => new Set(pins.filter(p => p.paragraph != null).map(p => `${p.paragraph}:${p.sentence ?? 0}`)), [pins])
  const marks = useMemo<Mark[]>(() => [
    ...sentences.filter(r => pinning || pinnedSentences.has(`${r.paragraph}:${r.sentence}`)).map(r => {
      const key = `${r.paragraph}:${r.sentence}`
      const cls = [pinning ? 'wrSentDrop' : '', pinnedSentences.has(key) ? 'wrSentPinned' : '', overSent === key ? 'wrSentOver' : ''].filter(Boolean).join(' ')
      return { start: r.start, end: r.end, cls, sent: key }
    }),
    ...long.map(s => ({ start: s.start, end: s.end, cls: 'wrAidLong' })),
    ...(aids.repeat ? repeatedWords(value, aids.repeatGap).map(r => ({ ...r, cls: 'wrAidRepeat' })) : []),
    ...mentions.map(m => ({ start: m.start, end: m.end, cls: spot?.has(m.id) ? 'wrItemName wrItemSpot' : 'wrItemName', at: m.start })),
  ], [value, long, aids.repeat, aids.repeatGap, mentions, spot, sentences, pinning, pinnedSentences, overSent])
  const mention = linkAt === null ? undefined : mentions.find(m => m.start <= linkAt && linkAt <= m.end)
  const card = mention && links ? links.card(mention.id) : null
  const mentionStart = mention?.start ?? null

  // The card goes under the name (its first piece, where a line or another mark cuts it).
  useLayoutEffect(() => {
    const field = fieldRef.current
    const piece = mentionStart !== null ? field?.querySelector<HTMLElement>(`[data-m="${mentionStart}"]`) : null
    if (!field || !piece) { setCardPos(null); return }
    const f = field.getBoundingClientRect(), r = piece.getBoundingClientRect()
    setCardPos({ top: Math.round(r.bottom - f.top + 4), left: Math.max(0, Math.round(Math.min(r.left - f.left, f.width - Math.min(CARD_WIDTH, f.width)))) })
  }, [mentionStart, value])
  const active = caret === null ? -1 : paragraphAt(paragraphs, caret)

  // Where each paragraph starts, down the field, for its number and the tools.
  useLayoutEffect(() => {
    const measure = () => {
      const field = fieldRef.current
      if (!field) return
      const base = field.getBoundingClientRect().top
      const next = paragraphs.map((_, i) => {
        const el = spans.current.get(i)
        return el ? Math.round(el.getBoundingClientRect().top - base) : 0
      })
      setTops(prev => (prev.length === next.length && prev.every((t, i) => t === next[i]) ? prev : next))
    }
    measure()
    const field = fieldRef.current
    if (!field || typeof ResizeObserver === 'undefined') return undefined
    const watch = new ResizeObserver(measure)
    watch.observe(field)
    return () => watch.disconnect()
  }, [paragraphs, marks])

  // After a tool changed the text, the caret goes where the tool says (and the box keeps the focus).
  useLayoutEffect(() => {
    const at = pendingCaret.current
    const input = inputRef.current
    if (at === null || !input) return
    pendingCaret.current = null
    input.focus()
    input.setSelectionRange(at, at)
    setCaret(at)
  }, [value])

  const run = (next: number | null) => { if (next !== null) pendingCaret.current = next }
  const keep = (e: React.MouseEvent) => e.preventDefault() // a tool keeps the caret in the text

  const n = active + 1
  const caretInside = caret !== null && active >= 0 && paragraphs[active].start < caret && caret < paragraphs[active].end
  const activeTop = active >= 0 ? tops[active] ?? 0 : 0
  const pinnedHere = pins.filter(p => p.paragraph === active)
  const longHere = long.filter(s => s.paragraph === active)

  return (
    <div
      className="wrMomentDraft"
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) { setCaret(null); setMoving(false); setLinkAt(null) } }}
    >
      {/* With the tools out, the gutter is as tall as they are, so they never run over what comes after the text. */}
      <div className="wrParaGutter" style={tools && active >= 0 ? { minHeight: activeTop + TOOLBAR_HEIGHT } : undefined}>
        {paragraphs.map((_, i) => {
          const top = tops[i] ?? 0
          if (tools && active >= 0 && i !== active && top >= activeTop && top < activeTop + TOOLBAR_HEIGHT) return null
          if (tools && i === active) return null
          const pinned = pins.some(p => p.paragraph === i)
          return (
            <span key={i} className="wrParaNum" style={{ top }} aria-hidden="true">
              ¶{i + 1}{pinned && <PinIcon size={13} />}
            </span>
          )
        })}
        {tools && active >= 0 && (
          <div className="wrParaTools" role="toolbar" aria-label={`Paragraph ${n}`} style={{ top: activeTop }}>
            <button type="button" className="wrParaTool" aria-label="Move the paragraph up" title="Move up" disabled={active === 0 || tools.busy} onMouseDown={keep} onClick={() => run(tools.move(active, -1))}><ChevronUpIcon size={14} /></button>
            <button type="button" className="wrParaTool" aria-label="Move the paragraph down" title="Move down" disabled={active >= paragraphs.length - 1 || tools.busy} onMouseDown={keep} onClick={() => run(tools.move(active, 1))}><ChevronDownIcon size={14} /></button>
            <button
              type="button" className={moving ? 'wrParaTool wrParaTool--on' : 'wrParaTool'} aria-label="Move the paragraph to another moment" title="Move to another moment"
              aria-expanded={moving} disabled={tools.busy} onMouseDown={keep} onClick={() => setMoving(m => !m)}
            ><MoveToIcon size={14} /></button>
            <button type="button" className="wrParaTool" aria-label="Split the paragraph at the cursor" title="Split at the cursor" disabled={!caretInside || tools.busy} onMouseDown={keep} onClick={() => caret !== null && run(tools.split(caret))}><SplitParagraphIcon size={14} /></button>
            <button type="button" className="wrParaTool" aria-label="Join with the next paragraph" title="Join with the next" disabled={active >= paragraphs.length - 1 || tools.busy} onMouseDown={keep} onClick={() => run(tools.join(active))}><LinkIcon size={14} /></button>
          </div>
        )}
      </div>
      <div className={`wrDraftField${pinning ? ' wrDraftField--pinning' : ''}`} ref={fieldRef} onPointerDown={() => { reveal.current = true }}>
        <div
          className="wrDraftMirror" aria-hidden="true"
          onDragOver={pinning ? (e: DragEvent) => {
            const key = (e.target as HTMLElement).closest<HTMLElement>('[data-s]')?.dataset.s ?? null
            if (key) { e.preventDefault(); e.stopPropagation() }
            if (key !== overSent) setOverSent(key)
          } : undefined}
          onDragLeave={pinning ? () => setOverSent(null) : undefined}
          onDrop={pinning ? (e: DragEvent) => {
            const key = (e.target as HTMLElement).closest<HTMLElement>('[data-s]')?.dataset.s
            if (!key) return
            e.preventDefault(); e.stopPropagation()
            const [paragraph, sentence] = key.split(':').map(Number)
            setOverSent(null)
            pinDrag?.onPinSentence(paragraph, sentence)
          } : undefined}
        >
          {mirror(value, paragraphs, marks, spans.current)}
        </div>
        <AutoTextarea
          className="wrDraftText wrDraftText--mirrored" placeholder={placeholder} aria-label={label} value={value} onChange={onChange}
          keyField={keyField} inputRef={inputRef} onCaret={at => { setCaret(at); setLinkAt(reveal.current ? at : null) }}
          onKeyDown={e => { reveal.current = NAV_KEYS.has(e.key) }}
        />
        {card && mention && cardPos && (
          <div className="wrItemCard" role="dialog" aria-label={`The item ${card.name}`} style={{ top: cardPos.top, left: cardPos.left }} onKeyDown={e => { if (e.key === 'Escape') setLinkAt(null) }}>
            <span className="wrItemCardText"><span className="wrItemCardName">{card.name}</span><span className="wrItemCardDetail">{card.detail}</span></span>
            <span className="wrItemCardActions">
              <button type="button" className="wrParaBtn wrItemCardOpen" onMouseDown={keep} onClick={() => links?.open(mention.id)}><BagIcon size={14} />Open in Items</button>
              <button type="button" className="wrParaUnpin" aria-label="Close the card" title="Close" onMouseDown={keep} onClick={() => setLinkAt(null)}><CloseIcon size={12} /></button>
            </span>
            {links?.extra?.(mention.id)}
          </div>
        )}
      </div>
      {tools && moving && active >= 0 && (
        <MoveDialog
          paragraph={n} momentId={momentId} chapterId={chapterId} destinations={destinations} pinned={pinnedHere.length > 0} top={activeTop + 30}
          onCancel={() => setMoving(false)}
          onMove={(toChapter, toMoment, where) => { setMoving(false); setCaret(null); void tools.moveTo(active, toChapter, toMoment, where) }}
        />
      )}
      {active >= 0 && (longHere.length > 0 || pins.length > 0) && (
        <div className="wrParaLine" aria-label={`Paragraph ${n}`}>
          <span className="wrParaLineNum">¶{n}</span>
          {longHere.map(s => <span key={s.start} className="wrParaLong">Long sentence: {s.words} words</span>)}
          {pinnedHere.map(p => (
            <span key={p.placementId} className="wrParaPin">
              <PinIcon size={13} />Plotpoint: {p.title || 'Untitled'} · sentence {(p.sentence ?? 0) + 1} · moves with it
              <button type="button" className="wrParaUnpin" aria-label={`Unpin ${p.title || 'the plotpoint'}`} title="Unpin" onMouseDown={keep} onClick={() => onPin(p.pointId, p.placementId, null)}><CloseIcon size={12} /></button>
            </span>
          ))}
          {pins.some(p => p.paragraph !== active) && (
            <select
              className="wrParaPinSelect" aria-label={`Pin a plotpoint to paragraph ${n}`} value=""
              onChange={e => { const pin = pins.find(p => p.placementId === e.target.value); if (pin) onPin(pin.pointId, pin.placementId, active) }}
            >
              <option value="">Pin a plotpoint here…</option>
              {pins.filter(p => p.paragraph !== active).map(p => (
                <option key={p.placementId} value={p.placementId}>{p.title || 'Untitled'}{p.paragraph !== null ? ` (now ¶${p.paragraph + 1})` : ''}</option>
              ))}
            </select>
          )}
        </div>
      )}
    </div>
  )
}

// Where a paragraph goes: a chapter of the book (this one first), one of its moments, and the start or the end of it.
function MoveDialog({ paragraph, momentId, chapterId, destinations, pinned, top, onCancel, onMove }: {
  paragraph: number
  top: number
  momentId: string
  chapterId: string
  destinations: ChapterDestination[]
  pinned: boolean
  onCancel: () => void
  onMove: (chapterId: string, momentId: string, where: 'start' | 'end') => void
}) {
  const [chapter, setChapter] = useState(chapterId)
  const [target, setTarget] = useState<string | null>(null)
  const [where, setWhere] = useState<'start' | 'end'>('start')
  const moments = (destinations.find(c => c.id === chapter)?.moments ?? []).filter(m => m.id !== momentId)
  return (
    <div className="wrParaMove" role="dialog" aria-label={`Move paragraph ${paragraph}`} style={{ top }} onKeyDown={e => { if (e.key === 'Escape') onCancel() }}>
      <span className="wrParaMoveHead">Move paragraph {paragraph} to</span>
      {destinations.length > 1 && (
        <select className="wrParaPinSelect" aria-label="Chapter" value={chapter} onChange={e => { setChapter(e.target.value); setTarget(null) }}>
          {destinations.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      )}
      {moments.length === 0
        ? <span className="wrParaMoveHint">This chapter has no other moment.</span>
        : (
          <div className="wrParaDests" role="group" aria-label="Moment">
            {moments.map(m => (
              <button key={m.id} type="button" aria-pressed={target === m.id} className={target === m.id ? 'wrParaDest wrParaDest--on' : 'wrParaDest'} onClick={() => setTarget(m.id)}>
                <span className="wrParaDestName">{m.label}</span><span className="wrParaDestDetail">{m.detail}</span>
              </button>
            ))}
          </div>
        )}
      <div className="wrParaWhere" role="group" aria-label="Where in the moment">
        {(['start', 'end'] as const).map(w => (
          <button key={w} type="button" aria-pressed={where === w} className={where === w ? 'wrParaDest wrParaDest--on' : 'wrParaDest'} onClick={() => setWhere(w)}>{w === 'start' ? 'At the start' : 'At the end'}</button>
        ))}
      </div>
      {pinned && <span className="wrParaMoveHint">Its pinned plotpoint goes with it.</span>}
      <div className="wrParaMoveActions">
        <button type="button" className="wrParaBtn" onClick={onCancel}>Cancel</button>
        <button type="button" className="wrParaBtn wrParaBtn--main" disabled={!target} onClick={() => target && onMove(chapter, target, where)}>Move</button>
      </div>
    </div>
  )
}

export default MomentDraft
