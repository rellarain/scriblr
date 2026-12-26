import type { UnitStatus } from '../../api/types'
import type { DraftMark } from '../../api/marksApi'
import { statusCounts } from './unitStatus'

// What is left to do in a project, in one place (the Writer as a desk, D1; the Project tab shows it from D10): the placeholders still to fill, the
// loose scenes still to place, where a plotline is intended (assigned) and has no plotpoint yet, the scenes by how far they have come, the open
// notes, and the set-ups with no payoff. Everything here is read from what the project already keeps.

type Mark = Pick<DraftMark, 'id' | 'kind' | 'stale' | 'resolvedAt'> & { pairId?: string | null }
export interface Pair { plotlineId: string; chapterId: string }

export interface LeftFacts {
  // The lowest units in use (the scenes, or what stands for them), with their status and whether they are loose.
  units: ReadonlyArray<{ id: string; status: UnitStatus; loose?: boolean }>
  marks: readonly Mark[]
  // Every note (a flag on a passage, a node or the project).
  notes: ReadonlyArray<{ id: string; resolvedAt: string | null }>
  // Where each plotline is assigned (a chapter it reaches), and where it has a plotpoint placed.
  intended: readonly Pair[]
  placed: readonly Pair[]
}

export interface WhatIsLeft {
  placeholders: string[]
  loose: string[]
  // Assigned, with no plotpoint there yet.
  intended: Pair[]
  byStatus: Record<UnitStatus, number>
  openNotes: string[]
  // Set-ups with no payoff (mark ids).
  unpaid: string[]
  // How many things are left to do, the scenes not yet drafted among them.
  count: number
}

const key = (p: Pair) => `${p.plotlineId}\n${p.chapterId}`

// A placeholder is left while its words are still in the text and it is not marked filled.
export function placeholdersLeft(marks: readonly Mark[]): string[] {
  return marks.filter(m => m.kind === 'placeholder' && !m.stale && !m.resolvedAt).map(m => m.id)
}

// A set-up is paid when it is paired with a payoff whose words are still in the text. One whose own words are gone is no longer a set-up.
export function unpaidSetups(marks: readonly Mark[]): string[] {
  const payoffs = new Set(marks.filter(m => m.kind === 'payoff' && !m.stale).map(m => m.id))
  return marks.filter(m => m.kind === 'setup' && !m.stale && !(m.pairId && payoffs.has(m.pairId))).map(m => m.id)
}

export function intendedOnly(intended: readonly Pair[], placed: readonly Pair[]): Pair[] {
  const has = new Set(placed.map(key))
  const seen = new Set<string>()
  return intended.filter(p => { const k = key(p); if (has.has(k) || seen.has(k)) return false; seen.add(k); return true })
}

export function whatIsLeft(facts: LeftFacts): WhatIsLeft {
  const placeholders = placeholdersLeft(facts.marks)
  const loose = facts.units.filter(u => u.loose).map(u => u.id)
  const intended = intendedOnly(facts.intended, facts.placed)
  const byStatus = statusCounts(facts.units.map(u => u.status))
  const openNotes = facts.notes.filter(n => !n.resolvedAt).map(n => n.id)
  const unpaid = unpaidSetups(facts.marks)
  const count = placeholders.length + loose.length + intended.length + openNotes.length + unpaid.length + byStatus.empty + byStatus.sketched
  return { placeholders, loose, intended, byStatus, openNotes, unpaid, count }
}

// A pass (lib/revisionPasses.ts: a named filter with a done mark for each scene): how many of the scenes it has been through.
export function passDone(pass: { doneIds?: readonly string[] }, unitIds: readonly string[]): { done: number; of: number } {
  const ticked = new Set(pass.doneIds ?? [])
  return { done: unitIds.filter(id => ticked.has(id)).length, of: unitIds.length }
}
