// What is on a day (docs/requirements/schedule-v1.md, The grid): repeating items on their days, tasks and dated steps of processes and checklists on
// theirs. When something is not done by the end of its day, an irregular item, a task or an eventual item is carried to today; a regular item
// stays on its day, missed, until it is moved. An occurrence moved to another day or time shows there.

import type { Item, Occurrence, RestRange, TimeSpan } from '../../api/scheduleApi'
import { fallsOn, overdueSince, repeats } from './repeats'

export type EntryStatus = 'todo' | 'done' | 'missed' | 'carried' | 'skipped'

export interface DayEntry {
  /** One per item and day it was due (and step, for a dated step). */
  key: string
  item: Item
  /** The day it shows on, the day it was due (they differ when moved or carried), and the step of a process or checklist. */
  day: string
  due: string
  step: number | null
  title: string
  time: TimeSpan | null
  status: EntryStatus
  moved: boolean
}

export interface DayIndex {
  byItem: Map<string, Map<string, Occurrence>>
  movedTo: Map<string, Occurrence[]>
  doneDays: Map<string, string[]>
}

export function indexOccurrences(occurrences: Occurrence[]): DayIndex {
  const byItem = new Map<string, Map<string, Occurrence>>()
  const movedTo = new Map<string, Occurrence[]>()
  const doneDays = new Map<string, string[]>()
  for (const o of occurrences) {
    if (!byItem.has(o.itemId)) byItem.set(o.itemId, new Map())
    byItem.get(o.itemId)!.set(o.date, o)
    if (o.movedTo && o.movedTo !== o.date) movedTo.set(o.movedTo, [...(movedTo.get(o.movedTo) ?? []), o])
    if (o.status === 'done') doneDays.set(o.itemId, [...(doneDays.get(o.itemId) ?? []), o.date].sort())
  }
  return { byItem, movedTo, doneDays }
}

export interface DayContext {
  today: string
  index: DayIndex
  /** An item's stretch of its phase (from spans.ts), when it is in one. */
  windowOf?: (item: Item) => [string, string] | null
  rest?: RestRange[]
}

const key = (item: Item, due: string, step: number | null = null) => `${item.id}@${due}${step === null ? '' : `#${step}`}`

function repeating(item: Item, day: string, ctx: DayContext, out: DayEntry[]): void {
  const r = item.repeat!
  const at = { today: ctx.today, window: ctx.windowOf?.(item) ?? null, done: ctx.index.doneDays.get(item.id) ?? [], first: item.addedOn, rest: ctx.rest }
  const occ = ctx.index.byItem.get(item.id)?.get(day)
  if (day === ctx.today && occ?.status !== 'done') {
    const since = overdueSince(r, at)
    if (since) {
      out.push({ key: key(item, since), item, day, due: since, step: null, title: item.title, time: item.time, status: 'carried', moved: false })
      return
    }
  }
  if (fallsOn(r, day, at)) {
    if (occ?.movedTo && occ.movedTo !== day) return
    const status: EntryStatus = occ?.status === 'done' ? 'done' : occ?.status === 'skipped' ? 'skipped'
      : day < ctx.today ? (r.type === 'regular' ? 'missed' : 'skipped') : 'todo'
    if (status === 'skipped' && occ?.status !== 'skipped') return
    out.push({ key: key(item, day), item, day, due: day, step: null, title: item.title, time: occ?.time ?? item.time, status, moved: false })
  }
}

function once(item: Item, day: string, ctx: DayContext, out: DayEntry[]): void {
  if (item.date) {
    if (item.done) {
      if (day === item.date) out.push({ key: key(item, item.date), item, day, due: item.date, step: null, title: item.title, time: item.time, status: 'done', moved: false })
    } else if (day === item.date && day >= ctx.today) {
      out.push({ key: key(item, item.date), item, day, due: item.date, step: null, title: item.title, time: item.time, status: 'todo', moved: false })
    } else if (day === ctx.today && item.date < ctx.today) {
      out.push({ key: key(item, item.date), item, day, due: item.date, step: null, title: item.title, time: null, status: 'carried', moved: false })
    }
  }
  item.steps.forEach((s, k) => {
    if (!s.date) return
    const title = `${item.title}: ${s.text}`
    if (s.done) {
      if (day === s.date) out.push({ key: key(item, s.date, k), item, day, due: s.date, step: k, title, time: s.time, status: 'done', moved: false })
    } else if (day === s.date && day >= ctx.today) {
      out.push({ key: key(item, s.date, k), item, day, due: s.date, step: k, title, time: s.time, status: 'todo', moved: false })
    } else if (day === ctx.today && s.date < ctx.today) {
      out.push({ key: key(item, s.date, k), item, day, due: s.date, step: k, title, time: null, status: 'carried', moved: false })
    }
  })
}

/** Everything on a day, timed first by their start, then any-time ones in the order they come. */
export function entriesOn(items: Item[], day: string, ctx: DayContext): DayEntry[] {
  const out: DayEntry[] = []
  const byId = new Map(items.map(i => [i.id, i]))
  for (const item of items) {
    if (item.kind === 'goal') continue
    if (repeats(item.repeat) && item.kind !== 'process' && item.kind !== 'checklist') repeating(item, day, ctx, out)
    else once(item, day, ctx, out)
  }
  for (const o of ctx.index.movedTo.get(day) ?? []) {
    const item = byId.get(o.itemId)
    if (!item) continue
    out.push({ key: key(item, o.date), item, day, due: o.date, step: null, title: item.title, time: o.time ?? item.time, status: o.status === 'done' ? 'done' : 'todo', moved: true })
  }
  return out.sort((a, b) => (a.time ? a.time.start : 2000) - (b.time ? b.time.start : 2000))
}

/** A day's timed entries: the one under way at `now` (minutes from midnight) and the next to start. */
export function nowAndNext(entries: DayEntry[], now: number): { now: DayEntry | null; next: DayEntry | null } {
  const timed = entries.filter(e => e.time && e.status !== 'skipped')
  return {
    now: timed.find(e => e.time!.start <= now && e.time!.end > now) ?? null,
    next: timed.find(e => e.time!.start > now) ?? null,
  }
}
