// Bold and italic in a draft's plain text (the Writer as a desk, D1): `*italic*`, `**bold**`, `***both***`, and `\*` for an asterisk itself.
// The backend reads them the same way (backend/app/storage/inline_marks.py, with the same cases in its tests). Nothing writes them until the desk's
// editor does (D4): today's texts are shown as they are.
//
// The rule, so that a stray asterisk stays an asterisk: a run of one to three asterisks opens a style when what follows it is not a space, and closes
// one when what comes before it is not a space; a style opened and never closed in its paragraph is not a style, and its asterisks are text.
// A line that is only `***` is a scene break and never reaches here.

export interface Run { text: string; bold: boolean; italic: boolean }

type Token = { kind: 'text' | 'stars'; value: string }
type Piece = { kind: 'text'; value: string } | { kind: 'open' | 'close'; size: number }

// The paragraph as words and runs of asterisks; an escaped asterisk is a word.
function tokens(text: string): Token[] {
  const out: Token[] = []
  let buf = ''
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (ch === '\\' && text[i + 1] === '*') { buf += '*'; i += 2; continue }
    if (ch !== '*') { buf += ch; i += 1; continue }
    let j = i
    while (j < text.length && text[j] === '*') j += 1
    if (buf) { out.push({ kind: 'text', value: buf }); buf = '' }
    out.push({ kind: 'stars', value: text.slice(i, j) })
    i = j
  }
  if (buf) out.push({ kind: 'text', value: buf })
  return out
}

const isSpace = (ch: string) => /\s/.test(ch)

function add(out: Run[], text: string, open: number[]) {
  if (!text) return
  const bold = open.includes(2), italic = open.includes(1)
  const last = out[out.length - 1]
  if (last && last.bold === bold && last.italic === italic) last.text += text
  else out.push({ text, bold, italic })
}

// A paragraph as runs of text, each bold, italic, both or neither. Markup that does not pair up is given back as text.
export function runs(text: string): Run[] {
  const toks = tokens(text)
  const pieces: Piece[] = []
  const stack: number[] = [] // indexes into pieces of the openers not yet closed
  toks.forEach((tok, n) => {
    if (tok.kind === 'text') { pieces.push({ kind: 'text', value: tok.value }); return }
    const before = n > 0 ? toks[n - 1].value.slice(-1) : ' '
    const after = n + 1 < toks.length ? toks[n + 1].value[0] : ' '
    const canClose = !isSpace(before), canOpen = !isSpace(after)
    let left = tok.value.length
    if (left > 3) { pieces.push({ kind: 'text', value: tok.value }); return }
    while (left && canClose && stack.length) {
      const opener = pieces[stack[stack.length - 1]]
      if (opener.kind !== 'open' || opener.size > left) break
      stack.pop()
      pieces.push({ kind: 'close', size: opener.size })
      left -= opener.size
    }
    while (left && canOpen) {
      const size = left >= 2 ? 2 : 1
      stack.push(pieces.length)
      pieces.push({ kind: 'open', size })
      left -= size
    }
    if (left) pieces.push({ kind: 'text', value: '*'.repeat(left) })
  })
  for (const index of stack) { // opened and never closed: its asterisks are text
    const opener = pieces[index]
    if (opener.kind === 'open') pieces[index] = { kind: 'text', value: '*'.repeat(opener.size) }
  }
  // A closer whose opener became text is text too: walk again, keeping only pairs.
  const out: Run[] = []
  const open: number[] = []
  for (const piece of pieces) {
    if (piece.kind === 'open') open.push(piece.size)
    else if (piece.kind === 'text') add(out, piece.value, open)
    else if (open.length && open[open.length - 1] === piece.size) open.pop()
    else add(out, '*'.repeat(piece.size), open)
  }
  return out
}

// The paragraph's words without its markup, as a reader sees them (for counting words, and for anything that has no styles).
export const plain = (text: string): string => runs(text).map(r => r.text).join('')
