// The writer's library and a project's plan (docs/requirements/schedule-v1.md, The library; roadmap GS9). Pure: an entry copied into a plan,
// fresh (a phase template at the end of the project's lane with its items, anything else a loose item of the plan), and an entry made from what a
// plan holds. Items already under way stay as they are when an entry changes: a copy keeps only the entry's id, as `templateId`.

import { ONGOING_LANE, type Item, type LibraryEntry, type LibraryKind, type Milestone, type Phase, type SchedulePlan } from '../../api/scheduleApi'
import { addPhase } from './planEdits'

/** The library's sections, in the Writer's settings. */
export const LIBRARY_TABS: Array<{ id: string; label: string; kinds: LibraryKind[]; says: string }> = [
  { id: 'lists', label: 'Processes and checklists', kinds: ['process', 'checklist'], says: 'Steps in order, or done in any order.' },
  { id: 'routines', label: 'Routines and exercises', kinds: ['routine', 'exercise'], says: 'What comes round, and timed writing.' },
  { id: 'tasks', label: 'Eventual tasks', kinds: ['task'], says: 'What will be done some day.' },
  { id: 'phases', label: 'Phases', kinds: ['phase'], says: 'Phases that come round, with their milestones and items.' },
]

/** The project's lane for a phase from the library: its last phase's lane, else its first lane, else a new one. */
function laneFor(plan: SchedulePlan): { plan: SchedulePlan; laneId: string } {
  const lanes = new Set(plan.lanes.map(l => l.id))
  const last = [...plan.phases].filter(p => p.laneId && lanes.has(p.laneId)).sort((a, b) => a.order - b.order).pop()
  if (last?.laneId) return { plan, laneId: last.laneId }
  const first = [...plan.lanes].filter(l => l.id !== ONGOING_LANE && !l.separate).sort((a, b) => a.order - b.order)[0]
  if (first) return { plan, laneId: first.id }
  const id = lanes.has('main') ? `main_${plan.lanes.length + 1}` : 'main'
  return { plan: { ...plan, lanes: [...plan.lanes, { id, title: 'The project', hue: null, separate: false, order: plan.lanes.length }] }, laneId: id }
}

const uniqueId = (base: string, taken: Set<string>) => {
  let id = base.slice(0, 60) || 'item'
  for (let k = 2; taken.has(id); k += 1) id = `${base.slice(0, 56)}_${k}`
  taken.add(id)
  return id
}

const freshItem = (item: Item, id: string, phaseId: string | null, laneId: string | null, entryId: string, today: string): Item => ({
  ...item, id, phaseId, laneId, done: null, date: null, addedOn: today, templateId: entryId, afterId: null,
  steps: item.steps.map(s => ({ ...s, done: false, doneOn: null, date: null })),
})

/** The entry copied into a plan: what was made (a phase's id, or an item's), and the plan; null when the entry holds nothing to copy. */
export function copyIntoPlan(plan: SchedulePlan, entry: LibraryEntry, today: string): { plan: SchedulePlan; made: { phaseId: string } | { itemId: string } } | null {
  const taken = new Set(plan.items.map(i => i.id))
  const base = entry.title.toLowerCase().match(/[a-z0-9]+/g)?.join('_') ?? 'item'
  if (entry.kind === 'phase') {
    const tpl = entry.phase
    if (!tpl) return null
    const { plan: withLane, laneId } = laneFor(plan)
    const { plan: added, phase } = addPhase(withLane, laneId, tpl.phase.title || entry.title, today)
    const milestones = (tpl.phase.milestones.length ? tpl.phase.milestones : phase.milestones)
      .map((m, k): Milestone => ({ ...m, n: k + 1, at: m.at, date: null, locked: false, reached: null }))
    const made: Phase = {
      ...phase, description: tpl.phase.description, hue: tpl.phase.hue, estimate: tpl.phase.estimate, words: tpl.phase.words,
      aims: tpl.phase.aims.map(a => ({ ...a, done: false, week: null })), milestones,
      repeat: tpl.phase.repeat ? { ...tpl.phase.repeat, round: 1 } : null, templateId: entry.id,
    }
    const items = tpl.items.map(i => freshItem(i, uniqueId(`${i.id}_${phase.id.toLowerCase()}`, taken), phase.id, null, entry.id, today))
    return {
      plan: { ...added, phases: added.phases.map(p => (p.id === phase.id ? made : p)), items: [...added.items, ...items] },
      made: { phaseId: phase.id },
    }
  }
  if (!entry.item) return null
  const lane = plan.lanes.some(l => l.id === ONGOING_LANE) ? ONGOING_LANE : null
  const item = freshItem(entry.item, uniqueId(base, taken), null, lane, entry.id, today)
  return { plan: { ...plan, items: [...plan.items, item] }, made: { itemId: item.id } }
}

/** The library with the project noted among those the entry was used in. */
export const usedIn = (library: LibraryEntry[], entryId: string, projectId: string): LibraryEntry[] =>
  library.map(e => (e.id === entryId && !e.usedIn.includes(projectId) ? { ...e, usedIn: [...e.usedIn, projectId] } : e))

/** The library with an entry renamed (its item's or phase's title too). */
export const renameEntry = (library: LibraryEntry[], entryId: string, title: string): LibraryEntry[] =>
  library.map(e => (e.id !== entryId ? e : {
    ...e, title,
    item: e.item ? { ...e.item, title } : null,
    phase: e.phase ? { ...e.phase, phase: { ...e.phase.phase, title } } : null,
  }))

/** An item kept in the library, fresh, with no dates; null for what the library does not hold (a measured goal) or holds already (the same kind
 * and title). */
export function itemEntry(item: Item, library: LibraryEntry[]): LibraryEntry | null {
  if (item.kind === 'goal') return null
  const title = item.title.trim()
  if (library.some(e => e.kind === item.kind && e.title.trim().toLowerCase() === title.toLowerCase())) return null
  const ids = new Set(library.map(e => e.id))
  const id = uniqueId(`lib_${item.kind}_${(title.toLowerCase().match(/[a-z0-9]+/g) ?? ['item']).join('_')}`, ids)
  const kept: Item = {
    ...item, phaseId: null, laneId: null, at: [0, 1], row: 0, afterId: null, date: null, done: null, templateId: null, nodeId: null, tree: null, addedOn: null,
    repeat: item.repeat ? { ...item.repeat, start: null, ends: item.repeat.ends ? { ...item.repeat.ends, on: null, withPhase: false } : null } : null,
    steps: item.steps.map(s => ({ ...s, done: false, doneOn: null, date: null })),
  }
  return { id, kind: item.kind, title: title || 'An item', item: kept, phase: null, durations: [], timesDone: 0, usedIn: [] }
}

/** A phase of a plan kept in the library, with its items: fresh, with no dates. */
export function phaseEntry(plan: SchedulePlan, phaseId: string, library: LibraryEntry[]): LibraryEntry | null {
  const p = plan.phases.find(x => x.id === phaseId)
  if (!p) return null
  const ids = new Set(library.map(e => e.id))
  const id = uniqueId(`lib_phase_${(p.title.toLowerCase().match(/[a-z0-9]+/g) ?? ['phase']).join('_')}`, ids)
  const phase: Phase = {
    ...p, start: null, after: [], shareEnd: null, done: null, laneId: null, order: 0, stack: 0, templateId: null,
    deadline: { kind: 'free', date: null, review: null },
    milestones: p.milestones.map(m => ({ ...m, date: null, locked: false, reached: null })),
    aims: p.aims.map(a => ({ ...a, done: false, week: null })),
  }
  const items = plan.items.filter(i => i.phaseId === phaseId).map(i => ({ ...i, done: null, date: null, steps: i.steps.map(s => ({ ...s, done: false, doneOn: null, date: null })) }))
  return { id, kind: 'phase', title: p.title || p.id, item: null, phase: { phase, items }, durations: [], timesDone: 0, usedIn: [] }
}
