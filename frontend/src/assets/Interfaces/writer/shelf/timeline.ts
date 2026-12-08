import type { OutlineNode, TimeSystem } from '../../../../api/types'
import { buildChildIndex, type ChildIndex } from '../outlineTree'
import { compareTimeValues, hasTime, linkOffsets, systemForBook, type TimeValue } from '../timeSystem'

// The Outline console's Timeline (the WUI levels redesign, SL7; wui-v1.md, The Shelf level's consoles): the project's chapters in reading order and in
// story order. A chapter is dated by its scenes: the earliest time any scene in it is given, in its book's time system. Chapters dated in systems linked
// to one another (TimeSystem.link, their largest units counted one for one) share one story order; a system not linked to them has an order of its own.

export interface TimelineBook { node: OutlineNode; label: string; system: TimeSystem }

export interface TimelineChapter {
  node: OutlineNode
  book: TimelineBook
  // Its number across its book, and its name ("Chapter 7" when untitled).
  no: number
  name: string
  // Its place in reading order among the chapters given, from 0.
  read: number
  // Its scenes' earliest time, in its book's system (null: no scene in it has a time).
  time: TimeValue | null
  // Read after a chapter that happens later (in its book): a flashback, and the first chapter read before it that happens after it.
  flashback: boolean
  before: TimelineChapter | null
}

// A story order: the chapters dated in one system and the systems linked to it, earliest first.
export interface TimelineSection {
  axis: TimeSystem
  // The other systems in it, each with the number that puts the value of its largest unit in the axis's.
  linked: Array<{ system: TimeSystem; offset: number }>
  chapters: TimelineChapter[]
  // Each chapter's largest unit counted in the axis (null: its time has no value for it).
  tops: Array<number | null>
}

// The books in outline order, each named ("Book 2" when untitled) with the system its scenes are dated in.
export function timelineBooks(nodes: OutlineNode[], systems: TimeSystem[], index: ChildIndex = buildChildIndex(nodes)): TimelineBook[] {
  const out: TimelineBook[] = []
  const walk = (parentId: string | null) => {
    for (const n of index.get(parentId) ?? []) {
      if (n.kind === 'book') out.push({ node: n, label: n.title.trim() || `Book ${out.length + 1}`, system: systemForBook(systems, n) })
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
      let time: TimeValue | null = null
      for (const s of scenes) if (hasTime(s.timeValue) && (time === null || compareTimeValues(book.system, s.timeValue, time) < 0)) time = s.timeValue ?? null
      const before = time === null ? null : read.find(p => p.time !== null && compareTimeValues(book.system, time as TimeValue, p.time) < 0) ?? null
      const chapter: TimelineChapter = { node, book, no: i + 1, name: node.title.trim() || `Chapter ${i + 1}`, read: out.length, time, flashback: before !== null, before }
      read.push(chapter)
      out.push(chapter)
    })
  }
  return out
}

// The dated chapters in story order, a section for each set of linked systems (the first the system of the first book read), and those not dated yet.
// In a section chapters go by their largest unit counted in the axis, then those of one system by the rest of their time, then as they are read.
export function storySections(chapters: TimelineChapter[], systems: TimeSystem[]): { sections: TimelineSection[]; undated: TimelineChapter[] } {
  const sections: Array<TimelineSection & { offsets: Map<string, number> }> = []
  const undated: TimelineChapter[] = []
  for (const c of chapters) {
    if (c.time === null) { undated.push(c); continue }
    let section = sections.find(s => s.offsets.has(c.book.system.id))
    if (!section) {
      const offsets = linkOffsets(systems, c.book.system.id)
      const linked = systems.filter(s => s.id !== c.book.system.id && offsets.has(s.id)).map(s => ({ system: s, offset: offsets.get(s.id) as number }))
      section = { axis: c.book.system, linked, chapters: [], tops: [], offsets }
      sections.push(section)
    }
    section.chapters.push(c)
  }
  return {
    undated,
    sections: sections.map(({ offsets, ...s }) => {
      const order = [...new Set(s.chapters.map(c => c.book.system.id))]
      const top = (c: TimelineChapter): number | null => {
        const unit = c.book.system.units[0]
        const v = unit && c.time ? c.time[unit.id] : undefined
        return typeof v === 'number' ? v + (offsets.get(c.book.system.id) ?? 0) : null
      }
      const sorted = [...s.chapters].sort((a, b) => {
        const ta = top(a) ?? Infinity, tb = top(b) ?? Infinity
        if (ta !== tb) return ta < tb ? -1 : 1
        const sa = order.indexOf(a.book.system.id), sb = order.indexOf(b.book.system.id)
        if (sa !== sb) return sa - sb
        return compareTimeValues(a.book.system, a.time ?? undefined, b.time ?? undefined) || a.read - b.read
      })
      return { ...s, chapters: sorted, tops: sorted.map(top) }
    }),
  }
}

export function ordinal(n: number): string {
  const v = n % 100
  const suffix = v >= 11 && v <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${suffix}`
}
