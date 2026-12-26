// A text brought in from elsewhere (the Writer as a desk, D10: the bookcase's Bring in a text): pasted, or read from a plain text file. It is made
// ready for the splitter (bookcase/draft/cuts.ts), which suggests a cut at each heading and after each scene break: paragraphs are parted by a
// blank line, a line that names a chapter becomes a heading (`# `), and a line of stars, dashes or the like becomes a scene break (`***`). Nothing
// is cut here: the writer sees the cuts in the splitter and changes them there.

export interface BroughtIn {
  text: string
  // The headings a chapter would start at, the scene breaks, and the words.
  chapters: number
  breaks: number
  words: number
}

// "Chapter 12", "CHAPTER ONE: The Road", "Part Two", "Prologue", "Epilogue": a short line with no sentence in it.
const NAMED = /^(?:chapter|part|book|prologue|epilogue|interlude|foreword|preface|afterword)\b[^.!?]{0,80}$/i
// A number alone: "12", "12.", "XIV".
const NUMBER = /^(?:\d{1,3}|[IVXLC]{1,7})\.?$/
const HEADING = /^#{1,6}\s+(.*?)\s*#*\s*$/
const BREAK = /^(?:[*~\-\u2013\u2014\u2022\u00b7_=]\s*){3,}$|^#$|^\u2042$|^\*$/

const isChapter = (line: string): boolean => NAMED.test(line) || NUMBER.test(line)

// Lines broken at a margin (a text file wrapped at 70 or so): most lines that are not a paragraph's last are about as long as each other.
function wrapped(paragraphs: string[][]): boolean {
  const inner = paragraphs.flatMap(lines => lines.slice(0, -1)).map(l => l.length)
  return inner.length >= 5 && inner.filter(n => n >= 40 && n <= 90).length >= inner.length * 0.8
}

export function bringIn(raw: string): BroughtIn {
  const lines = raw.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/\s+$/, '').replace(/^[ \t]+/, ''))
  // Paragraphs as the text has them: parted by blank lines; with none (or hardly any), every line is a paragraph.
  const blocks: string[][] = []
  let now: string[] = []
  for (const line of lines) { if (line) now.push(line); else if (now.length) { blocks.push(now); now = [] } }
  if (now.length) blocks.push(now)
  const filled = lines.filter(Boolean).length
  const byLine = blocks.length < filled * 0.2 || (blocks.length <= 2 && filled > 4)
  const parts = byLine ? lines.filter(Boolean).map(l => [l]) : blocks
  const unwrap = !byLine && wrapped(parts)

  const out: string[] = []
  let chapters = 0, breaks = 0
  const say = (line: string): boolean => {
    const heading = HEADING.exec(line)
    if (heading && heading[1]) { out.push(`# ${heading[1]}`); chapters += 1; return true }
    if (BREAK.test(line)) { out.push('***'); breaks += 1; return true }
    if (isChapter(line)) { out.push(`# ${line.replace(/[.:]$/, '')}`); chapters += 1; return true }
    return false
  }
  for (const part of parts) {
    // A heading or a break may sit straight on top of its text, with no blank line between.
    let from = 0
    while (from < part.length && say(part[from])) from += 1
    const rest = part.slice(from)
    if (!rest.length) continue
    // (Lines all short are verse or an address: they stay as they are.)
    out.push(unwrap && rest.some(l => l.length >= 40) ? rest.join(' ') : rest.join('\n'))
  }
  const text = out.join('\n\n')
  // (A heading is a chapter's name, not words of the text.)
  const words = text.replace(/^# .*$|^\*\*\*$/gm, '').split(/\s+/).filter(Boolean).length
  return { text, chapters, breaks, words }
}

// A file's name as a title: without its ending, its dashes and underscores as spaces.
export const titleOfFile = (name: string): string => name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()

// What can be read as plain text.
export const TEXT_FILES = '.txt,.md,.markdown,.text,text/plain,text/markdown'
// The most that is taken at once (a long novel is about 1,000,000 characters).
export const BRING_MAX = 3_000_000
