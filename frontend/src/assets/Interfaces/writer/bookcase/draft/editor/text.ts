import { Fragment, Schema, type Node as PMNode } from 'prosemirror-model'

// The Draft's text as the editor has it, and as it is saved: plain text, its paragraphs parted by blank lines. A paragraph can be a heading ("# " before it) or a
// quotation ("> "), and three stars on a line of their own are a scene break; nothing in the text is bold, slanted or a link. A mark on the text (a pin, a note, a
// flag) is kept by characters of the saved text, so a place in one is found exactly in the other.

export type ParagraphStyle = 'body' | 'quote' | 'heading'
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
})

const PREFIX: Record<ParagraphStyle, string> = { body: '', quote: '> ', heading: '# ' }
export const BREAK = '***'
const BREAK_LINE = /^(?:\*\s*){3,}$/
const GAP = /\n\s*\n/g

const inline = (text: string): PMNode[] => text.split('\n').flatMap((line, i) => [...(i > 0 ? [schema.nodes.hard_break.create()] : []), ...(line ? [schema.text(line)] : [])])
const paragraph = (style: ParagraphStyle, text: string): PMNode => schema.nodes.paragraph.create({ style }, inline(text))

// One block of the saved text: what it is, and where its words start in it (after the mark before a heading or a quotation).
function block(text: string): { node: PMNode; lead: number } {
  if (BREAK_LINE.test(text)) return { node: schema.nodes.scene_break.create(), lead: 0 }
  const m = /^(#{1,6}[ \t]+|>[ \t]?)/.exec(text)
  const style: ParagraphStyle = !m ? 'body' : m[1].startsWith('#') ? 'heading' : 'quote'
  return { node: paragraph(style, text.slice(m?.[1].length ?? 0)), lead: m?.[1].length ?? 0 }
}

// A block's place: where it is in the editor (`pos`, before it), and which characters of the saved text are its words (from `start`, `size` of them).
interface Place { pos: number; start: number; size: number; atom: boolean }
export interface Layout { places: Place[]; length: number }

export interface Parsed { doc: PMNode; layout: Layout }
export function parseBody(body: string): Parsed {
  const nodes: PMNode[] = [], starts: number[] = []
  let from = 0
  const take = (to: number) => {
    const raw = body.slice(from, to), text = raw.trim()
    if (!text) return
    const { node, lead } = block(text)
    nodes.push(node)
    starts.push(from + raw.length - raw.trimStart().length + lead)
  }
  GAP.lastIndex = 0
  for (let m = GAP.exec(body); m; m = GAP.exec(body)) { take(m.index); from = m.index + m[0].length }
  take(body.length)
  if (nodes.length === 0) { nodes.push(schema.nodes.paragraph.create()); starts.push(0) }
  const doc = schema.nodes.doc.create(null, Fragment.from(nodes))
  return { doc, layout: placesOf(doc, starts, body.length) }
}
function placesOf(doc: PMNode, starts: number[], length: number): Layout {
  const places: Place[] = []
  doc.forEach((node, pos, i) => { const atom = node.type === schema.nodes.scene_break; places.push({ pos, start: starts[i], size: atom ? BREAK.length : node.content.size, atom }) })
  return { places, length }
}

const wordsOf = (node: PMNode): string => (node.type === schema.nodes.scene_break ? BREAK : PREFIX[node.attrs.style as ParagraphStyle] + node.textContent)
export function bodyOf(doc: PMNode): string {
  const out: string[] = []
  doc.forEach(node => { out.push(wordsOf(node)) })
  return out.join('\n\n').trimEnd()
}
// Where the blocks of the editor's text are in what it is saved as.
export function layoutOf(doc: PMNode): Layout {
  const starts: number[] = []
  let at = 0
  doc.forEach((node, _pos, i) => {
    if (i > 0) at += 2
    const text = wordsOf(node)
    starts.push(at + (node.type === schema.nodes.scene_break ? 0 : PREFIX[node.attrs.style as ParagraphStyle].length))
    at += text.length
  })
  return placesOf(doc, starts, at)
}

// A character of the saved text as a place in the editor, and back. (Between two paragraphs, the nearer end of the one before or the start of the next.)
export function posOf(layout: Layout, offset: number, side: 'start' | 'end' = 'start'): number {
  const { places } = layout
  let i = places.findIndex(p => offset <= p.start + p.size)
  if (i < 0) i = places.length - 1
  const p = places[i]
  if (side === 'start' && offset === p.start + p.size && p.size > 0 && places[i + 1]?.start === offset) return places[i + 1].pos + 1
  if (p.atom) return p.pos + (offset > p.start ? 1 : 0)
  return p.pos + 1 + Math.max(0, Math.min(p.size, offset - p.start))
}
export function offsetOf(layout: Layout, pos: number): number {
  const { places } = layout
  for (let i = places.length - 1; i >= 0; i -= 1) {
    const p = places[i]
    if (pos >= p.pos + (p.atom ? 0 : 1) || i === 0) return p.start + (p.atom ? (pos > p.pos ? p.size : 0) : Math.max(0, Math.min(p.size, pos - p.pos - 1)))
  }
  return 0
}

// Plain text that is pasted: paragraphs parted by blank lines, or a paragraph for each line when it has none.
export function pastedBlocks(text: string): PMNode[] {
  const clean = text.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ')
  const parts = /\n\s*\n/.test(clean) ? clean.split(/\n\s*\n/) : clean.split('\n')
  return parts.map(p => p.trim()).filter(Boolean).map(p => block(p).node)
}
