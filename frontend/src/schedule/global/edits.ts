// Changes the Schedule makes to a plan or to the writer's own items (pure: each returns a new copy).

import type { Item, Occurrence, OccurrenceStatus } from '../../api/scheduleApi'

interface HasItems { items: Item[]; occurrences: Occurrence[] }

export function changeItem<T extends HasItems>(plan: T, itemId: string, change: (item: Item) => Item): T {
  return { ...plan, items: plan.items.map(i => (i.id === itemId ? change(i) : i)) }
}

export function addItem<T extends HasItems>(plan: T, item: Item): T {
  return { ...plan, items: [...plan.items, item] }
}

/** A step of a process or checklist ticked or unticked (on `today`); the whole is done when every step is. */
export function tickStep<T extends HasItems>(plan: T, itemId: string, step: number, today: string): T {
  return changeItem(plan, itemId, item => {
    const steps = item.steps.map((s, k) => (k === step ? { ...s, done: !s.done, doneOn: s.done ? null : today } : s))
    const all = steps.length > 0 && steps.every(s => s.done)
    return { ...item, steps, done: all ? item.done ?? today : null }
  })
}

/** A task (or a whole process or checklist) done on `day`, or not done. */
export function setDone<T extends HasItems>(plan: T, itemId: string, day: string | null): T {
  return changeItem(plan, itemId, item => ({ ...item, done: day }))
}

/** One time of a repeating item (the day it was due) marked done or skipped, or cleared. A routine's steps done that time ride along. */
export function markTime<T extends HasItems>(plan: T, itemId: string, due: string, status: OccurrenceStatus | null, today: string, steps: string[] = []): T {
  const others = plan.occurrences.filter(o => !(o.itemId === itemId && o.date === due))
  const was = plan.occurrences.find(o => o.itemId === itemId && o.date === due)
  if (status === null) return was?.movedTo ? { ...plan, occurrences: [...others, { ...was, status: 'moved', doneOn: null, steps: [] }] } : { ...plan, occurrences: others }
  const occ: Occurrence = {
    itemId, date: due, status, doneOn: status === 'done' ? today : null, movedTo: was?.movedTo ?? null, time: was?.time ?? null, steps, minutes: was?.minutes ?? null,
  }
  return { ...plan, occurrences: [...others, occ] }
}

/** A routine's step ticked for one time of it: started while some are done, done when all are, cleared when none is (unless it was moved). */
export function tickTimeStep<T extends HasItems>(plan: T, itemId: string, due: string, stepId: string, today: string): T {
  const was = plan.occurrences.find(o => o.itemId === itemId && o.date === due)
  const steps = was?.steps.includes(stepId) ? was.steps.filter(s => s !== stepId) : [...(was?.steps ?? []), stepId]
  const item = plan.items.find(i => i.id === itemId)
  const all = !!item && item.steps.length > 0 && item.steps.every(s => steps.includes(s.id))
  const others = plan.occurrences.filter(o => !(o.itemId === itemId && o.date === due))
  if (!steps.length && !was?.movedTo) return { ...plan, occurrences: others }
  const status: OccurrenceStatus = all ? 'done' : steps.length ? 'started' : 'moved'
  const occ: Occurrence = {
    itemId, date: due, status, doneOn: all ? today : null, movedTo: was?.movedTo ?? null, time: was?.time ?? null, steps, minutes: was?.minutes ?? null,
  }
  return { ...plan, occurrences: [...others, occ] }
}

/** A new id for something made: its kind and a stamp. */
export const freshId = (kind: string): string => `${kind}_${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`
