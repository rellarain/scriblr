// The Schedule's words and icons for its kinds and days (docs/design-system content voice: short labels, plain verbs).

import type { ReactNode } from 'react'
import type { Item, ItemKind, Phase } from '../../api/scheduleApi'
import { addDays, weekdayOf } from '../../lib/schedule/dates'
import { CheckboxIcon, ClockIcon, FlagIcon, GoalIcon, LayersIcon, ListIcon, RestoreIcon } from '../../assets/icons'

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const DAYS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** "Wed 13" in a week, "Wed 13 Jan" for a day. */
export const dayName = (day: string, long = false): string =>
  `${DAYS[weekdayOf(day)]} ${Number(day.slice(8, 10))}${long ? ` ${MONTHS[Number(day.slice(5, 7)) - 1]}` : ''}`
/** "13 Jan". */
export const shortDate = (day: string): string => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`
/** "11 – 17 Jan 2027", or across months "28 Dec – 3 Jan 2027". */
export function weekLabel(first: string): string {
  const last = addDays(first, 6)
  return `${first.slice(5, 7) === last.slice(5, 7) ? Number(first.slice(8, 10)) : shortDate(first)} – ${shortDate(last)} ${last.slice(0, 4)}`
}

export const KIND: Record<ItemKind | 'phase' | 'milestone', string> = {
  task: 'Task', routine: 'Routine', exercise: 'Exercise', process: 'Process', checklist: 'Checklist', goal: 'Measured goal', phase: 'Phase', milestone: 'Milestone',
}
export const KIND_SAYS: Record<ItemKind | 'phase' | 'milestone', string> = {
  task: 'One thing to do, at a time or any time that day.',
  routine: 'Comes back, with its tasks inside it.',
  exercise: 'A timed writing exercise: a prompt and its minutes.',
  process: 'Tasks done in order, each after the last.',
  checklist: 'Tasks done together, in any order.',
  goal: 'Counted from the project, such as complete plotlines.',
  phase: 'A stretch of the work: made on the timeline.',
  milestone: 'A strip in a phase: made on the timeline.',
}

export function kindIcon(kind: ItemKind | 'phase' | 'milestone', size = 12): ReactNode {
  const props = { size }
  switch (kind) {
    case 'routine': return <RestoreIcon {...props} />
    case 'exercise': return <ClockIcon {...props} />
    case 'process': return <ListIcon {...props} />
    case 'checklist': return <CheckboxIcon {...props} />
    case 'goal': return <GoalIcon {...props} />
    case 'phase': return <LayersIcon {...props} />
    case 'milestone': return <FlagIcon {...props} />
    default: return <CheckboxIcon {...props} />
  }
}

/** A phase's end in words: "Strict · 31 Jan", "Loose · 30 Apr, review 25 Apr", "Free · about 9 Mar", "Ends at DR01 · 16 Feb". */
export function deadlineSays(phase: Phase, end: string): string {
  if (phase.done) return `Done · ${shortDate(phase.done)}`
  if (phase.shareEnd) return `Ends at ${phase.shareEnd} · ${shortDate(end)}`
  const d = phase.deadline
  if (d.kind === 'strict' && d.date) return `Strict · ${shortDate(d.date)}`
  if (d.kind === 'loose' && d.date) return `Loose · ${shortDate(d.date)}${d.review ? `, review ${shortDate(d.review)}` : ''}`
  return `Free · about ${shortDate(end)}`
}

/** What a card says of itself: a list's tasks done, a routine's repeat, an exercise's minutes. */
export function cardCount(item: Item): string {
  if (item.kind === 'process' || item.kind === 'checklist') return `${item.steps.filter(s => s.done).length}/${item.steps.length}`
  if (item.kind === 'exercise') return `${item.exercise?.minutes ?? 10} min`
  if (item.kind === 'task') return item.done ? 'done' : ''
  return ''
}

/** Minutes as "1 h 20" or "40 min". */
export const duration = (m: number): string => {
  const n = Math.round(m)
  return n >= 60 ? `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60}` : ''}` : `${n} min`
}
