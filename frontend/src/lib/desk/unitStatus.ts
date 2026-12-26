import { UNIT_STATUSES, type ChapterStatus, type UnitStatus } from '../../api/types'

// How far a unit of the outline has come (the Writer as a desk, D1), read from the work: empty; sketched, with a summary or a plotpoint; drafted, with
// text; revised, once it has text and every note on it is resolved; and done, which only the writer says. One said by hand holds until it is cleared.
// The bookcase's chapters had idea and outlined (bookcase/outline/chapterStatus.ts): they read as empty and sketched, as the backend's upgrade
// writes them (desk_rules.py).

export const STATUS_NAME: Record<UnitStatus, string> = { empty: 'Empty', sketched: 'Sketched', drafted: 'Drafted', revised: 'Revised', done: 'Done' }

const LEGACY: Partial<Record<ChapterStatus, UnitStatus>> = { idea: 'empty', outlined: 'sketched' }
const isUnitStatus = (s: string): s is UnitStatus => (UNIT_STATUSES as readonly string[]).includes(s)
// A status as the desk says it (none for none, or for a word it does not know).
export function fromLegacy(status: ChapterStatus | UnitStatus | null | undefined): UnitStatus | null {
  if (!status) return null
  return isUnitStatus(status) ? status : LEGACY[status] ?? null
}

// The other way, for the bookcase while both are built: a status said in the desk's words as the bookcase reads it (done is revised).
const BOOKCASE: Record<UnitStatus, ChapterStatus> = { empty: 'idea', sketched: 'outlined', drafted: 'drafted', revised: 'revised', done: 'revised' }
export function toChapterStatus(status: ChapterStatus | UnitStatus | null | undefined): ChapterStatus | null {
  if (!status) return null
  return status === 'idea' || status === 'outlined' ? status : isUnitStatus(status) ? BOOKCASE[status] : null
}

export interface UnitWork {
  // What the writer said by hand (the node's `status`), if anything.
  byHand?: ChapterStatus | UnitStatus | null
  // Its one-line summary, the plotpoints placed on it, and the words of its text.
  summary?: string
  points?: number
  words?: number
  // The notes on it (its passages and itself), resolved or not.
  notes?: ReadonlyArray<{ resolvedAt: string | null }>
}

export function unitStatus(work: UnitWork): { status: UnitStatus; byHand: boolean } {
  const said = fromLegacy(work.byHand)
  if (said) return { status: said, byHand: true }
  const read = (status: UnitStatus) => ({ status, byHand: false })
  if ((work.words ?? 0) > 0) {
    const notes = work.notes ?? []
    return read(notes.length > 0 && notes.every(n => n.resolvedAt) ? 'revised' : 'drafted')
  }
  return read((work.summary ?? '').trim() || (work.points ?? 0) > 0 ? 'sketched' : 'empty')
}

// How many of each: what a chapter, a book and the project show of what is inside them.
export function statusCounts(statuses: readonly UnitStatus[]): Record<UnitStatus, number> {
  const out: Record<UnitStatus, number> = { empty: 0, sketched: 0, drafted: 0, revised: 0, done: 0 }
  for (const s of statuses) out[s] += 1
  return out
}

// A chapter's or a book's own status from what is inside it: as far as the least far of them, but begun (sketched) as soon as any one is.
// With nothing inside there is nothing to sum (none): its own work says it.
export function sumStatus(inside: readonly UnitStatus[]): UnitStatus | null {
  if (!inside.length) return null
  const rank = (s: UnitStatus) => UNIT_STATUSES.indexOf(s)
  const least = inside.reduce((a, b) => (rank(b) < rank(a) ? b : a))
  return least === 'empty' && inside.some(s => s !== 'empty') ? 'sketched' : least
}

// The share of the units that are at least this far (0 to 1; 0 for none): the title line's bars.
export function shareAt(inside: readonly UnitStatus[], atLeast: UnitStatus): number {
  if (!inside.length) return 0
  const floor = UNIT_STATUSES.indexOf(atLeast)
  return inside.filter(s => UNIT_STATUSES.indexOf(s) >= floor).length / inside.length
}
