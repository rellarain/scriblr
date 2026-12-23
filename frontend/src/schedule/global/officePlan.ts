// The Office's Project Plan on the global Schedule (docs/requirements/schedule-v1.md, Other interfaces; roadmap GS12): a procedure is a phase
// (its parts its milestones, reached as each is done), the timeline has a lane per assignee, each item's SLA is its expected time and its due
// day the phase's deadline, and a card says who has it (initials) and its status; everyone's helper shifts are on the grid in their lanes.
// Read here, changed on the plan's own pages (a card's Claim and Done are offered where the staff member may). Pure.

import { emptyItem, emptyPhase, emptyPlan, type Item, type Lane, type Milestone, type Phase, type SchedulePlan } from '../../api/scheduleApi'
import { STATUS_LABEL } from '../../plan/planLogic'
import type { Assignee, PlanItem, PlanView } from '../../plan/planTypes'
import type { PersonWeeks } from '../../support/supportTypes'
import { addDays } from '../../lib/schedule/dates'
import { suggestPhaseId } from './planEdits'
import { repeatOf } from './rolePlans'

export const OFFICE_ID = 'office:plan'
const NONE = 'none'
const dayOf = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : null)
const laneKey = (a: Assignee | null) => (a ? `${a.kind}:${a.id}` : NONE)
export const initialsOf = (name: string) => (name.match(/\b\p{L}/gu) ?? []).slice(0, 2).join('').toUpperCase() || '?'

export interface OfficeNames {
  /** An assignee in words: a person, a team or a department. */
  assignee: (a: Assignee) => string
  /** A staff member's name, by id. */
  person: (id: string) => string
}

/** What a card says of who has it and how far it is: the claimer's (else the assignee's) initials and the status. */
export function cardSays(item: PlanItem, names: OfficeNames): string {
  const who = item.claimedBy ? initialsOf(names.person(item.claimedBy)) : item.assignee ? initialsOf(names.assignee(item.assignee)) : ''
  return [who, STATUS_LABEL[item.status].toLowerCase()].filter(Boolean).join(', ')
}

function asItem(p: PlanItem, all: PlanItem[], names: OfficeNames, phaseId: string | null, laneId: string): Item {
  const kind = p.kind === 'procedure' ? 'process' : p.kind
  const children = all.filter(c => c.parentId === p.id).sort((a, b) => a.order - b.order)
  const due = dayOf(p.sla?.dueAt) ?? p.due
  return {
    ...emptyItem(`plan:${p.id}`, kind, `${p.title} \u00b7 ${cardSays(p, names)}`),
    notes: p.notes, phaseId, laneId: phaseId ? null : laneId,
    date: kind === 'task' ? due ?? p.start : null,
    repeat: p.kind === 'routine' && p.recurrence ? repeatOf(p.recurrence, p.recurrence.anchor || dayOf(p.createdAt) || '') : null,
    done: p.status === 'done' ? dayOf(p.doneAt) ?? due : null,
    steps: kind === 'process' ? children.map(c => ({ id: c.id, text: c.title, done: c.status === 'done', doneOn: dayOf(c.doneAt), date: c.due, time: null, estimateMinutes: null })) : [],
    estimateMinutes: p.sla?.dueAt && p.assignedAt ? Math.max(0, Math.round((Date.parse(p.sla.dueAt) - Date.parse(p.assignedAt)) / 60000)) : null,
  }
}

/** The plan as a schedule: a lane per assignee (and one for what no one has), each procedure a phase, the rest cards; and each person's helper
 * shifts, this week and next, on the days they fall. */
export function officePlan(view: PlanView, names: OfficeNames, weeks: PersonWeeks[], today: string): SchedulePlan {
  const lanes = new Map<string, Lane>()
  const lane = (a: Assignee | null) => {
    const key = laneKey(a)
    if (!lanes.has(key)) lanes.set(key, { id: key, title: a ? names.assignee(a) : 'Not assigned', hue: null, separate: false, order: 0 })
    return key
  }
  const plan = emptyPlan()
  const taken = new Set<string>()
  const tops = view.items.filter(i => !i.parentId).sort((a, b) => a.order - b.order)
  for (const top of tops) {
    const laneId = lane(top.assignee)
    if (top.kind !== 'procedure') { plan.items.push(asItem(top, view.items, names, null, laneId)); continue }
    const id = suggestPhaseId(top.title, taken)
    taken.add(id)
    const parts = view.items.filter(c => c.parentId === top.id).sort((a, b) => a.order - b.order)
    const milestones: Milestone[] = (parts.length ? parts : [top]).map((c, k) => ({
      n: k + 1, title: parts.length ? c.title : 'Done', at: null, date: c.due, locked: false, reached: c.status === 'done' ? dayOf(c.doneAt) ?? today : null, conditions: [],
    }))
    const due = dayOf(top.sla?.dueAt) ?? top.due
    const slaHours = top.sla?.dueAt && top.assignedAt ? Math.max(1, Math.round((Date.parse(top.sla.dueAt) - Date.parse(top.assignedAt)) / 3_600_000)) : 0
    const phase: Phase = {
      ...emptyPhase(id, top.title), description: `${top.notes ? `${top.notes} ` : ''}(${cardSays(top, names)})`.trim(), laneId,
      start: top.start ?? dayOf(top.assignedAt) ?? dayOf(top.createdAt) ?? today, order: plan.phases.filter(p => p.laneId === laneId).length,
      deadline: due ? { kind: top.sla?.dueAt ? 'strict' : 'loose', date: due, review: top.sla?.dueAt ? null : addDays(due, -2) } : { kind: 'free', date: null, review: null },
      estimate: { hours: slaHours, basis: 'sla' }, milestones, done: top.status === 'done' ? dayOf(top.doneAt) ?? today : null,
    }
    plan.phases.push(phase)
    parts.forEach((c, k) => plan.items.push({ ...asItem(c, view.items, names, id, laneId), at: [k / parts.length, (k + 1) / parts.length] }))
  }
  // Each person's helper time, read from the queues: a task a day it falls, at its hours.
  for (const w of weeks) {
    const laneId = lane({ kind: 'staff', id: w.id })
    for (const [which, week] of [['this', w.thisWeek], ['next', w.nextWeek]] as const) {
      for (const b of week?.blocks ?? []) {
        const date = addDays(week.start, b.day)
        plan.items.push({ ...emptyItem(`shift:${w.id}:${which}:${b.day}`, 'task', `Helper shift \u00b7 ${initialsOf(names.person(w.id))}`), laneId, date, time: { start: b.start * 60, end: Math.min(1440, (b.start + b.hours) * 60) } })
      }
    }
  }
  plan.lanes = [...lanes.values()].sort((a, b) => (a.id === NONE ? 1 : 0) - (b.id === NONE ? 1 : 0)).map((l, k) => ({ ...l, order: k }))
  return plan
}

/** The plan item a card stands for, by the card's id. */
export const planItemOf = (view: PlanView | null, itemId: string): PlanItem | undefined =>
  itemId.startsWith('plan:') ? view?.items.find(i => i.id === itemId.slice(5)) : undefined
