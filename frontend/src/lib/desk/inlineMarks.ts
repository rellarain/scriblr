// Bold and italic in a draft's plain text (the Writer as a desk, D1 and D4): `*italic*`, `**bold**`, `***both***`, and `\*` for an asterisk itself.
// The backend reads them the same way (backend/app/storage/inline_marks.py, with the same cases in its tests). The desk's editor writes them
// (bookcase/draft/editor/text.ts); with the desk off, texts are shown as they are.
//
// The rule, so that a stray asterisk stays an asterisk. A run of one, two or three asterisks is a switch: one is italic, two bold, three both.
// It turns a style on when what follows it is not a space, and off when the style is on and what comes before it is not a space; each style is
// read on its own, so bold may start inside italic and end after it. A switch that can do neither is text, a run of four or more is text, and a
// style turned on and never off in its paragraph is not a style: its asterisks are text. A line that is only `***` is a scene break and never
// reaches here.

export interface Run { text: string; bold: boolean; italic: boolean }
// Characters [start, end) of a paragraph that are its words (everything else is markup), and how they are set.
export interface Span { start: number; end: number; bold: boolean; italic: boolean }

type Style = 'bold' | 'italic'
interface Part { start: number; end: number; kind: 'text' | 'on' | 'off'; style?: Style }

const isSpace = (ch: string) => /\s/.test(ch)
const STYLES: Record<number, Style[]> = { 1: ['italic'], 2: ['bold'], 3: ['bold', 'italic'] }
const WIDTH: Record<Style, number> = { bold: 2, italic: 1 }
// Within one run: what turns off comes first, what turns on last (next to the words it starts), what is text between them.
const ROLE = { off: 0, text: 1, on: 2 }

// The paragraph's words, in order, each piece with its place in the paragraph.
export function spans(text: string): Span[] {
  const parts: Part[] = []
  const on: Record<Style, number> = { bold: -1, italic: -1 } // the part that turned it on (none: it is off)
  let i = 0, from = 0
  const words = (to: number) => { if (to > from) parts.push({ start: from, end: to, kind: 'text' }) }
  while (i < text.length) {
    const ch = text[i]
    if (ch === '\\' && text[i + 1] === '*') { words(i); parts.push({ start: i + 1, end: i + 2, kind: 'text' }); i += 2; from = i; continue }
    if (ch !== '*') { i += 1; continue }
    let j = i
    while (text[j] === '*') j += 1
    words(i)
    if (j - i > 3) parts.push({ start: i, end: j, kind: 'text' })
    else {
      const canClose = i > 0 && !isSpace(text[i - 1]), canOpen = j < text.length && !isSpace(text[j])
      const made = STYLES[j - i].map(style => ({ style, kind: (on[style] >= 0 && canClose ? 'off' : on[style] < 0 && canOpen ? 'on' : 'text') as Part['kind'] }))
      // (Italic is the outer one of three: first when both start, last when both end.)
      made.sort((a, b) => ROLE[a.kind] - ROLE[b.kind] || (a.kind === 'on' ? WIDTH[a.style] - WIDTH[b.style] : WIDTH[b.style] - WIDTH[a.style]))
      let at = i
      for (const m of made) {
        if (m.kind === 'on') on[m.style] = parts.length
        else if (m.kind === 'off') on[m.style] = -1
        parts.push({ start: at, end: at + WIDTH[m.style], kind: m.kind, style: m.style })
        at += WIDTH[m.style]
      }
    }
    i = j
    from = j
  }
  words(text.length)
  for (const style of ['bold', 'italic'] as const) if (on[style] >= 0) parts[on[style]] = { ...parts[on[style]], kind: 'text' }

  const out: Span[] = []
  const now = { bold: false, italic: false }
  for (const p of parts) {
    if (p.kind !== 'text') { now[p.style!] = p.kind === 'on'; continue }
    const last = out[out.length - 1]
    if (last && last.end === p.start && last.bold === now.bold && last.italic === now.italic) last.end = p.end
    else out.push({ start: p.start, end: p.end, ...now })
  }
  return out
}

function join(out: Run[], text: string, bold: boolean, italic: boolean) {
  if (!text) return
  const last = out[out.length - 1]
  if (last && last.bold === bold && last.italic === italic) last.text += text
  else out.push({ text, bold, italic })
}

// A paragraph as runs of text, each bold, italic, both or neither. Markup that does not pair up is given back as text.
export function runs(text: string): Run[] {
  const out: Run[] = []
  for (const s of spans(text)) join(out, text.slice(s.start, s.end), s.bold, s.italic)
  return out
}

// The paragraph's words without its markup, as a reader sees them (for counting words, and for anything that has no styles).
export const plain = (text: string): string => runs(text).map(r => r.text).join('')

const same = (a: readonly Run[], b: readonly Run[]) => a.length === b.length && a.every((r, i) => r.text === b[i].text && r.bold === b[i].bold && r.italic === b[i].italic)

// The other way: runs written as a paragraph that reads back as them. The blank space at either end of a styled run is left unstyled (a switch
// cannot sit against a space); an asterisk of the words themselves is written as it is where that reads back right, and as `\*` where it would
// be taken for a switch.
export function markup(list: readonly Run[]): string {
  const want: Run[] = []
  for (const r of list) {
    if (!r.bold && !r.italic) { join(want, r.text, false, false); continue }
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(r.text)!
    join(want, m[1], false, false)
    join(want, m[2], r.bold, r.italic)
    join(want, m[3], false, false)
  }
  if (want.every(r => !r.bold && !r.italic)) {
    const text = want.map(r => r.text).join('')
    if (!text.includes('*')) return text
  }
  // `said`: which of the words' own asterisks are said outright: none, those that touch a word (one with a space on both sides can be no switch), or all.
  const write = (said: 'none' | 'touching' | 'all', styled: boolean) => {
    let out = '', bold = false, italic = false
    for (const r of want) {
      const b = styled && r.bold, i = styled && r.italic
      const text = said === 'none' ? r.text : r.text.replace(/\*/g, (star, k: number) => (said === 'touching' && isSpace(r.text[k - 1] ?? 'x') && isSpace(r.text[k + 1] ?? 'x') ? star : '\\*'))
      out += '*'.repeat((b !== bold ? 2 : 0) + (i !== italic ? 1 : 0)) + text
      bold = b
      italic = i
    }
    return out + '*'.repeat((bold ? 2 : 0) + (italic ? 1 : 0))
  }
  for (const said of ['none', 'touching', 'all'] as const) { const text = write(said, true); if (same(runs(text), want)) return text }
  // (Only where a styled run ends in a backslash, which would read as part of the switch after it: the words are kept, not the styles.)
  return write('all', false)
}
