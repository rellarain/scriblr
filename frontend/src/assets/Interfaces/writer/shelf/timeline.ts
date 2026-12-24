import type { OutlineNode, TimeMoment, TimeSystem } from '../../../../api/types'
import { compareMoments, hasMoment, startOf } from '../../../../lib/calendar'
import { buildChildIndex, type ChildIndex } from '../outlineTree'

// The Outline's Timeline: the project's chapters in reading order and in story order. A chapter is dated by its scenes: the earliest time any scene
// in it is given. ST9: every time carries its system, and the systems meet at their anchors (lib/calendar.ts), so all the dated chapters share one
// story order, whatever systems they are dated in.

export interface TimelineBook { node: OutlineNode; label: string }

export interface TimelineChapter {
  node: OutlineNode
  book: TimelineBook
  // Its number across its book, and its name ("Chapter 7" when untitled).
  no: number
  name: string
  // Its place in reading order among the chapters given, from 0.
  read: number
  // Its scenes' earliest time (null: no scene in it has a time).
  time: TimeMoment | null
  // Read after a chapter that happens later (in its book): a flashback, and the first chapter read before it that happens after it.
  flashback: boolean
  before: TimelineChapter | null
}

// The story order: the dated chapters earliest first, and a row for each system they are dated in, with each chapter's largest unit in its own.
export interface TimelineSection {
  systems: TimeSystem[]
  chapters: TimelineChapter[]
  // For each system, each chapter's largest unit (null: the chapter is dated in another system).
  rows: Array<{ system: TimeSystem; labels: Array<string | null> }>
}

// The books in outline order, each named ("Book 2" when untitled).
export function timelineBooks(nodes: OutlineNode[], _systems: TimeSystem[] = [], index: ChildIndex = buildChildIndex(nodes)): TimelineBook[] {
  const out: TimelineBook[] = []
  const walk = (parentId: string | null) => {
    for (const n of index.get(parentId) ?? []) {
      if (n.kind === 'book') out.push({ node: n, label: n.title.trim() || `Book ${out.length + 1}` })
      else if (n.kind === 'series') walk(n.id)
    }
  }
  walk(null)
  return out
}

// The chapters of the books given, in reading order (book after book), each dated and its flashbacks marked.
export function timelineChapters(nodes: OutlineNode[], systems: TimeSystem[], shown?: ReadonlySet<string>): TimelineChapter[] {
  const index = buildChildIndex(nodes)
  const out: TimelineChapter[] = []
  for (const book of timelineBooks(nodes, systems, index)) {
    if (shown && !shown.has(book.node.id)) continue
    const chapters: OutlineNode[] = []
    const walk = (id: string) => { for (const c of index.get(id) ?? []) { if (c.kind === 'chapter') chapters.push(c); else if (c.kind === 'arc') walk(c.id) } }
    walk(book.node.id)
    const read: TimelineChapter[] = []
    chapters.forEach((node, i) => {
      const scenes: OutlineNode[] = []
      const down = (id: string) => { for (const c of index.get(id) ?? []) { if (c.kind === 'scene') scenes.push(c); down(c.id) } }
      down(node.id)
      let time: TimeMoment | null = null
      for (const s of scenes) if (hasMoment(s.time) && (time === null || compareMoments(systems, s.time, time) < 0)) time = s.time
      const before = time === null ? null : read.find(p => p.time !== null && compareMoments(systems, time, p.time) < 0) ?? null
      const chapter: TimelineChapter = { node, book, no: i + 1, name: node.title.trim() || `Chapter ${i + 1}`, read: out.length, time, flashback: before !== null, before }
      read.push(chapter)
      out.push(chapter)
    })
  }
  return out
}

// A moment's largest unit, as an axis label ("1884", "Ebb", "Year 3").
export function topLabel(system: TimeSystem, m: TimeMoment): string | null {
  const u = system.units[0]
  const v = u ? m.values[u.id] : undefined
  if (!u || typeof v !== 'number') return null
  if (u.kind === 'named') return u.names[v - startOf(u)] ?? u.names[v] ?? null
  return u.id === 'year' ? String(v) : `${u.label} ${v}`
}

// The dated chapters in story order (one section: the systems meet at their anchors), and those not dated yet. Chapters at one moment go as read.
export function storySections(chapters: TimelineChapter[], systems: TimeSystem[]): { sections: TimelineSection[]; undated: TimelineChapter[] } {
  const undated = chapters.filter(c => c.time === null)
  const dated = chapters.filter(c => c.time !== null).sort((a, b) => compareMoments(systems, a.time, b.time) || a.read - b.read)
  if (dated.length === 0) return { sections: [], undated }
  const used = [...new Set(dated.map(c => c.time!.system))].map(id => systems.find(s => s.id === id)).filter((s): s is TimeSystem => !!s)
  const rows = used.map(system => ({ system, labels: dated.map(c => (c.time!.system === system.id ? topLabel(system, c.time!) : null)) }))
  return { sections: [{ systems: used, chapters: dated, rows }], undated }
}

export function ordinal(n: number): string {
  const v = n % 100
  const suffix = v >= 11 && v <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${suffix}`
}
