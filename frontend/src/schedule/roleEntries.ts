import { blockEntries, helperEntries, planEntries, readingDues, ROLE_LABEL, ROLES, SLOTS_A_DAY, timeOfSlot, writingEntries, type Entry, type RoleKey } from './roleCalendar'
import type { useRoleSources } from './useRoleSources'

type RoleSources = ReturnType<typeof useRoleSources>

// Every role's entries from `from` to `to` (dates), for the roles `on` lets through: what the Schedule console draws, and the UUI bar's
// Schedule strip shows for today.
export function roleEntries({ calendar, reader, plan, me, writing }: RoleSources, on: (r: RoleKey) => boolean, from: string, to: string): Entry[] {
  const out: Entry[] = []
  out.push(...blockEntries(calendar.blocks.filter(b => on(b.role)), from, to))
  if (on('writing')) out.push(...writingEntries(writing.owners, from, to))
  if (on('helper') && me) out.push(...helperEntries([{ week: 'this', value: me.thisWeek }, { week: 'next', value: me.nextWeek }], from, to))
  if (on('reading') && reader.reader?.holdings) out.push(...readingDues(reader.reader.holdings, id => reader.bookById(id)?.title ?? 'a book', from, to))
  if (on('admin') && plan.view?.items) out.push(...planEntries(plan.view.items, plan.view.me, from, to))
  return out
}

// A run of ten-minute slots one role holds on a day: from `start` up to (not including) `end`.
export interface StripRun { role: RoleKey; start: number; end: number }

// The day's timed entries as runs across its 144 ten-minute slots (whole-day entries take none). Where entries overlap, the role first in
// ROLES order (writing, reading, learning, helper, admin) holds the slot.
export function stripRuns(entries: Entry[], date: string): StripRun[] {
  const slots: (RoleKey | null)[] = Array(SLOTS_A_DAY).fill(null)
  for (const role of [...ROLES].reverse()) {
    for (const e of entries) {
      if (e.role !== role || e.date !== date || e.allDay) continue
      for (let s = Math.max(0, e.startSlot); s < Math.min(SLOTS_A_DAY, e.endSlot); s++) slots[s] = role
    }
  }
  const runs: StripRun[] = []
  slots.forEach((role, s) => {
    const last = runs[runs.length - 1]
    if (role && last && last.role === role && last.end === s) last.end = s + 1
    else if (role) runs.push({ role, start: s, end: s + 1 })
  })
  return runs
}

// What the strip says to a screen reader: each block of the day, by role and time.
export function stripSummary(runs: StripRun[]): string {
  if (runs.length === 0) return 'nothing scheduled'
  return runs.map(r => `${ROLE_LABEL[r.role]} ${timeOfSlot(r.start)} to ${timeOfSlot(r.end)}`).join(', ')
}
