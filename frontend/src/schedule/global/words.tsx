// The Schedule's words and icons for its kinds and days (docs/design-system content voice: short labels, plain verbs).

import type { ReactNode } from 'react'
import type { ItemKind } from '../../api/scheduleApi'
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

/** Minutes as "1 h 20" or "40 min". */
export const duration = (m: number): string => {
  const n = Math.round(m)
  return n >= 60 ? `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60}` : ''}` : `${n} min`
}
