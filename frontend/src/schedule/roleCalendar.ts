import type { CSSProperties } from 'react'
import type { Holding } from '../api/reader'
import type { Planner, Shift } from '../lib/facets'
import { addDays, weekOf } from '../lib/projection'
import { shiftOccurrences } from '../lib/recurrence'
import type { EditScope } from '../lib/shiftEdit'
import { editShift } from '../lib/shiftEdit'
import type { PlanItem } from '../plan/planTypes'
import type { ScheduleBlock, ScheduleWeek } from '../support/supportTypes'
import { ROLE_COLOR, ROLE_HUES } from '../theme/zoneLooks'

// The Schedule console's calendar (UUI U5): every role's time in one week, worked out from where each role keeps it. Writing from the planners
// (each project's and the account's: sessions, as the Writer's Agenda has them); helper time from the support queues' weeks (this week fixed,
// next week set within the Office's allotment); reading, learning and admin from the user's own blocks (calendar.json, shaped like shifts, so
// they repeat and change the same way); and what falls due on a day: a borrowed book's return, a Project Plan item's start and due dates.

export type RoleKey = 'writing' | 'reading' | 'learning' | 'helper' | 'admin'
export const ROLES: RoleKey[] = ['writing', 'reading', 'learning', 'helper', 'admin']
export const ROLE_LABEL: Record<RoleKey, string> = { writing: 'Writing', reading: 'Reading', learning: 'Learning', helper: 'Helper', admin: 'Admin' }
// A role's colour (its hue, mixed toward the ink so it holds 3:1 on the panel; audited as schedule/role-stripe), as `--rs-role` for its stripe or dot.
export const roleVars = (role: RoleKey): CSSProperties =>
  ({ '--rs-role': `color-mix(in srgb, hsl(${ROLE_HUES[role]} ${ROLE_COLOR.s}% ${ROLE_COLOR.l}%) ${ROLE_COLOR.mix}%, var(--ink))` }) as CSSProperties

export type CalendarRole = 'reading' | 'learning' | 'admin'
export type BlockKind = 'session' | 'club' | 'study' | 'deadline' | 'block'
export const KINDS_OF: Record<CalendarRole, BlockKind[]> = { reading: ['session', 'club'], learning: ['study', 'deadline'], admin: ['block', 'deadline'] }
export const KIND_LABEL: Record<CalendarRole, Partial<Record<BlockKind, string>>> = {
  reading: { session: 'Reading session', club: 'Book club' },
  learning: { study: 'Study session', deadline: 'Deadline' },
  admin: { block: 'Admin block', deadline: 'Deadline' },
}

// A block of the user's own (backend calendar_store.RoleBlock): a shift's shape, with its role, its kind and a note; a deadline is all day.
export interface RoleBlock {
  id: string
  role: CalendarRole
  kind: BlockKind
  title: string
  date: string
  startSlot: number
  endSlot: number
  allDay: boolean
  recurrence: Shift['recurrence']
  pauses: Shift['pauses']
  skipped: string[]
  overrides: Shift['overrides']
  note: string
  /** The days a time of it was done (the global Schedule marks them; roadmap GS10). */
  done?: string[]
}

export type EntrySource =
  | { kind: 'shift'; ownerId: string; shiftId: string; repeats: boolean }
  | { kind: 'block'; blockId: string; repeats: boolean }
  | { kind: 'helper'; week: 'this' | 'next'; day: number }
  | { kind: 'due'; page: 'reader' | 'admin'; label: string }

// One thing on the calendar on one day: its role, what it is called and a line under it, its time (10-minute slots) or the whole day.
export interface Entry {
  id: string
  role: RoleKey
  title: string
  sub: string
  date: string
  startSlot: number
  endSlot: number
  allDay: boolean
  source: EntrySource
}

export const SLOTS_A_DAY = 144
export const mondayOf = (date: string): string => weekOf(date)
export const weekDays = (monday: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(monday, i))
export const slotOfTime = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number)
  return Math.max(0, Math.min(SLOTS_A_DAY, h * 6 + Math.round((m || 0) / 10)))
}
export const timeOfSlot = (slot: number): string => `${String(Math.floor(slot / 6) % 24).padStart(2, '0')}:${String((slot % 6) * 10).padStart(2, '0')}`
const span = (e: Pick<Entry, 'startSlot' | 'endSlot'>) => `${timeOfSlot(e.startSlot)}–${timeOfSlot(e.endSlot === SLOTS_A_DAY ? 0 : e.endSlot)}`

// A block as a shift (the shape the occurrence and edit helpers take), and back.
export const blockAsShift = (b: RoleBlock): Shift => ({
  id: b.id, title: b.title, facet: 'project', date: b.date, startSlot: b.startSlot, endSlot: b.endSlot, targetNodeId: null, targetTree: null, target: null,
  recurrence: b.recurrence, pauses: b.pauses, skipped: b.skipped, overrides: b.overrides,
})
const shiftAsBlock = (s: Shift, like: RoleBlock): RoleBlock => ({
  ...like, id: s.id, title: s.title, date: s.date, startSlot: s.startSlot, endSlot: s.endSlot, recurrence: s.recurrence, pauses: s.pauses, skipped: s.skipped, overrides: s.overrides,
})

// Change a block on one of its days: that day, that day and the ones after it, or every day (as a writing shift is changed). Returns the list.
export function editBlock(blocks: RoleBlock[], id: string, occurrence: string, patch: { title?: string; date?: string; startSlot?: number; endSlot?: number }, scope: EditScope, newId: () => string): RoleBlock[] {
  const b = blocks.find(x => x.id === id)
  if (!b) return blocks
  const replaced = editShift(blockAsShift(b), occurrence, patch, scope, newId).map(s => shiftAsBlock(s, b))
  return blocks.flatMap(x => (x.id === id ? replaced : [x]))
}

// Take a block away on one day (it stays on the others), or wholly.
export function removeBlock(blocks: RoleBlock[], id: string, occurrence: string | null): RoleBlock[] {
  return blocks.flatMap(b => {
    if (b.id !== id) return [b]
    if (occurrence && b.recurrence) return [{ ...b, skipped: [...b.skipped, occurrence] }]
    return []
  })
}

// A weekly repeat on these weekdays (0 = Monday), from the block's day; none for a one-off.
export const weeklyOn = (days: number[], anchor: string): Shift['recurrence'] =>
  days.length ? { kind: 'weekly', every: 1, unit: 'week', days: [...days].sort(), rangeMax: null, anchor, until: null } : null

export function blockEntries(blocks: RoleBlock[], from: string, to: string): Entry[] {
  return blocks.flatMap(b => shiftOccurrences([blockAsShift(b)], [], from, to).map(o => ({
    id: `block:${b.id}:${o.date}`, role: b.role, title: o.title || KIND_LABEL[b.role][b.kind] || ROLE_LABEL[b.role],
    sub: `${KIND_LABEL[b.role][b.kind] ?? ROLE_LABEL[b.role]}${b.allDay ? '' : ` · ${span(o)}`}${b.recurrence ? ' · repeats' : ''}`,
    date: o.date, startSlot: b.allDay ? 0 : o.startSlot, endSlot: b.allDay ? SLOTS_A_DAY : o.endSlot, allDay: b.allDay,
    source: { kind: 'block' as const, blockId: b.id, repeats: b.recurrence !== null },
  })))
}

export interface PlannerOwner { id: string; label: string; planner: Planner }

export function writingEntries(owners: PlannerOwner[], from: string, to: string): Entry[] {
  return owners.flatMap(o => shiftOccurrences(o.planner.shifts ?? [], o.planner.restDays ?? [], from, to).map(s => ({
    id: `shift:${o.id}:${s.shiftId}:${s.date}`, role: 'writing' as const, title: s.title || 'Writing session',
    sub: `${o.label} · ${span(s)}${s.repeats ? ' · repeats' : ''}`, date: s.date, startSlot: s.startSlot, endSlot: s.endSlot, allDay: false,
    source: { kind: 'shift' as const, ownerId: o.id, shiftId: s.shiftId, repeats: s.repeats },
  })))
}

// Helper time: a block a day, in whole hours from `start`, in this week (fixed) and next (set within the allotment).
export function helperEntries(weeks: Array<{ week: 'this' | 'next'; value: ScheduleWeek }>, from: string, to: string): Entry[] {
  return weeks.flatMap(({ week, value }) => value.blocks.map((b: ScheduleBlock) => ({
    id: `helper:${week}:${b.day}`, role: 'helper' as const, title: 'Helper shift',
    sub: `${b.start}:00–${b.start + b.hours}:00 · ${week === 'this' ? 'this week, fixed' : 'next week'}`,
    date: addDays(value.start, b.day), startSlot: b.start * 6, endSlot: Math.min(SLOTS_A_DAY, (b.start + b.hours) * 6), allDay: false,
    source: { kind: 'helper' as const, week, day: b.day },
  }))).filter(e => e.date >= from && e.date <= to)
}

// A borrowed book still out, on the day it is due back.
export function readingDues(holdings: Holding[], titleOf: (bookId: string) => string, from: string, to: string): Entry[] {
  return holdings.filter(h => h.kind === 'borrowed' && h.status === 'active' && h.dueAt).flatMap(h => {
    const date = (h.dueAt as string).slice(0, 10)
    if (date < from || date > to) return []
    return [{ id: `due:book:${h.id}`, role: 'reading' as const, title: `Due back: ${titleOf(h.bookId)}`, sub: 'Borrowed', date, startSlot: 0, endSlot: SLOTS_A_DAY, allDay: true, source: { kind: 'due' as const, page: 'reader' as const, label: 'Open the Reader' } }]
  })
}

// The Project Plan's items with dates that are the admin's (assigned to them or claimed by them), on their start and due days.
export function planEntries(items: PlanItem[], me: string, from: string, to: string): Entry[] {
  const mine = items.filter(i => i.status !== 'done' && (i.claimedBy === me || (i.assignee?.kind === 'staff' && i.assignee.id === me)))
  const out: Entry[] = []
  for (const i of mine) {
    for (const [what, day] of [['Starts', i.start], ['Due', i.due]] as const) {
      if (!day || day < from || day > to || (what === 'Starts' && day === i.due)) continue
      out.push({ id: `due:plan:${i.id}:${what}`, role: 'admin', title: `${what === 'Due' ? 'Plan item due' : 'Plan item starts'}: ${i.title}`, sub: `Project Plan · ${i.priority}`, date: day, startSlot: 0, endSlot: SLOTS_A_DAY, allDay: true, source: { kind: 'due', page: 'admin', label: 'Open the Project Plan' } })
    }
  }
  return out
}

// Side by side: each timed entry of a day gets a lane, and the number of lanes its overlapping group needs.
export function lanesOf(entries: Entry[]): Map<string, { lane: number; lanes: number }> {
  const timed = entries.filter(e => !e.allDay).sort((a, b) => a.startSlot - b.startSlot || b.endSlot - a.endSlot)
  const out = new Map<string, { lane: number; lanes: number }>()
  let group: Entry[] = []
  let groupEnd = -1
  let laneEnds: number[] = []
  const close = () => { for (const e of group) out.set(e.id, { lane: out.get(e.id)?.lane ?? 0, lanes: laneEnds.length }); group = []; laneEnds = [] }
  for (const e of timed) {
    if (e.startSlot >= groupEnd) { close(); groupEnd = -1 }
    let lane = laneEnds.findIndex(end => end <= e.startSlot)
    if (lane < 0) { lane = laneEnds.length; laneEnds.push(e.endSlot) } else laneEnds[lane] = e.endSlot
    out.set(e.id, { lane, lanes: 0 })
    group.push(e)
    groupEnd = Math.max(groupEnd, e.endSlot)
  }
  close()
  return out
}

// The hours the week shows: 8 to 20, widened to fit what is on it.
export function hoursOf(entries: Entry[]): { from: number; to: number } {
  let from = 8
  let to = 20
  for (const e of entries) {
    if (e.allDay) continue
    from = Math.min(from, Math.floor(e.startSlot / 6))
    to = Math.max(to, Math.ceil(e.endSlot / 6))
  }
  return { from, to: Math.min(24, to) }
}
