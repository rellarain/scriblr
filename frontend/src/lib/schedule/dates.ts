// Days for the global Schedule's engine: local YYYY-MM-DD strings, worked on as UTC midnights so a day is always a day; weekdays are 0 = Monday to
// 6 = Sunday, as the plan stores them (backend/app/storage/schedule_schema.py).

import { DAY_MS, isoDay } from '../activityCalendar'

export const parseDay = (day: string): number => Date.parse(`${day}T00:00:00Z`)
export const addDays = (day: string, n: number): string => isoDay(parseDay(day) + n * DAY_MS)
/** Days from `a` to `b` (negative when `b` is earlier). */
export const daysBetween = (a: string, b: string): number => Math.round((parseDay(b) - parseDay(a)) / DAY_MS)
export const weekdayOf = (day: string): number => (new Date(parseDay(day)).getUTCDay() + 6) % 7
export const dayOfMonth = (day: string): number => Number(day.slice(8, 10))
export const daysInMonth = (day: string): number => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).getUTCDate()
export const isLastOfMonth = (day: string): boolean => dayOfMonth(day) === daysInMonth(day)
export const minDay = (a: string, b: string): string => (a < b ? a : b)
export const maxDay = (a: string, b: string): string => (a > b ? a : b)
export const between = (day: string, from: string, to: string): boolean => day >= from && day <= to

/** Where a week starts: on a weekday (0 = Monday), today, or one to six days ago. */
export type WeekStart = { kind: 'weekday'; weekday: number } | { kind: 'today' } | { kind: 'ago'; days: number }

/** The first day of the week `day` is in, as the writer has set the week to start. */
export function weekStartOf(day: string, start: WeekStart, today: string = day): string {
  if (start.kind === 'today') return addDays(today, Math.floor(daysBetween(today, day) / 7) * 7)
  if (start.kind === 'ago') {
    const first = addDays(today, -Math.max(0, Math.min(6, start.days)))
    return addDays(first, Math.floor(daysBetween(first, day) / 7) * 7)
  }
  return addDays(day, -((weekdayOf(day) - start.weekday + 7) % 7))
}

/** Every day from `from` to `to`, both counted. */
export function daysFrom(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to && out.length < 3700; d = addDays(d, 1)) out.push(d)
  return out
}

/** Minutes of the day as HH:MM. */
export const clock = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
