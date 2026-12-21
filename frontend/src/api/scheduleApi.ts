import { api } from './client'

// The global Schedule's data (backend/app/storage/schedule_schema.py, app/api/schedule_plan.py; roadmap GS4): a project's plan, and what the
// writer keeps beside the account (the pledge, the library, the writer's own items). Dates are local YYYY-MM-DD, times of day minutes from
// midnight (0 to 1440), weekdays 0 = Monday to 6 = Sunday. A milestone's key is its phase's id and its number in two digits (DR01).

export type ItemKind = 'task' | 'routine' | 'exercise' | 'process' | 'checklist' | 'goal'
export type RepeatType = 'regular' | 'irregular' | 'spontaneous' | 'eventual'
export type DeadlineKind = 'strict' | 'loose' | 'free'
export type EstimateBasis = 'goals' | 'logged' | 'sla'
export type PhaseRepeatMode = 'back' | 'count' | 'until'
export type GoalPreset = 'plotline' | 'character' | 'item' | 'place' | 'outlined' | 'drafted' | 'revised' | 'words'
export type GoalPart = 'all' | 'category' | 'element' | 'book'
export type RuleOp = 'required' | 'optional' | 'atLeast' | 'between'
export type OccurrenceStatus = 'done' | 'started' | 'skipped' | 'moved'
export type ScheduleFacet = 'outline' | 'plot' | 'draft' | 'revision' | 'project'
export type LibraryKind = 'process' | 'checklist' | 'routine' | 'exercise' | 'task' | 'phase'
export type PledgePer = 'day' | 'week' | 'month'

export const ONGOING_LANE = 'ongoing'
export const DAY_MINUTES = 24 * 60

export interface TimeSpan { start: number; end: number }
export interface NthWeekday { n: number; weekday: number }
export interface RepeatEnd { on: string | null; times: number | null; withPhase: boolean }
export interface Repeat {
  type: RepeatType
  days: number[]
  monthDay: number | null
  nth: NthWeekday | null
  lastDay: boolean
  every: number
  unit: 'day' | 'week'
  countFrom: 'done' | 'start'
  start: string | null
  ends: RepeatEnd | null
}
export interface Step { id: string; text: string; done: boolean; doneOn: string | null; date: string | null; time: TimeSpan | null; estimateMinutes: number | null }
export interface GoalRule { key: string; op: RuleOp; min: number | null; max: number | null }
export interface MeasuredGoal {
  preset: GoalPreset
  part: GoalPart
  partIds: string[]
  rules: GoalRule[]
  categoryRules: Record<string, GoalRule[]>
  words: number | null
  partial: boolean
}
export interface ExerciseSpec { prompt: string; minutes: number }
export interface Item {
  id: string
  kind: ItemKind
  title: string
  notes: string
  phaseId: string | null
  laneId: string | null
  at: [number, number]
  row: number
  afterId: string | null
  date: string | null
  time: TimeSpan | null
  repeat: Repeat | null
  steps: Step[]
  done: string | null
  estimateMinutes: number | null
  exercise: ExerciseSpec | null
  goal: MeasuredGoal | null
  templateId: string | null
  facet: ScheduleFacet | null
  nodeId: string | null
  tree: 'outline' | 'plot' | null
  addedOn: string | null
}
export interface Deadline { kind: DeadlineKind; date: string | null; review: string | null }
export interface Estimate { hours: number; basis: EstimateBasis }
export interface WordAim { goal: number; baseline: number | null }
export interface Aim { id: string; text: string; done: boolean; week: string | null }
export interface MilestoneCondition { text: string; goalId: string | null; share: number | null; words: number | null }
export interface Milestone { n: number; title: string; at: number | null; date: string | null; locked: boolean; reached: string | null; conditions: MilestoneCondition[] }
export interface PhaseRepeat { mode: PhaseRepeatMode; rounds: number; until: string; round: number }
export interface Phase {
  id: string
  title: string
  description: string
  hue: number | null
  laneId: string | null
  stack: number
  order: number
  start: string | null
  after: string[]
  shareEnd: string | null
  deadline: Deadline
  estimate: Estimate
  words: WordAim | null
  aims: Aim[]
  milestones: Milestone[]
  repeat: PhaseRepeat | null
  done: string | null
  templateId: string | null
}
export interface Lane { id: string; title: string; hue: number | null; separate: boolean; order: number }
export interface Occurrence {
  itemId: string
  date: string
  status: OccurrenceStatus
  doneOn: string | null
  movedTo: string | null
  time: TimeSpan | null
  steps: string[]
  minutes: number | null
}
export interface RestRange { id: string; start: string; end: string; label: string }
export interface SchedulePlan { version: number; lanes: Lane[]; phases: Phase[]; items: Item[]; occurrences: Occurrence[]; restDays: RestRange[] }

export interface PledgeTime { days: number[]; time: TimeSpan }
export interface Pledge { low: number; high: number; per: PledgePer; times: PledgeTime[]; shares: Record<string, number> }
export interface PhaseTemplate { phase: Phase; items: Item[] }
export interface LibraryEntry {
  id: string
  kind: LibraryKind
  title: string
  item: Item | null
  phase: PhaseTemplate | null
  durations: number[]
  timesDone: number
  usedIn: string[]
}
export interface OwnPlan { items: Item[]; occurrences: Occurrence[] }
export interface WriterSchedule { pledge: Pledge; library: LibraryEntry[]; own: OwnPlan }

/** A milestone's key: its phase's id and its number in two digits. */
export const milestoneKey = (phaseId: string, n: number) => `${phaseId}${String(n).padStart(2, '0')}`
/** A milestone's key as its phase's id and number, or null when it is not one. */
export function splitKey(key: string): { phaseId: string; n: number } | null {
  const m = /^([A-Z]{1,3})(\d{2})$/.exec(key)
  return m ? { phaseId: m[1], n: Number(m[2]) } : null
}

export const emptyPlan = (): SchedulePlan => ({ version: 1, lanes: [], phases: [], items: [], occurrences: [], restDays: [] })
export const emptyRepeat = (type: RepeatType = 'spontaneous'): Repeat => ({
  type, days: [], monthDay: null, nth: null, lastDay: false, every: 1, unit: 'day', countFrom: 'done', start: null, ends: null,
})
export const emptyItem = (id: string, kind: ItemKind, title = ''): Item => ({
  id, kind, title, notes: '', phaseId: null, laneId: null, at: [0, 1], row: 0, afterId: null, date: null, time: null, repeat: null, steps: [], done: null,
  estimateMinutes: null, exercise: kind === 'exercise' ? { prompt: '', minutes: 10 } : null, goal: null, templateId: null, facet: null, nodeId: null, tree: null, addedOn: null,
})
export const emptyPhase = (id: string, title = ''): Phase => ({
  id, title, description: '', hue: null, laneId: null, stack: 0, order: 0, start: null, after: [], shareEnd: null, deadline: { kind: 'free', date: null, review: null },
  estimate: { hours: 0, basis: 'goals' }, words: null, aims: [], milestones: [{ n: 1, title: '', at: null, date: null, locked: false, reached: null, conditions: [] }],
  repeat: null, done: null, templateId: null,
})

const project = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/plan`
export const getPlan = (projectId: string) => api.get<SchedulePlan>(project(projectId))
export const putPlan = (projectId: string, plan: SchedulePlan) => api.put<SchedulePlan>(project(projectId), plan)
export const getWriterSchedule = () => api.get<WriterSchedule>('/writer-schedule')
export const putPledge = (pledge: Pledge) => api.put<WriterSchedule>('/writer-schedule/pledge', pledge)
export const putLibrary = (library: LibraryEntry[]) => api.put<WriterSchedule>('/writer-schedule/library', library)
export const putOwn = (own: OwnPlan) => api.put<WriterSchedule>('/writer-schedule/own', own)
