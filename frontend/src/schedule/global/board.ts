// The Schedule's board (docs/requirements/schedule-v1.md; roadmap GS6): what the global Schedule shows, from the plans of the projects in its scope
// and the writer's own items, worked out by the engine (lib/schedule). A phase's id is a project's own, so on the board a phase is named by its
// project too.

import type { Item, Phase, SchedulePlan, WriterSchedule } from '../../api/scheduleApi'
import { entriesOn, indexOccurrences, type DayEntry, type DayIndex } from '../../lib/schedule/day'
import { measure, type GoalFacts } from '../../lib/schedule/goals'
import { phaseWeekly } from '../../lib/schedule/pledge'
import { maxDay } from '../../lib/schedule/dates'
import { computeSpans, itemWindow, type PhaseSpan } from '../../lib/schedule/spans'

export interface ProjectRef { id: string; title: string; hue: number }

/** The writer's own items have no project: this stands for them on the board. */
export const OWN = '_own'
/** The hue of the writer's own items. */
export const OWN_HUE = 300

export interface BoardEntry extends DayEntry {
  projectId: string
  hue: number
}

export interface BoardPhase { projectId: string; phase: Phase; span: PhaseSpan; hue: number }

export interface Board {
  today: string
  projects: ProjectRef[]
  plans: Record<string, SchedulePlan>
  phases: BoardPhase[]
  spanOf: (projectId: string, phaseId: string) => PhaseSpan | null
  hueOfItem: (projectId: string, item: Item) => number
  entriesOn: (day: string) => BoardEntry[]
  /** An item's share done, a measured goal's from the project's facts. */
  goalShare: (projectId: string, item: Item) => number
}

export interface BoardInput {
  today: string
  projects: ProjectRef[]
  plans: Record<string, SchedulePlan>
  writer: WriterSchedule | null
  /** What each project's measured goals read (gathered from the project; empty until loaded). */
  facts?: Record<string, GoalFacts>
}

export function buildBoard(input: BoardInput): Board {
  const { today, projects, plans, writer } = input
  const spans: Record<string, Record<string, PhaseSpan>> = {}
  const indexes: Record<string, DayIndex> = {}
  const hueOfProject = (id: string) => (id === OWN ? OWN_HUE : projects.find(p => p.id === id)?.hue ?? OWN_HUE)
  const goalShare = (projectId: string, item: Item): number => {
    const facts = input.facts?.[projectId]
    return item.goal && facts ? measure(item.goal, facts).share : 0
  }
  const phases: BoardPhase[] = []
  for (const project of projects) {
    const plan = plans[project.id]
    if (!plan) continue
    const weekly = phaseWeekly(plan, { today, pledge: writer?.pledge ?? { low: 0, high: 0, per: 'week', times: [], shares: {} }, projectId: project.id })
    const computed = computeSpans(plan, { today, weekly, goalShare: item => goalShare(project.id, item) })
    spans[project.id] = computed.byId
    indexes[project.id] = indexOccurrences(plan.occurrences)
    for (const phase of plan.phases) {
      const span = computed.byId[phase.id]
      if (span) phases.push({ projectId: project.id, phase, span, hue: phase.hue ?? project.hue })
    }
  }
  if (writer) indexes[OWN] = indexOccurrences(writer.own.occurrences)

  const hueOfItem = (projectId: string, item: Item): number => {
    if (projectId === OWN) return OWN_HUE
    const plan = plans[projectId]
    const phase = item.phaseId ? plan?.phases.find(p => p.id === item.phaseId) : null
    if (phase?.hue != null) return phase.hue
    const lane = !phase && item.laneId ? plan?.lanes.find(l => l.id === item.laneId) : null
    return lane?.hue ?? hueOfProject(projectId)
  }

  const byDay = new Map<string, BoardEntry[]>()
  const entries = (day: string): BoardEntry[] => {
    const kept = byDay.get(day)
    if (kept) return kept
    const out: BoardEntry[] = []
    for (const project of projects) {
      const plan = plans[project.id]
      if (!plan) continue
      const projectSpans = spans[project.id] ?? {}
      const windowOf = (item: Item) => {
        const span = item.phaseId ? projectSpans[item.phaseId] : null
        return span ? itemWindow(item, span) : null
      }
      for (const e of entriesOn(plan.items, day, { today, index: indexes[project.id], windowOf, rest: plan.restDays })) {
        out.push({ ...e, projectId: project.id, hue: hueOfItem(project.id, e.item) })
      }
    }
    if (writer) {
      for (const e of entriesOn(writer.own.items, day, { today, index: indexes[OWN] })) out.push({ ...e, projectId: OWN, hue: OWN_HUE })
    }
    out.sort((a, b) => (a.time ? a.time.start : 2000) - (b.time ? b.time.start : 2000))
    byDay.set(day, out)
    return out
  }

  return {
    today, projects, plans, phases,
    spanOf: (projectId, phaseId) => spans[projectId]?.[phaseId] ?? null,
    hueOfItem, entriesOn: entries, goalShare,
  }
}

/** The minutes an entry took or will take: its time, else its item's expected time, else half an hour. */
export const minutesOf = (e: { time: { start: number; end: number } | null; item: Item }): number =>
  e.time ? e.time.end - e.time.start : e.item.estimateMinutes ?? 30

export interface Slot { key: string; title: string; hue: number; phases: BoardPhase[] }

const lastDay = (p: BoardPhase) => p.span.rounds.reduce((d, r) => maxDay(d, r.end), p.span.end)

/** A slot for each lane of each project with a phase in it, and for each stack of phases running side by side in a lane. Phases of one stack
 * that overlap all the same (a plan can say so) are drawn a row each, never over each other. */
export function slotsOf(board: Board): Slot[] {
  const out: Slot[] = []
  for (const project of board.projects) {
    const plan = board.plans[project.id]
    if (!plan) continue
    const lanes = [...plan.lanes].filter(l => !l.separate).sort((a, b) => a.order - b.order)
    for (const lane of lanes) {
      const mine = board.phases.filter(p => p.projectId === project.id && p.phase.laneId === lane.id)
      const stacks = [...new Set(mine.map(p => p.phase.stack))].sort((a, b) => a - b)
      for (const s of stacks) {
        const rows: BoardPhase[][] = []
        for (const p of mine.filter(q => q.phase.stack === s).sort((a, b) => (a.span.start < b.span.start ? -1 : a.span.start > b.span.start ? 1 : a.phase.order - b.phase.order))) {
          const row = rows.find(r => lastDay(r[r.length - 1]) < p.span.start)
          if (row) row.push(p)
          else rows.push([p])
        }
        rows.forEach((phases, r) => out.push({
          key: `${project.id}:${lane.id}:${s}:${r}`, title: s === stacks[0] && r === 0 ? (board.projects.length > 1 ? `${project.title}: ${lane.title}` : lane.title) : '',
          hue: lane.hue ?? project.hue, phases,
        }))
      }
    }
  }
  return out
}
