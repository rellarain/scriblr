import { Fragment, Schema, type Mark, type MarkSpec, type Node as PMNode } from 'prosemirror-model'
import { DESK } from '../../../../../../deskSwitch'
import { markup, spans, type Run } from '../../../../../../lib/desk/inlineMarks'

// The Draft's text as the editor has it, and as it is saved: plain text, its paragraphs parted by blank lines. A paragraph can be a heading ("# " before it) or a
// quotation ("> "), and three stars on a line of their own are a scene break. As a desk (deskSwitch.ts, D4) words can be bold or italic, kept in the saved text as
// markup (lib/desk/inlineMarks.ts: `*italic*`, `**bold**`); with the desk off nothing in the text is bold, slanted or a link. A mark on the text (a pin, a note, a
// flag) is kept by characters of the saved text, so a place in one is found exactly in the other, markup or not.

export type ParagraphStyle = 'body' | 'quote' | 'heading'
const MARKS: Record<string, MarkSpec> = DESK ? {
  strong: { parseDOM: [{ tag: 'strong' }, { tag: 'b', getAttrs: el => (el as HTMLElement).style.fontWeight !== 'normal' && null }, { style: 'font-weight', getAttrs: v => /^(bold(er)?|[5-9]\d{2})$/.test(v as string) && null }], toDOM: () => ['strong', 0] },
  em: { parseDOM: [{ tag: 'em' }, { tag: 'i', getAttrs: el => (el as HTMLElement).style.fontStyle !== 'normal' && null }, { style: 'font-style=italic' }], toDOM: () => ['em', 0] },
} : {}
export const schema = new Schema({
  nodes: {
    doc: { content: '(paragraph | scene_break)+' },
    paragraph: {
      content: 'inline*', attrs: { style: { default: 'body' } },
      parseDOM: [
        { tag: 'h1, h2, h3, h4, h5, h6', attrs: { style: 'heading' } },
        { tag: 'p', getAttrs: el => ({ style: (el as HTMLElement).dataset.style ?? ((el as HTMLElement).closest('blockquote') ? 'quote' : 'body') }) },
      ],
      toDOM: node => ['p', node.attrs.style === 'body' ? {} : { 'data-style': node.attrs.style }, 0],
    },
    scene_break: { atom: true, selectable: true, parseDOM: [{ tag: 'hr' }], toDOM: () => ['hr'] },
    text: { group: 'inline' },
    hard_break: { inline: true, group: 'inline', selectable: false, parseDOM: [{ tag: 'br' }], toDOM: () => ['br'], leafText: () => '\n' },
  },
  marks: MARKS,
})

const PREFIX: Record<ParagraphStyle, string> = { body: '', quote: '> ', heading: '# ' }
export const BREAK = '***'
const BREAK_LINE = /^(?:\*\s*){3,}$/
const GAP = /\n\s*\n/g

// Where a paragraph's words are when it has markup among them: `size` characters of the saved text from `start` are those from `at` in the editor.
interface Seg { at: number; start: number; size: number }
const segsOf = (text: string): Seg[] | undefined => {
  const segs: Seg[] = []
  let at = 0
  for (const s of spans(text)) { segs.push({ at, start: s.start, size: s.end - s.start }); at += s.end - s.start }
  return text === '' || (segs.length === 1 && segs[0].start === 0 && segs[0].size === text.length) ? undefined : segs
}

const lines = (text: string, marks?: readonly Mark[]): PMNode[] => text.split('\n').flatMap((line, i) => [...(i > 0 ? [schema.nodes.hard_break.create(null, null, marks)] : []), ...(line ? [schema.text(line, marks)] : [])])
function inline(text: string): { nodes: PMNode[]; segs?: Seg[] } {
  if (!DESK || !text.includes('*')) return { nodes: lines(text) }
  const nodes = spans(text).flatMap(s => lines(text.slice(s.start, s.end), [...(s.bold ? [schema.marks.strong.create()] : []), ...(s.italic ? [schema.marks.em.create()] : [])]))
  return { nodes, segs: segsOf(text) }
}

// One block of the saved text: what it is, and where its words start in it (after the mark before a heading or a quotation).
function block(text: string): { node: PMNode; lead: number; segs?: Seg[] } {
  if (BREAK_LINE.test(text)) return { node: schema.nodes.scene_break.create(), lead: 0 }
  const m = /^(#{1,6}[ \t]+|>[ \t]?)/.exec(text)
  const style: ParagraphStyle = !m ? 'body' : m[1].startsWith('#') ? 'heading' : 'quote'
  const lead = m?.[1].length ?? 0, { nodes, segs } = inline(text.slice(lead))
  return { node: schema.nodes.paragraph.create({ style }, nodes), lead, segs }
}

// A block's place: where it is in the editor (`pos`, before it; `size` characters long there), and which characters of the saved text are its words (from
// `start` to `end`; with markup among them, `segs` says which are which).
interface Place { pos: number; start: number; size: number; end: number; atom: boolean; segs?: Seg[] }
export interface Layout { places: Place[]; length: number }

export interface Parsed { doc: PMNode; layout: Layout }
export function parseBody(body: string): Parsed {
  const nodes: PMNode[] = [], at: Array<{ start: number; end: number; segs?: Seg[] }> = []
  let from = 0
  const take = (to: number) => {
    const raw = body.slice(from, to), text = raw.trim()
    if (!text) return
    const { node, lead, segs } = block(text)
    const start = from + raw.length - raw.trimStart().length + lead
    nodes.push(node)
    at.push({ start, end: node.type === schema.nodes.scene_break ? start + BREAK.length : start + text.length - lead, segs: segs?.map(s => ({ ...s, start: s.start + start })) })
  }
  GAP.lastIndex = 0
  for (let m = GAP.exec(body); m; m = GAP.exec(body)) { take(m.index); from = m.index + m[0].length }
  take(body.length)
  if (nodes.length === 0) { nodes.push(schema.nodes.paragraph.create()); at.push({ start: 0, end: 0 }) }
  const doc = schema.nodes.doc.create(null, Fragment.from(nodes))
  const places: Place[] = []
  doc.forEach((node, pos, i) => { const atom = node.type === schema.nodes.scene_break; places.push({ pos, ...at[i], size: atom ? BREAK.length : node.content.size, atom }) })
  return { doc, layout: { places, length: body.length } }
}

// A paragraph's words as they are saved. (Kept by paragraph: one that is not typed in is the same one from keystroke to keystroke.)
const written = new WeakMap<PMNode, { text: string; segs?: Seg[] }>()
function wordsIn(node: PMNode): { text: string; segs?: Seg[] } {
  if (!DESK) return { text: node.textContent }
  const had = written.get(node)
  if (had) return had
  const list: Run[] = []
  node.forEach(child => {
    const bold = !!schema.marks.strong.isInSet(child.marks), italic = !!schema.marks.em.isInSet(child.marks), text = child.isText ? child.text ?? '' : '\n'
    const last = list[list.length - 1]
    if (last && last.bold === bold && last.italic === italic) last.text += text
    else list.push({ text, bold, italic })
  })
  const text = markup(list), out = { text, segs: text.includes('*') ? segsOf(text) : undefined }
  written.set(node, out)
  return out
}
const wordsOf = (node: PMNode): string => (node.type === schema.nodes.scene_break ? BREAK : PREFIX[node.attrs.style as ParagraphStyle] + wordsIn(node).text)
export function bodyOf(doc: PMNode): string {
  const out: string[] = []
  doc.forEach(node => { out.push(wordsOf(node)) })
  return out.join('\n\n').trimEnd()
}
// Where the blocks of the editor's text are in what it is saved as.
export function layoutOf(doc: PMNode): Layout {
  const places: Place[] = []
  let at = 0
  doc.forEach((node, pos, i) => {
    if (i > 0) at += 2
    if (node.type === schema.nodes.scene_break) { places.push({ pos, start: at, size: BREAK.length, end: at + BREAK.length, atom: true }); at += BREAK.length; return }
    const start = at + PREFIX[node.attrs.style as ParagraphStyle].length, { text, segs } = wordsIn(node)
    places.push({ pos, start, size: node.content.size, end: start + text.length, atom: false, segs: segs?.map(s => ({ ...s, start: s.start + start })) })
    at = start + text.length
  })
  return { places, length: at }
}

// A character of the saved text as a place in the editor, and back. (Between two paragraphs, the nearer end of the one before or the start of the next; in a
// paragraph's markup, the words on either side of it are at one place in the editor.)
export function posOf(layout: Layout, offset: number, side: 'start' | 'end' = 'start'): number {
  const { places } = layout
  let i = places.findIndex(p => offset <= p.end)
  if (i < 0) i = places.length - 1
  const p = places[i]
  if (side === 'start' && offset === p.end && p.size > 0 && places[i + 1]?.start === offset) return places[i + 1].pos + 1
  if (p.atom) return p.pos + (offset > p.start ? 1 : 0)
  if (!p.segs) return p.pos + 1 + Math.max(0, Math.min(p.size, offset - p.start))
  let at = 0
  for (const s of p.segs) { if (s.start > offset) break; at = s.at + Math.min(s.size, offset - s.start) }
  return p.pos + 1 + at
}
// (`side`: where markup lies at the place, the start of the words after it, or the end of those before it: what a selection's two ends are.)
export function offsetOf(layout: Layout, pos: number, side: 'start' | 'end' = 'start'): number {
  const { places } = layout
  for (let i = places.length - 1; i >= 0; i -= 1) {
    const p = places[i]
    if (pos < p.pos + (p.atom ? 0 : 1) && i > 0) continue
    if (p.atom) return p.start + (pos > p.pos ? p.size : 0)
    const at = Math.max(0, Math.min(p.size, pos - p.pos - 1)), segs = p.segs
    if (!segs) return p.start + at
    if (side === 'end') { for (const s of segs) if (at <= s.at + s.size) return s.start + Math.max(0, at - s.at) }
    else for (let k = segs.length - 1; k >= 0; k -= 1) if (segs[k].at <= at) return segs[k].start + Math.min(segs[k].size, at - segs[k].at)
    return segs.length ? segs[0].start : p.start
  }
  return 0
}

// Plain text that is pasted: paragraphs parted by blank lines, or a paragraph for each line when it has none.
export function pastedBlocks(text: string): PMNode[] {
  const clean = text.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ')
  const parts = /\n\s*\n/.test(clean) ? clean.split(/\n\s*\n/) : clean.split('\n')
  return parts.map(p => p.trim()).filter(Boolean).map(p => block(p).node)
}

// A text's paragraphs as they are shown where there is no editor: each its style and its runs of words (null: a scene break).
export function shownBlocks(body: string): Array<{ style: string; runs: Run[] } | null> {
  const out: Array<{ style: string; runs: Run[] } | null> = []
  parseBody(body).doc.forEach(node => {
    if (node.type === schema.nodes.scene_break) { out.push(null); return }
    const list: Run[] = []
    node.forEach(child => list.push({ text: child.isText ? child.text ?? '' : '\n', bold: DESK && !!schema.marks.strong.isInSet(child.marks), italic: DESK && !!schema.marks.em.isInSet(child.marks) }))
    out.push({ style: node.attrs.style as string, runs: list })
  })
  return out
}
