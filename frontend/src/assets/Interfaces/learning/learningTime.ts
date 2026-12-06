import type { TrainingProgress, TrainingTimeDay } from '../../../api/types'
import { addDays } from '../../../lib/projection'
import { blockEntries, type RoleBlock } from '../../../schedule/roleCalendar'

// Learning time (LUI L6): a course's time is the local 10-minute slots in which there was activity on it, on its Learning pages (reading,
// moving between articles, answering checks, a check open) or in the Writer on its project. The server keeps the slots by course and day
// (progress `time`); these are the sums the Desk, a course's Home, Portfolio and the Activity Log show.

export const SLOT_MINUTES = 10

// A day's minutes on one course: its slots on Learning pages or in the Writer, each counted once; and how many of them were in the Writer.
export function dayMinutes(day: TrainingTimeDay | undefined): { minutes: number; writer: number } {
  if (!day) return { minutes: 0, writer: 0 }
  const slots = new Set([...day.learning, ...day.writer])
  return { minutes: slots.size * SLOT_MINUTES, writer: day.writer.length * SLOT_MINUTES }
}

// A course's minutes over the days from `from` to `to` (both included; all days when left out).
export function courseMinutes(progress: TrainingProgress, courseId: string, from?: string, to?: string): { minutes: number; writer: number } {
  let minutes = 0
  let writer = 0
  for (const [date, day] of Object.entries(progress.time?.[courseId] ?? {})) {
    if ((from && date < from) || (to && date > to)) continue
    const m = dayMinutes(day)
    minutes += m.minutes
    writer += m.writer
  }
  return { minutes, writer }
}

// Every course's minutes on one day, added together.
export function minutesOn(progress: TrainingProgress, date: string): number {
  return Object.values(progress.time ?? {}).reduce((sum, days) => sum + dayMinutes(days[date]).minutes, 0)
}

// The seven days of the week starting on `monday`, each with the minutes learned.
export function weekMinutes(progress: TrainingProgress, monday: string): Array<{ date: string; minutes: number }> {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i)
    return { date, minutes: minutesOn(progress, date) }
  })
}

// The study sessions planned on the Schedule (the user's own Learning blocks of kind study, not all-day) on each day of the week from `monday`.
export function studyMinutes(blocks: RoleBlock[], monday: string): number[] {
  const study = blocks.filter(b => b.role === 'learning' && b.kind === 'study' && !b.allDay)
  const entries = blockEntries(study, monday, addDays(monday, 6))
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i)
    return entries.filter(e => e.date === date).reduce((sum, e) => sum + (e.endSlot - e.startSlot) * SLOT_MINUTES, 0)
  })
}

// "0 min", "50 min", "2 h", "2 h 40 min".
export function timeText(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes - h * 60)
  if (h === 0) return `${m} min`
  return m ? `${h} h ${m} min` : `${h} h`
}

// Hours with one decimal ("2.5 h"), for Portfolio's weeks.
export const hoursText = (minutes: number): string => `${Math.round(minutes / 6) / 10} h`

// A course's time in words, with what of it was in the Writer: "6 h 20 min (50 min of it in the Writer, on its project)".
export function courseTimeText(m: { minutes: number; writer: number }): string {
  return m.writer > 0 ? `${timeText(m.minutes)} (${timeText(m.writer)} of it in the Writer, on its project)` : timeText(m.minutes)
}

// The local day and 10-minute slot of a moment.
export function localSlot(d: Date = new Date()): { date: string; slot: number } {
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return { date, slot: Math.floor((d.getHours() * 60 + d.getMinutes()) / SLOT_MINUTES) }
}
