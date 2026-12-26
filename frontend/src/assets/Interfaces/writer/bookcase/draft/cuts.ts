// Where a written text may be cut into rows: at the start of any of its paragraphs. A paragraph that is a heading (a line starting with #) names the part it
// starts, and a scene break (three stars) only parts what is around it: both are suggested.

export interface TextParagraph { start: number; end: number; text: string }
export interface TextPart { start: number; end: number; title: string }

const HEADING = /^#{1,6}\s+(.*?)\s*#*\s*$/
const BREAK = /^\s*(?:\*\s*){3,}$|^\s*#\s*$/

export function paragraphsOf(body: string): TextParagraph[] {
  const out: TextParagraph[] = []
  const gap = /\n\s*\n/g
  let from = 0
  const take = (to: number) => {
    const raw = body.slice(from, to), text = raw.trim()
    if (text) { const start = from + raw.length - raw.trimStart().length; out.push({ start, end: start + text.length, text }) }
  }
  for (let m = gap.exec(body); m; m = gap.exec(body)) { take(m.index); from = m.index + m[0].length }
  take(body.length)
  return out
}
export const isBreak = (text: string): boolean => BREAK.test(text)
export const headingOf = (text: string): string | null => { const line = text.split('\n')[0]; const m = HEADING.exec(line); return m && m[1] ? m[1] : null }

// The paragraphs (by number) a cut is suggested at: each heading, and what follows each scene break.
export function suggestedCuts(body: string): number[] {
  const list = paragraphsOf(body)
  return list.flatMap((p, i) => (i > 0 && (headingOf(p.text) !== null || isBreak(list[i - 1].text)) ? [i] : []))
}

// The cuts at headings alone (a text brought in is cut into chapters at them); with no heading in it, what is suggested anyway.
export function headingCuts(body: string): number[] {
  const at = paragraphsOf(body).flatMap((p, i) => (i > 0 && headingOf(p.text) !== null ? [i] : []))
  return at.length ? at : suggestedCuts(body)
}

// The parts a text falls into, cut before the paragraphs named. A part that starts with a heading is named by it and starts after it; the scene break a cut was
// made at is left out. Every other word is in exactly one part.
export function partsOf(body: string, cuts: Iterable<number>): TextPart[] {
  const list = paragraphsOf(body)
  if (list.length === 0) return []
  const at = [0, ...[...new Set(cuts)].filter(i => i > 0 && i < list.length).sort((a, b) => a - b)]
  return at.map((first, k) => {
    const next = at[k + 1] ?? list.length
    const title = headingOf(list[first].text)
    const alone = title !== null && !list[first].text.includes('\n')
    const start = title !== null ? (alone ? list[first + 1]?.start ?? list[first].end : list[first].start + list[first].text.indexOf('\n') + 1) : list[first].start
    let last = next - 1
    if (k < at.length - 1 && last > first && isBreak(list[last].text)) last -= 1
    const end = Math.max(list[last].end, start)
    return { start: alone && first + 1 >= next ? end : start, end, title: title ?? '' }
  })
}
