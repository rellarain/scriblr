import type { BookMatter, PageSetup, PageSize, RunningHead } from '../../api/types'

// The pages of the desk's Read view (the Writer as a desk, D9): what a page is for each look, how many of them fit the room, which are on show, and
// what stands at the head and the foot of each. Sizes are CSS pixels, 96 to the inch. The text itself is laid into the pages by the browser (one
// column to a page); this is the geometry around it.

export type ReadLook = 'book' | 'manuscript' | 'ereader'
export const READ_LOOKS: ReadonlyArray<{ key: ReadLook; label: string; hint: string }> = [
  { key: 'book', label: 'Book', hint: 'The page as it is set up: its size, its margins, how a chapter opens.' },
  { key: 'manuscript', label: 'Manuscript', hint: 'A typed manuscript: a letter page, double spaced.' },
  { key: 'ereader', label: 'E-reader', hint: 'A narrow screen, as an e-reader shows it.' },
]

const INCH = 96
export const PAGE_INCHES: Record<PageSize, readonly [number, number]> = {
  '5x8': [5, 8], '5.25x8': [5.25, 8], '5.5x8.5': [5.5, 8.5], '6x9': [6, 9], a5: [5.83, 8.27], a4: [8.27, 11.69], letter: [8.5, 11],
}
export const PAGE_NAME: Record<PageSize, string> = {
  '5x8': '5 \u00d7 8 in', '5.25x8': '5.25 \u00d7 8 in', '5.5x8.5': '5.5 \u00d7 8.5 in', '6x9': '6 \u00d7 9 in', a5: 'A5', a4: 'A4', letter: 'US Letter',
}
export const DEFAULT_PAGE: PageSetup = {
  size: '5.5x8.5', marginInside: null, marginOutside: null, marginTop: null, marginBottom: null,
  chapterNewPage: true, chapterSink: 'third', chapterHead: 'number-title', dropCap: false, runningLeft: 'author', runningRight: 'title', pageNumber: 'foot-centre',
}
export const DEFAULT_MATTER: BookMatter = { titlePage: false, copyright: false, copyrightText: '', dedication: false, dedicationText: '', contents: false, about: false, aboutText: '' }
export const pageOf = (page: PageSetup | null | undefined): PageSetup => ({ ...DEFAULT_PAGE, ...(page ?? {}) })
export const matterOf = (matter: BookMatter | null | undefined): BookMatter => ({ ...DEFAULT_MATTER, ...(matter ?? {}) })

// The margins a size gives when none is said, in inches: a trade page has more at the spine than at the edge; a sheet of paper an inch all round.
export function marginsOf(page: PageSetup): { inside: number; outside: number; top: number; bottom: number } {
  const sheet = page.size === 'a4' || page.size === 'letter'
  const given = sheet ? { inside: 1, outside: 1, top: 1, bottom: 1 } : { inside: 0.8, outside: 0.6, top: 0.7, bottom: 0.8 }
  return { inside: page.marginInside ?? given.inside, outside: page.marginOutside ?? given.outside, top: page.marginTop ?? given.top, bottom: page.marginBottom ?? given.bottom }
}

// A page: its size, the margins round its text, and whether it is a page of a book (with a spine, running heads and numbers as set up).
export interface Leaf { width: number; height: number; inside: number; outside: number; top: number; bottom: number; bound: boolean }
export function leafOf(look: ReadLook, setup: PageSetup | null | undefined): Leaf {
  const px = (inches: number) => Math.round(inches * INCH)
  if (look === 'manuscript') return { width: px(8.5), height: px(11), inside: px(1), outside: px(1), top: px(1), bottom: px(1), bound: false }
  if (look === 'ereader') return { width: px(4.4), height: px(6.4), inside: px(0.35), outside: px(0.35), top: px(0.4), bottom: px(0.45), bound: false }
  const page = pageOf(setup), [w, h] = PAGE_INCHES[page.size], m = marginsOf(page)
  return { width: px(w), height: px(h), inside: px(m.inside), outside: px(m.outside), top: px(m.top), bottom: px(m.bottom), bound: true }
}
export const textWidth = (leaf: Leaf) => leaf.width - leaf.inside - leaf.outside
export const textHeight = (leaf: Leaf) => leaf.height - leaf.top - leaf.bottom

// ---- the strip: every page side by side, the text one column to a page
// A right-hand page (the first, and every other one after it) has its spine at the left; a left-hand page at the right. The columns of the text
// are evenly spaced, so the pages are placed around them.
const PAIR_GAP = 16
export const isRight = (index: number): boolean => index % 2 === 0
const offsetOf = (leaf: Leaf, index: number) => (isRight(index) ? leaf.inside : leaf.outside)
// From one column of text to the next.
export const stepOf = (leaf: Leaf): number => leaf.width + PAIR_GAP + Math.max(0, leaf.inside - leaf.outside)
// Where the text's first column is in the strip, and where a page is.
export const flowLeft = (leaf: Leaf): number => stepOf(leaf) + leaf.inside
export const leafLeft = (leaf: Leaf, index: number): number => flowLeft(leaf) + index * stepOf(leaf) - offsetOf(leaf, index)

// The pages on show: one, or two as an open book (a left-hand page with the right-hand page after it; the first page is on the right, alone).
export function shownPages(page: number, per: 1 | 2, total: number): number[] {
  const at = Math.max(0, Math.min(total - 1, page))
  if (per === 1) return [at]
  const left = isRight(at) ? at - 1 : at
  return [left, left + 1].filter(i => i >= 0 && i < total)
}
// The part of the strip on show.
export function windowOf(leaf: Leaf, page: number, per: 1 | 2, total: number): { left: number; width: number } {
  const at = Math.max(0, Math.min(Math.max(0, total - 1), page))
  if (per === 1) return { left: leafLeft(leaf, at), width: leaf.width }
  const first = isRight(at) ? at - 1 : at
  const left = leafLeft(leaf, first)
  return { left, width: leafLeft(leaf, first + 1) + leaf.width - left }
}
// The page a turn goes to: forward or back by what is on show.
export function turned(page: number, per: 1 | 2, by: 1 | -1, total: number): number {
  const shown = shownPages(page, per, total)
  const to = by > 0 ? shown[shown.length - 1] + 1 : shown[0] - 1
  return Math.max(0, Math.min(total - 1, to))
}

// How the pages fit the room: two side by side when both stay readable, else one; never larger than life. A page too tall for the room is shown
// at the width it fits, and scrolls.
export function fitOf(room: { width: number; height: number }, leaf: Leaf): { per: 1 | 2; scale: number; scrolls: boolean } {
  if (room.width <= 0 || room.height <= 0) return { per: 1, scale: 1, scrolls: false }
  const two = windowOf(leaf, 1, 2, 3).width
  const both = Math.min(room.width / two, room.height / leaf.height)
  if (both >= 0.8) return { per: 2, scale: Math.min(1, both), scrolls: false }
  const one = Math.min(room.width / leaf.width, room.height / leaf.height)
  if (one >= 0.72) return { per: 1, scale: Math.min(1, one), scrolls: false }
  return { per: 1, scale: Math.max(0.5, Math.min(1, room.width / leaf.width)), scrolls: true }
}

// ---- what stands on a page
export interface PageFacts { author: string; title: string; chapter: string }
export function runningHead(which: RunningHead, facts: PageFacts): string {
  return which === 'author' ? facts.author : which === 'title' ? facts.title : which === 'chapter' ? facts.chapter : ''
}
// A page's number: the first page of the text is page 1; the pages before it (the title page, the contents) have none.
export const pageNumber = (index: number, firstOfText: number): number | null => (index >= firstOfText ? index - firstOfText + 1 : null)
// What is at the head and the foot of a page of a book. A page a chapter opens on has no running head.
export function pageFurniture(index: number, setup: PageSetup, facts: PageFacts, firstOfText: number, opens: boolean): { head: string; headNumber: string; foot: string; footAt: 'centre' | 'outside' } {
  const n = pageNumber(index, firstOfText), number = n === null ? '' : String(n)
  const head = n === null || opens ? '' : runningHead(isRight(index) ? setup.runningRight : setup.runningLeft, facts)
  return {
    head, headNumber: setup.pageNumber === 'head-outside' && !opens ? number : '',
    foot: setup.pageNumber === 'foot-centre' || setup.pageNumber === 'foot-outside' || (setup.pageNumber === 'head-outside' && opens) ? number : '',
    footAt: setup.pageNumber === 'foot-outside' ? 'outside' : 'centre',
  }
}
