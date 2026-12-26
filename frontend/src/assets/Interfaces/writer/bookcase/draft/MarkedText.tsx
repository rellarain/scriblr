import { memo, useMemo } from 'react'
import { DESK } from '../../../../../deskSwitch'
import { spans } from '../../../../../lib/desk/inlineMarks'
import { sentenceRanges } from '../../sentences'
import type { TextRange } from './editor/layers'
import { parseBody } from './editor/text'

// A text to read, not to change: its paragraphs in sentences, each piece knowing which characters of the saved text it is (`data-at`), with the marks on it drawn as
// the editor draws them. `spoken`: where the sentence starts that is being read aloud; `here`: the sentence the keys are at.
interface Piece { start: number; end: number; className: string; id?: string; title?: string; bold?: boolean; italic?: boolean }
// A sentence's words are [start, end); the space after them goes to `to`. What comes after the words: footnotes' numbers.
// (`gap`: the space after the words, as pieces, where the paragraph has markup that is not shown.)
export interface Sentence { start: number; end: number; to: number; pieces: Piece[]; gap?: Piece[]; after: Array<{ id: string; text: string; title?: string }> }
export type Block = { kind: 'break' } | { kind: 'p'; style: string; sentences: Sentence[] }

// The blocks of a text, its sentences cut wherever a range starts or ends.
export function blocksOf(body: string, ranges: TextRange[]): Block[] {
  const { doc, layout } = parseBody(body)
  const all = sentenceRanges(body)
  const out: Block[] = []
  doc.forEach((node, _pos, i) => {
    const place = layout.places[i], end = place.end
    if (place.atom) { out.push({ kind: 'break' }); return }
    // The desk: bold and italic are markup in the saved text. Only the words are shown, each piece set as its words are.
    const styled = DESK && place.segs ? spans(body.slice(place.start, end)).map(s => ({ ...s, start: s.start + place.start, end: s.end + place.start })) : null
    const shown = (piece: Piece): Piece[] => (!styled ? [piece] : styled.filter(s => s.start < piece.end && s.end > piece.start).map(s => ({ ...piece, start: Math.max(s.start, piece.start), end: Math.min(s.end, piece.end), bold: s.bold, italic: s.italic })))
    const mine = all.filter(s => s.end > place.start && s.start < end).map(s => ({ start: Math.max(s.start, place.start), end: Math.min(s.end, end) }))
    const sentences = mine.map((s, k): Sentence => {
      const here = ranges.filter(r => r.start < s.end && r.end > s.start)
      const cuts = [...new Set([s.start, s.end, ...here.flatMap(r => [r.start, r.end])])].filter(c => c >= s.start && c <= s.end).sort((a, b) => a - b)
      const pieces = cuts.slice(0, -1).flatMap((from, n): Piece[] => {
        const on = here.filter(r => r.className && r.start <= from && r.end >= cuts[n + 1])
        return shown({ start: from, end: cuts[n + 1], className: on.map(r => r.className).join(' '), id: on[on.length - 1]?.id, title: on.flatMap(r => r.title ?? []).join('\n') || undefined })
      })
      const to = mine[k + 1]?.start ?? end
      return { ...s, to, pieces, gap: styled && to > s.end ? shown({ start: s.end, end: to, className: '' }) : undefined, after: here.flatMap(r => (r.after && r.id && r.end <= s.end ? [{ id: r.id, text: r.after, title: r.title }] : [])) }
    })
    out.push({ kind: 'p', style: node.attrs.style as string, sentences })
  })
  return out
}
// The sentences alone, in order (to be read aloud, or gone through by the keys).
export const sentencesOf = (body: string): Array<{ start: number; end: number }> =>
  blocksOf(body, []).flatMap(b => (b.kind === 'p' ? b.sentences.map(({ start, end }) => ({ start, end })) : []))

const words = (body: string, p: Piece) => { const text = body.slice(p.start, p.end), inner = p.italic ? <em>{text}</em> : text; return p.bold ? <strong>{inner}</strong> : inner }

function MarkedTextView({ body, ranges, spoken, here }: { body: string; ranges: TextRange[]; spoken: number | null; here: number | null }) {
  const blocks = useMemo(() => blocksOf(body, ranges), [body, ranges])
  return (
    <div className="bkProse">
      {blocks.map((b, i) => (b.kind === 'break' ? <hr key={i} /> : (
        <p key={i} data-style={b.style === 'body' ? undefined : b.style}>
          {b.sentences.map(s => (
            <span key={s.start} data-sentence={s.start} tabIndex={-1} className={`bkSentence${s.start === spoken ? ' bkSpoken' : ''}${s.start === here ? ' bkHere' : ''}`}>
              {s.pieces.map(p => <span key={p.start} data-at={p.start} className={p.className || undefined} data-mark={p.id} title={p.title}>{words(body, p)}</span>)}
              {s.after.map(a => <sup key={a.id} className="bkFootMark" data-mark={a.id} title={a.title}>{a.text}</sup>)}
              {s.gap ? s.gap.map(p => <span key={p.start} data-at={p.start}>{words(body, p)}</span>) : s.to > s.end && <span data-at={s.end}>{body.slice(s.end, s.to)}</span>}
            </span>
          ))}
        </p>
      )))}
    </div>
  )
}
export default memo(MarkedTextView)

// The character of the saved text at a place of the page (one end of what is selected).
export function offsetIn(node: Node | null, offset: number): number | null {
  if (!node) return null
  const of = (el: Element | null | undefined) => (el instanceof HTMLElement ? Number(el.dataset.at) : null)
  if (node.nodeType === Node.TEXT_NODE) { const at = of(node.parentElement?.closest('[data-at]')); return at === null ? null : at + offset }
  const el = node as Element, next = el.childNodes[offset]
  const first = next instanceof Element ? (next.matches('[data-at]') ? next : next.querySelector('[data-at]')) : null
  if (first) return of(first)
  const inside = el.matches('[data-at]') ? [el] : [...el.querySelectorAll('[data-at]')], last = inside[inside.length - 1]
  return last ? of(last)! + (last.textContent?.length ?? 0) : null
}
