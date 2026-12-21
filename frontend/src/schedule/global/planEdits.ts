// What the focused timeline and the phase editor change in a plan (docs/requirements/schedule-v1.md, The timeline; roadmap GS7). Pure: each takes
// a plan and returns a new one, or says why it cannot (a `Refusal`), so a drag that would break the plan is answered in words, not done.

import {
  ONGOING_LANE, emptyPhase, milestoneKey, splitKey, type Item, type Lane, type Milestone, type Phase, type SchedulePlan,
} from '../../api/scheduleApi'
import { addDays } from '../../lib/schedule/dates'
import type { PhaseSpan } from '../../lib/schedule/spans'

export interface Refusal { refused: string }
export type Edit = SchedulePlan | Refusal
export const refused = (e: Edit): e is Refusal => 'refused' in e

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** A phase's id from its title (backend schedule_rules.suggest_id): the initials of its words when it has several, else its first letter and a
 * later one; kept unique. */
export function suggestPhaseId(title: string, taken: Iterable<string>): string {
  const used = new Set(taken)
  const words = title.match(/[A-Za-z]+/g) ?? []
  const letters = words.join('').toUpperCase()
  const first = letters.slice(0, 1) || 'P'
  const tried: string[] = []
  if (words.length > 1) {
    tried.push(words.slice(0, 3).map(w => w[0]).join('').toUpperCase(), words.slice(0, 2).map(w => w[0]).join('').toUpperCase())
  }
  for (const c of letters.slice(1)) tried.push(first + c)
  for (const c of LETTERS) tried.push(first + c)
  for (const a of LETTERS) for (const b of LETTERS) tried.push(first + a + b)
  return tried.find(t => t && !used.has(t)) ?? first
}

const phaseOf = (plan: SchedulePlan, id: string) => plan.phases.find(p => p.id === id)
const withPhase = (plan: SchedulePlan, id: string, change: (p: Phase) => Phase): SchedulePlan =>
  ({ ...plan, phases: plan.phases.map(p => (p.id === id ? change(p) : p)) })

export const updatePhase = withPhase

/** The phases a phase waits for, directly or through others (by its `after` milestones and the end it shares). */
export function waitsFor(plan: SchedulePlan, id: string): Set<string> {
  const out = new Set<string>()
  const walk = (pid: string) => {
    const p = phaseOf(plan, pid)
    if (!p) return
    for (const key of [...p.after, ...(p.shareEnd ? [p.shareEnd] : [])]) {
      const owner = splitKey(key)?.phaseId
      if (owner && !out.has(owner)) { out.add(owner); walk(owner) }
    }
  }
  walk(id)
  return out
}

/** A phase moved along by `days`: its start (when it has a day of its own) and its deadline and review with it. */
export function movePhase(plan: SchedulePlan, id: string, days: number): Edit {
  const p = phaseOf(plan, id)
  if (!p) return plan
  if (p.done) return { refused: `${p.id} is done: it stays where it was.` }
  if (!p.start && p.deadline.kind === 'free') return { refused: `${p.id} follows ${p.after.join(', ') || 'the phase before it'} and ends when its work is done: move what it follows, or its items.` }
  return withPhase(plan, id, q => ({
    ...q, start: q.start ? addDays(q.start, days) : null,
    deadline: { ...q.deadline, date: q.deadline.date ? addDays(q.deadline.date, days) : null, review: q.deadline.review ? addDays(q.deadline.review, days) : null },
  }))
}

/** A phase's end dragged to `date` (a week after its start at the least); its review kept before it. */
export function setPhaseEnd(plan: SchedulePlan, id: string, date: string, start: string): Edit {
  const p = phaseOf(plan, id)
  if (!p) return plan
  if (p.shareEnd) return { refused: `${p.id} ends at ${p.shareEnd}, shared with ${splitKey(p.shareEnd)?.phaseId ?? 'another lane'}: move that milestone to move them both.` }
  if (p.deadline.kind === 'free') return { refused: `A free phase ends when its work is done: change its estimate or its items instead.` }
  const least = addDays(start, 7)
  const day = date < least ? least : date
  return withPhase(plan, id, q => ({
    ...q, deadline: { ...q.deadline, kind: q.deadline.kind, date: day, review: q.deadline.review && q.deadline.review > day ? addDays(day, -3) : q.deadline.review },
  }))
}

/** A milestone (not the last) moved along its phase, to share `f` of it (kept off the ends). */
export function moveMilestone(plan: SchedulePlan, id: string, n: number, f: number): Edit {
  const p = phaseOf(plan, id)
  const m = p?.milestones.find(x => x.n === n)
  if (!p || !m) return plan
  if (m.reached) return { refused: `${milestoneKey(p.id, n)} was reached on ${m.reached}: it stays there.` }
  const at = Math.max(0.05, Math.min(0.95, f))
  return withPhase(plan, id, q => ({ ...q, milestones: q.milestones.map(x => (x.n === n ? { ...x, at, date: x.locked ? x.date : null } : x)) }))
}

/** `targetId` made to end at another lane's milestone `key`, shared: one date for both, reached when both are, gating both. */
export function shareMilestone(plan: SchedulePlan, key: string, targetId: string, reached = false): Edit {
  const parts = splitKey(key)
  const owner = parts && phaseOf(plan, parts.phaseId)
  const target = phaseOf(plan, targetId)
  if (!owner || !target || !parts) return { refused: 'Drop it on a phase in the next lane to share it.' }
  if (target.id === owner.id) return plan
  if (reached || owner.milestones.find(m => m.n === parts.n)?.reached) return { refused: `${key} was reached already: a milestone still to come can be shared.` }
  if ((target.laneId ?? '') === (owner.laneId ?? '')) return { refused: `${target.id} is in the same lane: a milestone is shared across lanes.` }
  if (target.done) return { refused: `${target.id} is done: it cannot end anywhere else.` }
  if (waitsFor(plan, owner.id).has(target.id) || target.after.some(k => splitKey(k)?.phaseId === owner.id)) {
    return { refused: `${target.id} and ${owner.id} already wait for one another: sharing ${key} would make a loop.` }
  }
  return withPhase(plan, target.id, q => ({ ...q, shareEnd: key }))
}

/** A phase's end no longer shared. */
export const unshare = (plan: SchedulePlan, id: string): SchedulePlan => withPhase(plan, id, q => ({ ...q, shareEnd: null }))

/** `targetId` made to start the day after milestone `key` is reached. */
export function linkAfter(plan: SchedulePlan, key: string, targetId: string): Edit {
  const owner = phaseOf(plan, splitKey(key)?.phaseId ?? '')
  const target = phaseOf(plan, targetId)
  if (!owner || !target) return { refused: 'Drag the dot onto a phase to make it start there.' }
  if (owner.id === target.id) return plan
  if (target.done) return { refused: `${target.id} is done.` }
  if (waitsFor(plan, owner.id).has(target.id)) return { refused: `${owner.id} waits for ${target.id}: ${target.id} cannot also wait for it.` }
  return withPhase(plan, target.id, q => ({ ...q, after: [key], start: null }))
}

/** An item moved into a phase, on a row of its own, early in it. */
export function moveItemToPhase(plan: SchedulePlan, itemId: string, phaseId: string): Edit {
  const item = plan.items.find(i => i.id === itemId)
  if (!item || !phaseOf(plan, phaseId)) return plan
  if (item.phaseId === phaseId) return plan
  const rows = plan.items.filter(i => i.phaseId === phaseId).map(i => i.row)
  return {
    ...plan, items: plan.items.map(i => (i.id === itemId
      ? { ...i, phaseId, laneId: null, at: [0.05, Math.max(0.2, Math.min(0.6, i.at[1] - i.at[0] + 0.05))] as [number, number], row: rows.length ? Math.max(...rows) + 1 : 0 }
      : i)),
  }
}

/** An item moved along its phase, keeping its length, to start at `f`; or to another row. */
export function placeItem(plan: SchedulePlan, itemId: string, f: number, row?: number): SchedulePlan {
  return {
    ...plan, items: plan.items.map(i => {
      if (i.id !== itemId) return i
      const len = i.at[1] - i.at[0]
      const a = Math.max(0, Math.min(1 - len, f))
      return { ...i, at: [a, a + len] as [number, number], row: row ?? i.row }
    }),
  }
}

/** A new lane, at the end. */
export function addLane(plan: SchedulePlan, title: string, separate = false): { plan: SchedulePlan; lane: Lane } {
  const taken = new Set(plan.lanes.map(l => l.id))
  let id = `lane_${(title.toLowerCase().match(/[a-z0-9]+/g) ?? ['new']).join('_').slice(0, 24) || 'new'}`
  for (let k = 2; taken.has(id); k += 1) id = `${id.replace(/_\d+$/, '')}_${k}`
  const lane: Lane = { id, title: title.trim() || 'A lane', hue: null, separate, order: plan.lanes.length }
  return { plan: { ...plan, lanes: [...plan.lanes, lane] }, lane }
}

/** A new phase at the end of a lane: after the lane's last phase (its last milestone), else from `today`. */
export function addPhase(plan: SchedulePlan, laneId: string, title: string, today: string): { plan: SchedulePlan; phase: Phase } {
  const mine = plan.phases.filter(p => p.laneId === laneId).sort((a, b) => a.order - b.order)
  const last = mine[mine.length - 1]
  const phase: Phase = {
    ...emptyPhase(suggestPhaseId(title, plan.phases.map(p => p.id)), title.trim() || 'A phase'),
    laneId, order: last ? last.order + 1 : 0, stack: 0,
    start: last ? null : today, after: last ? [milestoneKey(last.id, Math.max(...last.milestones.map(m => m.n), 1))] : [],
    milestones: [{ n: 1, title: 'Done', at: null, date: null, locked: false, reached: null, conditions: [] }],
  }
  return { plan: { ...plan, phases: [...plan.phases, phase] }, phase }
}

/** A copy of a phase after its last round: its deadline free, its milestones and items fresh, its id from its title's letters. */
export function copyPhase(plan: SchedulePlan, id: string, span: PhaseSpan | null, today: string): { plan: SchedulePlan; phase: Phase } | Refusal {
  const p = phaseOf(plan, id)
  if (!p) return { refused: 'That phase is gone.' }
  const lastEnd = span ? span.rounds.reduce((d, r) => (r.end > d ? r.end : d), span.end) : today
  const newId = suggestPhaseId(p.title, plan.phases.map(x => x.id))
  const copy: Phase = {
    ...p, id: newId, start: addDays(lastEnd, 1), after: [], shareEnd: null, done: null, repeat: null, order: p.order + 0.5,
    deadline: { kind: 'free', date: null, review: null },
    milestones: p.milestones.map((m): Milestone => ({ ...m, reached: null, date: null, locked: false })),
    aims: p.aims.map(a => ({ ...a, done: false, week: null })),
  }
  let k = 0
  const items: Item[] = plan.items.filter(i => i.phaseId === id).map(i => ({
    ...i, id: `${i.id}_${newId.toLowerCase()}${(k += 1)}`, phaseId: newId, done: null,
    steps: i.steps.map(s => ({ ...s, done: false, doneOn: null, date: null })),
  }))
  const phases = [...plan.phases, copy].filter(x => x.laneId === p.laneId).sort((a, b) => a.order - b.order)
  const order = new Map(phases.map((x, j) => [x.id, j]))
  return {
    plan: { ...plan, phases: [...plan.phases, copy].map(x => (order.has(x.id) ? { ...x, order: order.get(x.id)! } : x)), items: [...plan.items, ...items] },
    phase: { ...copy, order: order.get(copy.id)! },
  }
}

/** A phase swapped with the one before (-1) or after (1) it in its lane's order; a phase that has started stays where it is. */
export function swapPhase(plan: SchedulePlan, id: string, dir: -1 | 1, started: (id: string) => boolean): Edit {
  const p = phaseOf(plan, id)
  if (!p) return plan
  const mine = plan.phases.filter(x => x.laneId === p.laneId).sort((a, b) => a.order - b.order)
  const k = mine.findIndex(x => x.id === id)
  const other = mine[k + dir]
  if (!other) return { refused: dir < 0 ? `${p.id} is first in its lane.` : `${p.id} is last in its lane.` }
  if (started(p.id) || started(other.id)) return { refused: `${started(p.id) ? p.id : other.id} has started: it stays where it is.` }
  // The two trade places in the chain: what each started after, and their order.
  const swap = (x: Phase): Phase => {
    if (x.id === p.id) return { ...x, order: other.order, after: other.after.filter(key => splitKey(key)?.phaseId !== p.id), start: other.start }
    if (x.id === other.id) return { ...x, order: p.order, after: p.after.filter(key => splitKey(key)?.phaseId !== other.id), start: p.start }
    return x
  }
  let phases = plan.phases.map(swap)
  // The later of the two now follows the earlier one, and what followed the pair follows the new later one.
  const [first, second] = dir < 0 ? [p.id, other.id] : [other.id, p.id]
  const wasLater = dir < 0 ? p.id : other.id
  const lastOf = (pid: string) => milestoneKey(pid, Math.max(1, ...phases.find(x => x.id === pid)!.milestones.map(m => m.n)))
  const firstKey = lastOf(first), secondKey = lastOf(second)
  phases = phases.map(x => {
    if (x.id === second) return x.start ? x : { ...x, after: [firstKey] }
    if (x.id === first || x.laneId !== p.laneId) return x
    return x.after.some(k => splitKey(k)?.phaseId === wasLater) ? { ...x, after: x.after.map(k => (splitKey(k)?.phaseId === wasLater ? secondKey : k)) } : x
  })
  return { ...plan, phases }
}

/** A phase taken out: its items stay in the project, in its lane with no phase; what waited for it waits for nothing (it opens). */
export function deletePhase(plan: SchedulePlan, id: string): SchedulePlan {
  const p = phaseOf(plan, id)
  if (!p) return plan
  const lane = p.laneId ?? ONGOING_LANE
  const hasLane = plan.lanes.some(l => l.id === lane)
  const gone = (key: string) => splitKey(key)?.phaseId === id
  return {
    ...plan,
    lanes: hasLane ? plan.lanes : [...plan.lanes, { id: lane, title: 'Ongoing', hue: null, separate: true, order: plan.lanes.length }],
    phases: plan.phases.filter(x => x.id !== id).map(x => ({ ...x, after: x.after.filter(k => !gone(k)), shareEnd: x.shareEnd && gone(x.shareEnd) ? null : x.shareEnd })),
    items: plan.items.map(i => (i.phaseId === id ? { ...i, phaseId: null, laneId: lane } : i)),
  }
}

/** A phase's id changed, and every milestone key that names it. */
export function renamePhaseId(plan: SchedulePlan, id: string, to: string): Edit {
  const next = to.toUpperCase()
  if (!/^[A-Z]{1,3}$/.test(next)) return { refused: 'An id is one to three letters.' }
  if (next === id) return plan
  if (plan.phases.some(p => p.id === next)) return { refused: `${next} is taken in this project.` }
  const key = (k: string) => { const s = splitKey(k); return s && s.phaseId === id ? milestoneKey(next, s.n) : k }
  return {
    ...plan,
    phases: plan.phases.map(p => ({ ...p, id: p.id === id ? next : p.id, after: p.after.map(key), shareEnd: p.shareEnd ? key(p.shareEnd) : null })),
    items: plan.items.map(i => (i.phaseId === id ? { ...i, phaseId: next } : i)),
  }
}

/** A milestone added before the phase's last one (numbered after the highest), or taken out (never the last). */
export function addMilestone(plan: SchedulePlan, id: string, title: string): SchedulePlan {
  return withPhase(plan, id, p => {
    const n = Math.max(0, ...p.milestones.map(m => m.n)) + 1
    const last = p.milestones[p.milestones.length - 1]
    const before = p.milestones.slice(0, -1)
    const m: Milestone = { n, title: title.trim() || 'A stage', at: null, date: null, locked: false, reached: null, conditions: [] }
    return { ...p, milestones: last ? [...before, m, last] : [m] }
  })
}

export function removeMilestone(plan: SchedulePlan, id: string, n: number): Edit {
  const p = phaseOf(plan, id)
  if (!p) return plan
  if (p.milestones.length <= 1) return { refused: 'A phase keeps its last milestone: it is where the phase ends.' }
  const key = milestoneKey(id, n)
  if (plan.phases.some(x => x.after.includes(key) || x.shareEnd === key)) return { refused: `${key} is what another phase waits for or ends at: change that first.` }
  return withPhase(plan, id, q => ({ ...q, milestones: q.milestones.filter(m => m.n !== n) }))
}
