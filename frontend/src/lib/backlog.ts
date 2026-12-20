import { type PlanItem, type Planner, type Routine } from './facets'
import { isPaused, isRest, patternDays, routineWindow, type RoutineWindow } from './recurrence'

// The task `id` moved to just before `beforeId` (null = the end), within its own list; a place in another list leaves it where it is.
export function moveItem(items: PlanItem[], id: string, beforeId: string | null): PlanItem[] {
  const moving = items.find(i => i.id === id)
  if (!moving || id === beforeId) return items
  if (beforeId !== null && !items.some(i => i.id === beforeId)) return items
  const rest = items.filter(i => i.id !== id)
  const at = beforeId === null ? rest.length : rest.findIndex(i => i.id === beforeId)
  return [...rest.slice(0, at), moving, ...rest.slice(at)]
}

// The days in a range something falls due, for the markers on the calendar: a task on its due day, a routine on each day it comes round (or, one that comes
// round after an interval, on the last day of its range; today once it is overdue).
export interface DueMark { ownerId: string; label: string; kind: 'task' | 'routine' }
export function dueDays(owners: { id: string; planner: Planner }[], from: string, to: string, today: string): Map<string, DueMark[]> {
  const out = new Map<string, DueMark[]>()
  const add = (day: string, mark: DueMark) => { if (day >= from && day <= to) out.set(day, [...(out.get(day) ?? []), mark]) }
  for (const o of owners) {
    for (const i of o.planner.items) if (!i.doneOn && i.dueDate) add(i.dueDate, { ownerId: o.id, label: i.label, kind: 'task' })
    for (const r of o.planner.routines) {
      if (r.recurrence.kind === 'interval') {
        const w = routineWindow(r, today, o.planner.restDays)
        if (w.state === 'paused') continue
        add(w.state === 'overdue' ? today : w.to, { ownerId: o.id, label: r.label, kind: 'routine' })
      } else {
        for (const d of patternDays(r.recurrence, from, to)) if (!isPaused(r.pauses, d) && !isRest(o.planner.restDays, d)) add(d, { ownerId: o.id, label: r.label, kind: 'routine' })
      }
    }
  }
  return out
}
