// Make chapters (the four consoles, R5): the project's free draft, written before there was any outline, split at its headings into chapters. A
// heading is a line that starts with one to six #s and a space ("# The orchard keeper"); its text is the chapter's title and what follows it, up
// to the next heading, the chapter's free draft. Text before the first heading is a chapter of its own, untitled. Blank parts are left out.

export interface ChapterPart { title: string; body: string }

const HEADING = /^#{1,6}\s+(.*?)\s*#*\s*$/

export function splitAtHeadings(text: string): ChapterPart[] {
  const parts: ChapterPart[] = []
  let title: string | null = null
  let lines: string[] = []
  const flush = () => {
    const body = lines.join('\n').replace(/^\s*\n/, '').trimEnd()
    if (title !== null || body.trim() !== '') parts.push({ title: title ?? '', body })
    lines = []
  }
  for (const line of text.split('\n')) {
    const m = HEADING.exec(line)
    if (m) {
      flush()
      title = m[1]
    } else {
      lines.push(line)
    }
  }
  flush()
  return parts.filter(p => p.title.trim() !== '' || p.body.trim() !== '')
}

// Whether the text has a heading to split at.
export const hasHeadings = (text: string): boolean => text.split('\n').some(line => HEADING.test(line))
