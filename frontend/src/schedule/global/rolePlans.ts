// The User UI's roles on the global Schedule (docs/requirements/schedule-v1.md: lanes, one per role in the UUI; roadmap GS10). Writing is the
// projects' plans and the writer's own items; every other role is a plan of its own, worked out from where the role keeps its time: the user's own
// blocks (reading, learning and admin; calendar.json), the helper weeks (the support queues) and what falls due (a borrowed book's return, a
// Project Plan item's start and due days). The helper weeks and what falls due are read here, not changed. A change made on the Schedule to a role's
// plan goes back to its blocks (`blocksFrom`). Pure.

import { emptyItem, emptyPhase, emptyPlan, emptyRepeat, type Item, type Milestone, type Occurrence, type Phase, type Repeat, type SchedulePlan } from '../../api/scheduleApi'
import type { Holding } from '../../api/reader'
import type { TrainingContent, TrainingProgress } from '../../api/types'
import { recertBy } from '../../assets/Interfaces/learning/learningPlan'
import type { Recurrence } from '../../lib/facets'
import { addDays, weekdayOf } from '../../lib/schedule/dates'
import { ROLE_HUES } from '../../theme/zoneLooks'
import { KINDS_OF, ROLE_LABEL, SLOTS_A_DAY, type BlockKind, type CalendarRole, type Entry, type RoleBlock, type RoleKey } from '../roleCalendar'
import type { ProjectRef } from './board'
import type { ScheduleBlock, ScheduleWeek } from '../../support/supportTypes'

export const ROLE_PREFIX = 'role:'
export const roleId = (role: RoleKey): string => `${ROLE_PREFIX}${role}`
export const roleOf = (id: string): RoleKey | null => (id.startsWith(ROLE_PREFIX) ? (id.slice(ROLE_PREFIX.length) as RoleKey) : null)
export const roleRef = (role: RoleKey): ProjectRef => ({ id: roleId(role), title: ROLE_LABEL[role], hue: ROLE_HUES[role] })
/** What is only read here (helper time, what falls due): its id starts so. */
export const readOnlyItem = (id: string): boolean => id.startsWith('due:') || id.startsWith('helper:') || id.startsWith('course:') || id.startsWith('book:')
const OWN_KINDS: CalendarRole[] = ['reading', 'learning', 'admin']
export const hasOwnBlocks = (role: RoleKey): role is CalendarRole => (OWN_KINDS as RoleKey[]).includes(role)
const DEFAULT_KIND: Record<CalendarRole, BlockKind> = { reading: 'session', learning: 'study', admin: 'block' }

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6]
const minutes = (slot: number) => slot * 10
const slot = (m: number) => Math.max(0, Math.min(SLOTS_A_DAY, Math.round(m / 10)))

/** A block's repeat as the Schedule's: weekly or daily on days, as a regular repeat; every few days or weeks, as an irregular one counted from
 * its first day. */
export function repeatOf(rec: Recurrence | null, anchor: string): Repeat | null {
  if (!rec || rec.kind === 'once') return null
  const ends = rec.until ? { on: rec.until, times: null, withPhase: false } : null
  const every = Math.max(1, rec.every || 1)
  if (rec.kind === 'weekly' && (every === 1 || rec.days.length !== 1)) return { ...emptyRepeat('regular'), days: rec.days.length ? [...rec.days].sort() : [weekdayOf(anchor)], start: anchor, ends }
  if (rec.kind === 'daily' && every === 1) return { ...emptyRepeat('regular'), days: ALL_DAYS, start: anchor, ends }
  if (rec.kind === 'weekly') {
    // Every few weeks on one day: from the first of that day on or after the block's day.
    const first = addDays(anchor, (rec.days[0] - weekdayOf(anchor) + 7) % 7)
    return { ...emptyRepeat('irregular'), every, unit: 'week', countFrom: 'start', start: first, ends }
  }
  const unit = rec.unit === 'day' || rec.kind === 'daily' ? 'day' : 'week'
  return { ...emptyRepeat('irregular'), every: rec.unit === 'month' ? every * 4 : every, unit, countFrom: 'start', start: anchor, ends }
}

/** The Schedule's repeat as a block's. */
export function recurrenceOf(r: Repeat | null, anchor: string): Recurrence | null {
  if (!r || r.type === 'spontaneous' || r.type === 'eventual') return null
  const until = r.ends?.on ?? null
  if (r.type === 'regular') return { kind: 'weekly', every: 1, unit: 'week', days: r.days.length ? [...r.days].sort() : [weekdayOf(anchor)], rangeMax: null, anchor, until }
  return { kind: 'interval', every: Math.max(1, r.every), unit: r.unit, days: [], rangeMax: null, anchor, until }
}

function blockItem(b: RoleBlock): Item {
  const repeat = repeatOf(b.recurrence, b.date)
  return {
    ...emptyItem(b.id, repeat ? 'routine' : 'task', b.title || ROLE_LABEL[b.role]),
    notes: b.note, laneId: b.role, date: repeat ? null : b.date,
    time: b.allDay ? null : { start: minutes(b.startSlot), end: minutes(b.endSlot) }, repeat, addedOn: b.date,
  }
}

function blockOccurrences(b: RoleBlock): Occurrence[] {
  const out = new Map<string, Occurrence>()
  const occ = (date: string): Occurrence => out.get(date) ?? { itemId: b.id, date, status: 'moved', doneOn: null, movedTo: null, time: null, steps: [], minutes: null }
  for (const [date, o] of Object.entries(b.overrides ?? {})) {
    if (o.startSlot == null && o.endSlot == null) continue
    out.set(date, { ...occ(date), movedTo: date, time: { start: minutes(o.startSlot ?? b.startSlot), end: minutes(o.endSlot ?? b.endSlot) } })
  }
  for (const date of b.done ?? []) out.set(date, { ...occ(date), status: 'done', doneOn: date })
  for (const date of b.skipped) out.set(date, { ...occ(date), status: 'skipped' })
  // The days a pause holds (up to a year of each) are skipped.
  for (const p of b.pauses ?? []) {
    for (let d = p.start, n = 0; d <= p.end && n < 366; d = addDays(d, 1), n += 1) if (!out.has(d)) out.set(d, { ...occ(d), status: 'skipped' })
  }
  return [...out.values()]
}

function entryItem(e: Entry): Item {
  return {
    ...emptyItem(e.id, 'task', e.title), notes: e.sub, laneId: e.role, date: e.date,
    time: e.allDay ? null : { start: minutes(e.startSlot), end: minutes(e.endSlot) },
  }
}

/** What a role's plan holds besides its blocks and entries: phases worked out elsewhere (Learning's courses, the Reader's books), with their items. */
export interface RolePhases { phases: Phase[]; items: Item[] }
const NO_PHASES: RolePhases = { phases: [], items: [] }

/** A role's plan: one lane, the role's own blocks (a repeating block a routine, a one-off a task, a deadline a task for the whole day), what
 * is only read (helper time, what falls due) as tasks, and its phases (read only too). */
export function rolePlan(role: RoleKey, blocks: RoleBlock[], read: Entry[] = [], phased: RolePhases = NO_PHASES): SchedulePlan {
  const mine = blocks.filter(b => b.role === role)
  return {
    ...emptyPlan(),
    lanes: [{ id: role, title: ROLE_LABEL[role], hue: ROLE_HUES[role], separate: true, order: 0 }],
    phases: phased.phases.map(p => ({ ...p, laneId: role })),
    items: [...mine.map(blockItem), ...read.filter(e => e.role === role).map(entryItem), ...phased.items.map(i => ({ ...i, laneId: role }))],
    occurrences: mine.flatMap(blockOccurrences),
  }
}

const dayOf = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : null)
const phaseIdFor = (title: string, taken: Set<string>) => {
  const letters = (title.match(/[A-Za-z]+/g) ?? ['C']).map(w => w[0].toUpperCase()).join('').slice(0, 2) || 'C'
  let id = letters.length > 1 ? letters : `${letters}O`
  for (let k = 0; taken.has(id); k += 1) id = `${letters[0]}${String.fromCharCode(65 + (k % 26))}${k >= 26 ? String.fromCharCode(65 + Math.floor(k / 26) - 1) : ''}`.slice(0, 3)
  taken.add(id)
  return id
}

/** Learning's courses as phases (docs/requirements/schedule-v1.md, Reading and learning; roadmap GS11): each course enrolled in, from the day
 * it was, its modules as milestones (reached when each is complete) and each module a checklist of its lessons. A course not yet complete ends,
 * by estimate, after half an hour of study a day for what is left (a staff course by the day it is to be recertified, when that is sooner). */
export function coursePhases(content: TrainingContent, progress: TrainingProgress, today: string, minutesLeft: (courseId: string) => number = () => 0): RolePhases {
  const taken = new Set<string>()
  const phases: Phase[] = []
  const items: Item[] = []
  const completed = progress.completed ?? {}
  for (const course of content.courses ?? []) {
    const enrolled = dayOf(progress.enrolled?.[course.id])
    if (!enrolled) continue
    const id = phaseIdFor(course.title, taken)
    const done = dayOf(completed[course.id])
    const milestones: Milestone[] = (course.modules.length ? course.modules : [{ id: course.id, title: 'Complete' }]).map((m, k) => ({
      n: k + 1, title: m.title || `Module ${k + 1}`, at: null, date: null, locked: false, reached: dayOf(completed[m.id]), conditions: [],
    }))
    const recert = recertBy(course, progress)
    const left = Math.max(7, Math.ceil(minutesLeft(course.id) / 30))
    let end = addDays(today < enrolled ? enrolled : today, left)
    const by = recert ? recert.toISOString().slice(0, 10) : null
    if (by && by < end && by >= today) end = by
    phases.push({
      ...emptyPhase(id, course.title), description: course.description, hue: course.hue, start: enrolled, done,
      deadline: done ? { kind: 'free', date: null, review: null } : by && end === by ? { kind: 'strict', date: by, review: null } : { kind: 'loose', date: end, review: null },
      milestones,
    })
    course.modules.forEach((m, k) => {
      if (!m.lessons.length) return
      items.push({
        ...emptyItem(`course:${course.id}:${m.id}`, 'checklist', m.title || `Module ${k + 1}`), phaseId: id, at: [k / Math.max(1, course.modules.length), (k + 1) / Math.max(1, course.modules.length)],
        done: dayOf(completed[m.id]),
        steps: m.lessons.map(l => ({ id: l.id, text: l.title, done: l.id in completed, doneOn: dayOf(completed[l.id]), date: null, time: null, estimateMinutes: null })),
      })
    })
  }
  return { phases, items }
}

/** The Reader's books being read as a reading plan (roadmap GS11): one phase, *Reading now*, from the first of them to the day the last borrowed
 * one is due back (else a month on), each book a task in it, and the pace, the reader's goal of pages or minutes a day, said in its description. */
export function readingPhase(holdings: Holding[], titleOf: (bookId: string) => string, goal: { pagesPerDay: number; minutesPerDay?: number }, today: string): RolePhases {
  const reading = holdings.filter(h => h.status === 'active' && h.opened)
  if (!reading.length) return NO_PHASES
  const start = reading.map(h => dayOf(h.openedAt ?? h.startedAt)!).sort()[0]
  const dues = reading.map(h => dayOf(h.dueAt)).filter((d): d is string => !!d).sort()
  const end = dues[dues.length - 1] ?? addDays(today, 30)
  const pace = [goal.pagesPerDay ? `${goal.pagesPerDay} pages` : '', goal.minutesPerDay ? `${goal.minutesPerDay} minutes` : ''].filter(Boolean).join(' or ')
  const phase: Phase = {
    ...emptyPhase('RN', 'Reading now'), start, description: pace ? `Your pace: ${pace} a day.` : '',
    deadline: dues.length ? { kind: 'loose', date: end, review: null } : { kind: 'free', date: null, review: null },
    milestones: [{ n: 1, title: 'Read', at: null, date: null, locked: false, reached: null, conditions: [] }],
  }
  const items = reading.map((h, k) => ({
    ...emptyItem(`book:${h.id}`, 'task', titleOf(h.bookId)), phaseId: 'RN', at: [k / reading.length, (k + 1) / reading.length] as [number, number],
    notes: h.dueAt ? `Borrowed, due back ${dayOf(h.dueAt)}` : 'Yours',
  }))
  return { phases: [phase], items }
}

const occKey = (o: Occurrence) => `${o.status}|${o.movedTo ?? ''}|${o.time ? `${o.time.start}-${o.time.end}` : ''}`

/** The role's blocks after a change to its plan: an item taken out takes its block; a changed title, note, time, day or repeat changes the block on
 * every day; this time of it done, skipped, or moved to another time changes that day (moved to another day, it is skipped there and a block of
 * its own on the new day); an item made on the Schedule is a new block (with no time, a deadline where the role has them). What is only read is
 * left as it is. */
export function blocksFrom(role: CalendarRole, blocks: RoleBlock[], before: SchedulePlan, after: SchedulePlan, newId: () => string, today: string): RoleBlock[] {
  const was = new Map(before.items.map(i => [i.id, i]))
  const now = new Map(after.items.map(i => [i.id, i]))
  const occs = (plan: SchedulePlan, id: string) => new Map(plan.occurrences.filter(o => o.itemId === id).map(o => [o.date, o]))
  const out: RoleBlock[] = []
  const extra: RoleBlock[] = []
  for (const b of blocks) {
    if (b.role !== role) { out.push(b); continue }
    const n = now.get(b.id)
    if (!n) continue
    const p = was.get(b.id)
    let next: RoleBlock = { ...b, skipped: [...b.skipped], done: [...(b.done ?? [])], overrides: { ...b.overrides } }
    if (p && p !== n) next = changed(next, p, n)
    const before0 = occs(before, b.id), after0 = occs(after, b.id)
    for (const date of new Set([...before0.keys(), ...after0.keys()])) {
      const o0 = before0.get(date), o1 = after0.get(date)
      if (o0 && o1 && occKey(o0) === occKey(o1)) continue
      next.skipped = next.skipped.filter(d => d !== date)
      next.done = (next.done ?? []).filter(d => d !== date)
      delete next.overrides[date]
      if (!o1) continue
      if (o1.status === 'skipped') next.skipped.push(date)
      if (o1.status === 'done') next.done!.push(date)
      if (o1.movedTo && o1.movedTo !== date) {
        next.skipped.push(date)
        const t = o1.time ?? n.time
        extra.push({ ...next, id: newId(), date: o1.movedTo, recurrence: null, pauses: [], skipped: [], done: [], overrides: {},
          allDay: !t, startSlot: t ? slot(t.start) : 0, endSlot: t ? Math.max(slot(t.start) + 1, slot(t.end)) : SLOTS_A_DAY })
      } else if (o1.time) {
        next.overrides[date] = { startSlot: slot(o1.time.start), endSlot: Math.max(slot(o1.time.start) + 1, slot(o1.time.end)) }
      }
    }
    next.skipped.sort()
    next.done!.sort()
    out.push(next)
  }
  for (const n of after.items) {
    if (was.has(n.id) || readOnlyItem(n.id)) continue
    out.push(newBlock(role, n, newId(), today))
  }
  return [...out, ...extra]
}

function changed(b: RoleBlock, p: Item, n: Item): RoleBlock {
  let next = b
  if (n.title !== p.title) next = { ...next, title: n.title }
  if (n.notes !== p.notes) next = { ...next, note: n.notes }
  if (JSON.stringify(n.time) !== JSON.stringify(p.time)) {
    next = n.time
      ? { ...next, allDay: false, startSlot: slot(n.time.start), endSlot: Math.max(slot(n.time.start) + 1, slot(n.time.end)) }
      : { ...next, allDay: true, startSlot: 0, endSlot: SLOTS_A_DAY }
  }
  if (n.date && n.date !== p.date) next = { ...next, date: n.date }
  if (JSON.stringify(n.repeat) !== JSON.stringify(p.repeat)) {
    const anchor = n.repeat?.start ?? n.date ?? next.date
    next = { ...next, date: anchor, recurrence: recurrenceOf(n.repeat, anchor) }
  }
  return next
}

function newBlock(role: CalendarRole, n: Item, id: string, today: string): RoleBlock {
  const date = n.date ?? n.repeat?.start ?? today
  const kind: BlockKind = !n.time && KINDS_OF[role].includes('deadline') ? 'deadline' : DEFAULT_KIND[role]
  return {
    id, role, kind, title: n.title, date, note: n.notes,
    allDay: !n.time, startSlot: n.time ? slot(n.time.start) : 0, endSlot: n.time ? Math.max(slot(n.time.start) + 1, slot(n.time.end)) : SLOTS_A_DAY,
    recurrence: recurrenceOf(n.repeat, date), pauses: [], skipped: [], overrides: {}, done: [],
  }
}


/** Next week's helper time after a change on the Schedule (roadmap GS12, support weeks on the grid): a time moved or made longer or shorter, a
 * day taken out, or a new one made on a free day of next week, in whole hours; this week is fixed, and next week holds no more than the Office
 * allots. The blocks, or the reason in words. */
export function helperBlocksFrom(before: SchedulePlan, after: SchedulePlan, next: ScheduleWeek, allotment: number | null): { blocks: ScheduleBlock[] } | { refused: string } {
  const was = new Map(before.items.map(i => [i.id, i]))
  const now = new Map(after.items.map(i => [i.id, i]))
  const end = addDays(next.start, 6)
  const inNext = (d: string | null) => !!d && d >= next.start && d <= end
  const span = (t: { start: number; end: number }) => ({ start: Math.max(0, Math.min(23, Math.floor(t.start / 60))), hours: Math.max(1, Math.round((t.end - t.start) / 60)) })
  let blocks: ScheduleBlock[] = next.blocks.map(b => ({ ...b }))
  for (const [id, p] of was) {
    if (!id.startsWith('helper:')) continue
    const n = now.get(id)
    if (n && JSON.stringify([n.date, n.time]) === JSON.stringify([p.date, p.time])) continue
    if (id.startsWith('helper:this:')) return { refused: 'This week\u2019s helper time is fixed; next week\u2019s is set here, within the Office\u2019s allotment.' }
    const day = Number(id.split(':')[2])
    blocks = blocks.filter(b => b.day !== day)
    if (!n) continue
    if (!inNext(n.date)) return { refused: 'Helper time is set for next week, from Monday to Sunday.' }
    const to = Math.round((Date.parse(`${n.date}T12:00:00Z`) - Date.parse(`${next.start}T12:00:00Z`)) / 86_400_000)
    if (blocks.some(b => b.day === to)) return { refused: 'That day already has helper time.' }
    blocks.push({ day: to, ...span(n.time ?? { start: 540, end: 780 }) })
  }
  for (const [id, n] of now) {
    if (was.has(id)) continue
    if (!inNext(n.date)) return { refused: 'Helper time is set for next week, from Monday to Sunday.' }
    const day = Math.round((Date.parse(`${n.date}T12:00:00Z`) - Date.parse(`${next.start}T12:00:00Z`)) / 86_400_000)
    if (blocks.some(b => b.day === day)) return { refused: 'That day already has helper time.' }
    blocks.push({ day, ...span(n.time ?? { start: 540, end: 780 }) })
  }
  const total = blocks.reduce((t, b) => t + b.hours, 0)
  if (total > (allotment ?? 0)) return { refused: allotment ? `Next week holds ${allotment} helper hours, the Office\u2019s allotment.` : 'No helper hours are allotted to you.' }
  blocks = blocks.map(b => ({ ...b, hours: Math.min(b.hours, 24 - b.start) })).sort((a, b) => a.day - b.day)
  return { blocks }
}
