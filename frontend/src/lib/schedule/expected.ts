// Expected times (docs/requirements/schedule-v1.md, The library): an item made from a template expects what the template has learnt. Once it
// has been done three times, that is the average of its last five times; before then, the time the writer gave it.

import type { Item, LibraryEntry } from '../../api/scheduleApi'

export const LEARN_AFTER = 3
export const LEARN_FROM = 5

/** What a template has learnt to expect, in minutes; null before it has been done three times. */
export function learnt(entry: LibraryEntry | null | undefined): number | null {
  if (!entry || entry.timesDone < LEARN_AFTER || !entry.durations.length) return null
  const last = entry.durations.slice(-LEARN_FROM)
  return Math.round(last.reduce((a, b) => a + b, 0) / last.length)
}

/** An item's expected minutes: its template's learnt time, else its own. */
export function expectedMinutes(item: Item, library: LibraryEntry[]): number | null {
  const entry = item.templateId ? library.find(e => e.id === item.templateId) : null
  return learnt(entry) ?? item.estimateMinutes
}

/** A template after one more time done, which took `minutes`. */
export function recordTime(entry: LibraryEntry, minutes: number): LibraryEntry {
  return { ...entry, timesDone: entry.timesDone + 1, durations: [...entry.durations, Math.max(0, Math.round(minutes))].slice(-LEARN_FROM) }
}
