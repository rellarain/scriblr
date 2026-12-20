import type { Phase, Planner, Recurrence } from '../../../../../lib/facets'
import { daysBetween } from '../../../../../lib/projection'
import { dayText } from './parts'

// The plan's phases as lines of one chart: where each is along the days they cover together, how far it is by what is on its checklists, and what is said of it.

export interface PhaseLine { phase: Phase; left: number; width: number; dated: boolean; done: number; all: number; late: boolean; say: string }

// What is to be done for a phase: the items tagged with it, and those on a checklist of it.
export function itemsOfPhase(plan: Planner, phaseId: string) {
  const lists = new Set((plan.checklists ?? []).filter(l => l.phaseId === phaseId).map(l => l.id))
  return plan.items.filter(i => !i.exercise && (i.phaseId === phaseId || (i.listId != null && lists.has(i.listId))))
}

export function phaseLines(plan: Planner, today: string): { lines: PhaseLine[]; now: number | null } {
  const days = plan.phases.flatMap(p => [p.start, p.end]).filter((d): d is string => !!d).sort()
  const first = days[0], last = days[days.length - 1], span = first && last ? Math.max(1, daysBetween(first, last) + 1) : 1
  const at = (d: string) => (first ? (daysBetween(first, d) / span) * 100 : 0)
  const when = (p: Phase) => p.start ?? p.end ?? '9999-12-31'
  const lines = [...plan.phases].sort((a, b) => when(a).localeCompare(when(b)) || a.order - b.order).map(phase => {
    const { start, end, status } = phase, from = start ?? end, to = end ?? start
    const items = itemsOfPhase(plan, phase.id), done = items.filter(i => i.doneOn).length
    const late = status !== 'done' && !!end && end < today
    const dates = status === 'done' ? `Done${end ? ` ${dayText(end)}` : ''}` : late ? `Was to be done by ${dayText(end!)}` : start && end ? `${dayText(start)} to ${dayText(end)}` : start ? `From ${dayText(start)}` : end ? `By ${dayText(end)}` : 'No dates yet'
    return {
      phase, dated: !!from, left: from ? at(from) : 0, width: from && to ? Math.max(1.5, (Math.max(1, daysBetween(from, to) + 1) / span) * 100) : 0, done, all: items.length, late,
      say: [dates, items.length ? `${done} of ${items.length} done` : ''].filter(Boolean).join(', '),
    }
  })
  return { lines, now: first && last && today >= first && today <= last ? at(today) : null }
}

const NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const many = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`
// How a routine comes round, in words.
export function cadence(rec: Recurrence): string {
  const until = rec.until ? `, until ${dayText(rec.until)}` : ''
  if (rec.kind === 'once') return `Once, ${dayText(rec.anchor)}`
  if (rec.kind === 'interval') return `${rec.rangeMax && rec.rangeMax > rec.every ? `${rec.every} to ${many(rec.rangeMax, rec.unit)}` : many(rec.every, rec.unit)} after the last time${until}`
  if (rec.kind === 'daily') return `${rec.every === 1 ? 'Every day' : `Every ${many(rec.every, 'day')}`}${until}`
  const days = rec.days.join() === '0,1,2,3,4' ? 'Weekdays' : rec.days.map(d => NAMES[d]).join(', ')
  return `${days}${rec.every > 1 ? `, every ${many(rec.every, 'week')}` : ''}${until}`
}
