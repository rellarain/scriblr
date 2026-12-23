import type { PlanItem, PlanKind, PlanPriority, PlanStatus } from './planTypes'

// Pure helpers for the Project Plan's pages.

export const KIND_LABEL: Record<PlanKind, string> = { task: 'Task', process: 'Process', procedure: 'Procedure', routine: 'Routine' }
export const STATUS_LABEL: Record<PlanStatus, string> = { todo: 'To do', claimed: 'Claimed', inProgress: 'In progress', done: 'Done' }
export const PRIORITY_LABEL: Record<PlanPriority, string> = { urgent: 'Urgent', high: 'High', normal: 'Normal', low: 'Low' }
export const STATUSES: PlanStatus[] = ['todo', 'claimed', 'inProgress', 'done']
export const PRIORITIES: PlanPriority[] = ['urgent', 'high', 'normal', 'low']
const PRIORITY_RANK: Record<PlanPriority, number> = { urgent: 0, high: 1, normal: 2, low: 3 }

// What each kind may hold (as the server checks it).
export const HOLDS: Record<PlanKind, PlanKind[]> = { procedure: ['process', 'task'], process: ['task'], task: [], routine: [] }
// What may be added at the top of a node's plan.
export const TOP_KINDS: PlanKind[] = ['procedure', 'process', 'task', 'routine']

// The items of one level of a node's plan, in order.
export const childrenOf = (items: PlanItem[], nodeId: string, parentId: string | null): PlanItem[] =>
  items.filter(i => i.nodeId === nodeId && i.parentId === parentId).sort((a, b) => a.order - b.order)

export function descendantsOf(items: PlanItem[], id: string): PlanItem[] {
  const out: PlanItem[] = []
  const stack = [id]
  while (stack.length) {
    const pid = stack.pop()!
    for (const i of items) if (i.parentId === pid) { out.push(i); stack.push(i.id) }
  }
  return out
}

// How far a process or procedure has got: its tasks done of its tasks (null with none).
export function progressOf(items: PlanItem[], id: string): { done: number; total: number } | null {
  const tasks = descendantsOf(items, id).filter(i => i.kind === 'task' || i.kind === 'routine')
  return tasks.length ? { done: tasks.filter(t => t.status === 'done').length, total: tasks.length } : null
}

// Items per node (for the tree's counts), open ones only.
export function openCounts(items: PlanItem[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const i of items) if (i.status !== 'done') out.set(i.nodeId, (out.get(i.nodeId) ?? 0) + 1)
  return out
}

// The new order of a level after moving `id` before `beforeId` (null: last).
export function movedBefore(ids: string[], id: string, beforeId: string | null): string[] {
  const rest = ids.filter(x => x !== id)
  const at = beforeId === null ? rest.length : rest.indexOf(beforeId)
  return at < 0 ? ids : [...rest.slice(0, at), id, ...rest.slice(at)]
}

const byUrgency = (a: PlanItem, b: PlanItem) =>
  PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.title.localeCompare(b.title)

// My work: what came up to me (someone's work past its SLA that I must do or hand out); what is mine (assigned to me or claimed
// by me) and not done, most urgent first; what I could claim (nobody's, or my team's or department's, not done); what I finished.
export function myWork(items: PlanItem[], me: string): { cameUp: PlanItem[]; mine: PlanItem[]; open: PlanItem[]; done: PlanItem[] } {
  const isMine = (i: PlanItem) => (i.assignee?.kind === 'staff' && i.assignee.id === me) || i.claimedBy === me
  const cameUp = (i: PlanItem) => !!i.sla?.late && i.sla.to === me && i.status !== 'done' && !isMine(i)
  const work = (i: PlanItem) => i.kind !== 'procedure' && i.kind !== 'process'
  return {
    cameUp: items.filter(cameUp).sort(byUrgency),
    mine: items.filter(i => isMine(i) && i.status !== 'done').sort(byUrgency),
    open: items.filter(i => !isMine(i) && !cameUp(i) && i.status !== 'done' && work(i) && ((!i.assignee && !i.claimedBy) || i.mineToClaim)).sort(byUrgency),
    done: items.filter(i => isMine(i) && i.status === 'done').sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '')),
  }
}

// How long assigned work has left under its SLA, in words ("3 h left", "2 days late"); null with no clock.
export function slaLeft(item: PlanItem, now: number = Date.now()): string | null {
  if (!item.sla) return null
  const ms = Date.parse(item.sla.dueAt) - now
  const h = Math.round(Math.abs(ms) / 3_600_000)
  const span = h >= 48 ? `${Math.round(h / 24)} days` : `${h} h`
  return ms >= 0 ? `${span} left` : `${span} late`
}

// The Board's columns.
export function boardColumns(items: PlanItem[]): Record<PlanStatus, PlanItem[]> {
  const out: Record<PlanStatus, PlanItem[]> = { todo: [], claimed: [], inProgress: [], done: [] }
  for (const i of items) out[i.status].push(i)
  for (const s of STATUSES) out[s].sort(byUrgency)
  return out
}

// The next status along (Done stays done).
export const nextStatus = (s: PlanStatus): PlanStatus => STATUSES[Math.min(STATUSES.indexOf(s) + 1, STATUSES.length - 1)]

// --- the Timeline ---------------------------------------------------------------

const DAY = 86_400_000
const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`)
export const addDays = (d: string, n: number) => new Date(toMs(d) + n * DAY).toISOString().slice(0, 10)
export const daysBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY)

