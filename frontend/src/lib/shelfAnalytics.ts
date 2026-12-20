// The Shelf level's Analytics (the WUI levels redesign, SL2; wui-v1.md, The Shelf level's consoles): the project, or one of its books, read four
// ways. Progress: each book's words against its goal, its outline filled, its plotlines with plotpoints in it, those plotlines' plotpoints placed,
// and its chapters revised. Complexity: what the project holds, how many plotlines run through each chapter, and the plotlines quiet the longest.
// Balance: each plotline's share of each chapter's plotpoints. Pace: the words of each of the last weeks, the words of a sitting, the sittings of
// a week, and when each book would be done. Pure functions of the outline, the plot, the word counts, the revisions and the activity.

import type { OutlineNode, PlotNode } from '../api/types'
import type { DayTotals } from './facets'
import { addDays, daysBetween } from './projection'
import { PACE_WEEKS, paceAmount, rangePhrase, spanFor, usualPace, weeklyTotals, type Pace } from './bookGoals'

const OUTLINE_TARGETS = new Set(['chapter', 'act', 'scene', 'moment'])

function childIndex<T extends { id: string; parentId: string | null; order: number }>(nodes: T[]): Map<string | null, T[]> {
  const map = new Map<string | null, T[]>()
  for (const n of nodes) map.set(n.parentId, [...(map.get(n.parentId) ?? []), n])
  for (const list of map.values()) list.sort((a, b) => a.order - b.order)
  return map
}

function under<T extends { id: string; parentId: string | null; order: number }>(index: Map<string | null, T[]>, id: string | null): T[] {
  const out: T[] = []
  const walk = (parent: string | null) => { for (const c of index.get(parent) ?? []) { out.push(c); walk(c.id) } }
  walk(id)
  return out
}

// ---- the outline: books and chapters in order ----

export interface ScopeBook { id: string; title: string; node: OutlineNode; chapters: OutlineNode[] }
export interface ScopeChapter { id: string; bookId: string; n: number } // n: its number in the scope, from 1

export function booksWithChapters(nodes: OutlineNode[]): ScopeBook[] {
  const index = childIndex(nodes)
  return under(index, null).filter(n => n.kind === 'book').map((book, i) => ({
    id: book.id, title: book.title.trim() || `Book ${i + 1}`, node: book, chapters: under(index, book.id).filter(n => n.kind === 'chapter'),
  }))
}

// The chapters the analytics look at: every book's, one after another (the whole project), or one book's; numbered from 1.
export function scopeChapters(books: ScopeBook[], bookId: string | null): ScopeChapter[] {
  const chosen = bookId ? books.filter(b => b.id === bookId) : books
  return chosen.flatMap(b => b.chapters.map(c => c.id).map(id => ({ id, bookId: b.id }))).map((c, i) => ({ ...c, n: i + 1 }))
}

// Outline node id -> the chapter it is or is in (a chapter, act, scene or moment).
export function chapterOfNodes(nodes: OutlineNode[]): Map<string, string> {
  const byId = new Map(nodes.map(n => [n.id, n]))
  const out = new Map<string, string>()
  for (const n of nodes) {
    if (!OUTLINE_TARGETS.has(n.kind)) continue
    let cur: OutlineNode | undefined = n
    while (cur && cur.kind !== 'chapter') cur = cur.parentId ? byId.get(cur.parentId) : undefined
    if (cur) out.set(n.id, cur.id)
  }
  return out
}

// ---- the plot: plotlines, their plotpoints and where those are placed ----

export interface PlotlineInfo { id: string; title: string; group: string } // group: the category it is in

// Every plotline with the category it is under (the top of its branch).
export function plotlinesOf(plotNodes: PlotNode[]): PlotlineInfo[] {
  const byId = new Map(plotNodes.map(n => [n.id, n]))
  return plotNodes.filter(n => n.kind === 'plotline').map(line => {
    let top: PlotNode = line
    while (top.parentId && byId.get(top.parentId)) top = byId.get(top.parentId) as PlotNode
    return { id: line.id, title: line.title.trim() || 'Untitled plotline', group: top === line ? '' : top.title.trim() }
  })
}

// Plotpoint id -> the plotline it is under (none for a value defined on a category or a subcategory).
export function plotlineOfPoints(plotNodes: PlotNode[]): Map<string, string> {
  const byId = new Map(plotNodes.map(n => [n.id, n]))
  const out = new Map<string, string>()
  for (const p of plotNodes) {
    if (p.kind !== 'plotpoint') continue
    let cur = p.parentId ? byId.get(p.parentId) : undefined
    while (cur && cur.kind !== 'plotline') cur = cur.parentId ? byId.get(cur.parentId) : undefined
    if (cur) out.set(p.id, cur.id)
  }
  return out
}

export interface Placed { pointId: string; plotlineId: string | null; chapterId: string }

// Every placement of a plotpoint on a chapter or inside one, with the chapter (placements on nodes that are gone are left out).
export function placedInChapters(outline: OutlineNode[], plotNodes: PlotNode[]): Placed[] {
  const chapterOf = chapterOfNodes(outline)
  const lineOf = plotlineOfPoints(plotNodes)
  const out: Placed[] = []
  for (const p of plotNodes) {
    if (p.kind !== 'plotpoint') continue
    for (const pl of p.placements ?? []) {
      const chapterId = chapterOf.get(pl.targetId)
      if (chapterId) out.push({ pointId: p.id, plotlineId: lineOf.get(p.id) ?? null, chapterId })
    }
  }
  return out
}

// ---- Progress ----

export interface BookProgress {
  bookId: string
  title: string
  words: number // the book's words
  wordGoal: number | null
  // Shares from 0 to 1; none when there is nothing to measure (no word goal, no chapters, no plotlines).
  wordsShare: number | null
  outline: number | null // chapters with moments, of the chapters (or the chapter target, when more)
  plotlines: number | null // the plot's plotlines with a plotpoint in this book
  placed: number | null // of the plotpoints of those plotlines, the ones placed
  revised: number | null // chapters with a revision saved by hand
}

const share = (n: number, of: number): number | null => (of > 0 ? Math.min(1, n / of) : null)

export function bookProgress(
  book: ScopeBook, outline: OutlineNode[], plotNodes: PlotNode[], placed: Placed[], bookWords: number, revisedChapters: Set<string>, outlinedChapters?: Set<string>,
): BookProgress {
  const index = childIndex(outline)
  const withMoments = book.chapters.filter(c => (outlinedChapters ? outlinedChapters.has(c.id) : under(index, c.id).some(n => n.kind === 'moment'))).length
  const target = book.node.chapterCountTarget ?? 0
  const lines = plotlinesOf(plotNodes)
  const chapters = new Set(book.chapters.map(c => c.id))
  const here = new Set(placed.filter(p => p.plotlineId && chapters.has(p.chapterId)).map(p => p.plotlineId as string))
  const lineOf = plotlineOfPoints(plotNodes)
  const points = plotNodes.filter(p => p.kind === 'plotpoint' && here.has(lineOf.get(p.id) ?? ''))
  const placedIds = new Set(placed.map(x => x.pointId))
  const placedPoints = points.filter(p => placedIds.has(p.id)).length
  const goal = book.node.wordCountGoal ?? null
  return {
    bookId: book.id, title: book.title, words: bookWords, wordGoal: goal && goal > 0 ? goal : null,
    wordsShare: goal && goal > 0 ? share(bookWords, goal) : null,
    outline: share(withMoments, Math.max(book.chapters.length, target)),
    plotlines: share(here.size, lines.length),
    placed: share(placedPoints, points.length),
    revised: share(book.chapters.filter(c => revisedChapters.has(c.id)).length, book.chapters.length),
  }
}

// ---- Complexity ----

// How many plotlines have a plotpoint in each chapter of the scope.
export function threadsPerChapter(chapters: ScopeChapter[], placed: Placed[]): number[] {
  const lines = new Map<string, Set<string>>()
  for (const p of placed) if (p.plotlineId) lines.set(p.chapterId, (lines.get(p.chapterId) ?? new Set()).add(p.plotlineId))
  return chapters.map(c => lines.get(c.id)?.size ?? 0)
}

export interface QuietStretch { plotline: PlotlineInfo; chapters: number; from: number; to: number }

// The plotlines quiet the longest: the longest run of chapters without one of a plotline's plotpoints, between two chapters with them (at least
// `min` chapters long), the longest first.
export function quietLongest(chapters: ScopeChapter[], placed: Placed[], lines: PlotlineInfo[], limit = 3, min = 2): QuietStretch[] {
  const at = new Map(chapters.map((c, i) => [c.id, i]))
  const seen = new Map<string, Set<number>>()
  for (const p of placed) {
    const i = at.get(p.chapterId)
    if (p.plotlineId && i !== undefined) seen.set(p.plotlineId, (seen.get(p.plotlineId) ?? new Set()).add(i))
  }
  const out: QuietStretch[] = []
  for (const line of lines) {
    const marks = [...(seen.get(line.id) ?? [])].sort((a, b) => a - b)
    let best: QuietStretch | null = null
    for (let k = 1; k < marks.length; k += 1) {
      const gap = marks[k] - marks[k - 1] - 1
      if (gap >= min && (!best || gap > best.chapters)) best = { plotline: line, chapters: gap, from: chapters[marks[k - 1] + 1].n, to: chapters[marks[k] - 1].n }
    }
    if (best) out.push(best)
  }
  return out.sort((a, b) => b.chapters - a.chapters || a.from - b.from).slice(0, limit)
}

// ---- Balance ----

export interface BalanceRow { plotline: PlotlineInfo; shares: number[] } // a share of each chapter's plotpoints, 0 to 1

// Each plotline with plotpoints in the scope (in the order they first appear), and its share of each chapter's plotpoints.
export function balance(chapters: ScopeChapter[], placed: Placed[], lines: PlotlineInfo[]): BalanceRow[] {
  const at = new Map(chapters.map((c, i) => [c.id, i]))
  const totals = chapters.map(() => 0)
  const counts = new Map<string, number[]>()
  const first = new Map<string, number>()
  for (const p of placed) {
    const i = at.get(p.chapterId)
    if (i === undefined) continue
    totals[i] += 1
    if (!p.plotlineId) continue
    const row = counts.get(p.plotlineId) ?? chapters.map(() => 0)
    row[i] += 1
    counts.set(p.plotlineId, row)
    first.set(p.plotlineId, Math.min(first.get(p.plotlineId) ?? i, i))
  }
  return lines
    .filter(l => counts.has(l.id))
    .sort((a, b) => (first.get(a.id) as number) - (first.get(b.id) as number) || a.title.localeCompare(b.title))
    .map(l => ({ plotline: l, shares: (counts.get(l.id) as number[]).map((n, i) => (totals[i] > 0 ? n / totals[i] : 0)) }))
}

// ---- Pace ----

export interface PaceFacts {
  weekly: number[] // words of each of the last PACE_WEEKS weeks, the oldest first
  perWeek: number // their average
  perSitting: number | null // words a sitting over the last four weeks (none without sittings)
  sittingsPerWeek: number | null
  pace: Pace | null // the usual pace (bookGoals.usualPace)
}

export const SITTING_WEEKS = 4

export function paceFacts(daily: Record<string, DayTotals>, sittings: Record<string, number> | undefined, today: string): PaceFacts {
  const newestFirst = weeklyTotals(daily, 'words', today, PACE_WEEKS)
  const weekly = [...newestFirst].reverse()
  const perWeek = Math.round(weekly.reduce((s, n) => s + n, 0) / PACE_WEEKS)
  let count = 0
  let words = 0
  if (sittings) {
    for (let d = 0; d < SITTING_WEEKS * 7; d += 1) {
      const day = addDays(today, -d)
      const n = sittings[day] ?? 0
      if (n > 0) { count += n; words += Math.max(0, daily[day]?.draft ?? 0) }
    }
  }
  return {
    weekly, perWeek,
    perSitting: count > 0 ? Math.round(words / count) : null,
    sittingsPerWeek: sittings ? Math.round((count / SITTING_WEEKS) * 10) / 10 : null,
    pace: usualPace(newestFirst),
  }
}

export type Forecast =
  | { kind: 'no-goal' }
  | { kind: 'met' }
  | { kind: 'no-pace'; left: number }
  | { kind: 'estimate'; left: number; early: string; late: string; pace: Pace }
  | { kind: 'deadline'; left: number; due: string; needs: number; reach: boolean | null }

// When a book would reach its word goal: at the writer's usual pace, or against its date when its goals have dates.
export function bookForecast(book: OutlineNode, words: number, pace: Pace | null, today: string): Forecast {
  const goal = book.wordCountGoal ?? 0
  if (goal <= 0) return { kind: 'no-goal' }
  const left = goal - words
  if (left <= 0) return { kind: 'met' }
  if (book.goalsDated && book.dueDate) {
    const weeks = Math.max(1, daysBetween(today, book.dueDate)) / 7
    const needs = left / weeks
    return { kind: 'deadline', left, due: book.dueDate, needs, reach: pace ? needs <= pace.faster : null }
  }
  if (!pace) return { kind: 'no-pace', left }
  const span = spanFor(left, pace, today)
  return { kind: 'estimate', left, early: span.early, late: span.late, pace }
}

const num = (n: number) => Math.round(n).toLocaleString('en-US')
const roundWords = (n: number) => num(n >= 1000 ? Math.round(n / 50) * 50 : Math.round(n / 10) * 10)
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const longDate = (day: string) => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`

// The forecast in words: "done between late May and mid-July 2027 at your usual pace (1,600 to 2,100 words a week)".
export function forecastPhrase(f: Forecast): string {
  switch (f.kind) {
    case 'no-goal': return 'no word goal yet: set one in its details to see when it would be done'
    case 'met': return 'its word goal is met'
    case 'no-pace': return `${num(f.left)} words to go; two weeks of writing show your pace`
    case 'estimate': return `done ${rangePhrase(f.early, f.late)} at your usual pace (${paceAmount(f.pace, 'words')} a week)`
    case 'deadline': {
      const at = `${roundWords(f.needs)} words a week`
      if (f.reach === null) return `its deadline, ${longDate(f.due)}, needs ${at}`
      return f.reach ? `its deadline, ${longDate(f.due)}, is within reach at ${at}` : `its deadline, ${longDate(f.due)}, needs ${at}, more than your usual`
    }
  }
}
