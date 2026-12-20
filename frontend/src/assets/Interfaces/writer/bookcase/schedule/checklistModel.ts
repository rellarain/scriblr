import type { Checklist, PlanItem, Planner, Routine } from '../../../../../lib/facets'
import { routineWindow } from '../../../../../lib/recurrence'

// The checklists of a plan: its named lists in their order, after the one for what is on none ("To do"). An item is on one list, in its place there.

export const TODO = null
export const EXERCISES = 'list_exercises'
export interface ListView { id: string | null; name: string; list: Checklist | null; items: PlanItem[] }

const byPlace = (a: PlanItem, b: PlanItem) => (a.order ?? 0) - (b.order ?? 0)

export function listsOf(plan: Planner): ListView[] {
  const lists = [...(plan.checklists ?? [])].sort((a, b) => a.order - b.order)
  const known = new Set(lists.map(l => l.id))
  const on = (id: string | null) => plan.items.filter(i => (i.listId && known.has(i.listId) ? i.listId : null) === id).sort(byPlace)
  const loose = on(TODO)
  return [
    ...(loose.length > 0 || lists.length === 0 ? [{ id: TODO, name: 'To do', list: null, items: loose }] : []),
    ...lists.map(list => ({ id: list.id, name: list.name.trim() || 'Untitled list', list, items: on(list.id) })),
  ]
}

// What a list shows: an item done before today is put away (a list used again keeps all of its).
export const isOver = (item: PlanItem, view: ListView, today: string) => !view.list?.reusable && item.doneOn !== null && item.doneOn < today

// Is the step before it still to do, on a list done in order?
export const waits = (view: ListView, item: PlanItem, done: (i: PlanItem) => boolean) => !!view.list?.ordered && !done(item) && view.items.slice(0, view.items.indexOf(item)).some(i => !done(i))

// An item put in a place of a list (`before` an item, or at its end), the others making room.
export function placeItem(plan: Planner, itemId: string, listId: string | null, before: string | null): Planner {
  const moving = plan.items.find(i => i.id === itemId)
  if (!moving || before === itemId) return plan
  const target = listsOf(plan).find(l => l.id === listId)?.items.filter(i => i.id !== itemId) ?? []
  const at = before === null ? target.length : Math.max(0, target.findIndex(i => i.id === before))
  const order = new Map([...target.slice(0, at), moving, ...target.slice(at)].map((i, k) => [i.id, k]))
  return { ...plan, items: plan.items.map(i => (order.has(i.id) ? { ...i, order: order.get(i.id)!, ...(i.id === itemId ? { listId } : {}) } : i)) }
}
// One up or down, past what is shown.
export function nudgeItem(plan: Planner, itemId: string, by: -1 | 1): Planner {
  const view = listsOf(plan).find(l => l.items.some(i => i.id === itemId))
  if (!view) return plan
  const at = view.items.findIndex(i => i.id === itemId), to = at + by
  if (to < 0 || to >= view.items.length) return plan
  return placeItem(plan, itemId, view.id, view.items[to + (by > 0 ? 1 : 0)]?.id ?? null)
}

export const lastPlace = (plan: Planner, listId: string | null) => Math.max(-1, ...plan.items.filter(i => (i.listId ?? null) === listId).map(i => i.order ?? 0)) + 1

// The routines that come round today, and those late.
export function routinesDue(plan: Planner, today: string): Routine[] {
  return plan.routines.filter(r => { const s = routineWindow(r, today, plan.restDays).state; return s === 'due' || s === 'inRange' || s === 'overdue' || r.lastDone === today })
}

// A list deleted: what is on it goes with it.
export const withoutList = (plan: Planner, listId: string): Planner => ({ ...plan, checklists: (plan.checklists ?? []).filter(l => l.id !== listId), items: plan.items.filter(i => i.listId !== listId) })
