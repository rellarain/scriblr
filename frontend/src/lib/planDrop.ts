import { type PlanItem } from './facets'

// A step that follows another cannot be ticked until that one is (done once, or ticked on the day).
export function isLocked(item: PlanItem, items: PlanItem[], isDone: (i: PlanItem) => boolean): boolean {
  if (!item.afterId) return false
  const before = items.find(i => i.id === item.afterId)
  return !!before && !isDone(before)
}
