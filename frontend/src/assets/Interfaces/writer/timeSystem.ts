import type { TimeMoment, TimeSystem, TimeUnit } from '../../../api/types'
import { hasMoment } from '../../../lib/calendar'

// The project's time systems (Setting and Timeline ST9; the calendar rules are in lib/calendar.ts): the calendars a writer starts from, and small
// helpers around moments. Every time carries its system; the selector starts in the project's first.

export const STANDARD_SYSTEM_ID = 'standard'

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
export const GREGORIAN_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter']

const unit = (id: string, label: string, kind: TimeUnit['kind'], over: Partial<TimeUnit> = {}): TimeUnit => ({ id, label, kind, names: [], start: 1, ...over })

// The Gregorian calendar (the backend's gregorian_system): months of their own lengths, the leap day, weekdays, told apart to the day.
export function standardSystem(id = STANDARD_SYSTEM_ID, name = 'Standard date & time'): TimeSystem {
  return {
    id, name,
    units: [
      unit('year', 'Year', 'number', { holds: 12 }),
      unit('month', 'Month', 'named', { names: [...MONTH_NAMES], holds: 30, lengths: [...GREGORIAN_LENGTHS] }),
      unit('day', 'Day', 'number', { holds: 24 }),
      unit('hour', 'Hour', 'number', { holds: 60, start: 0 }),
      unit('minute', 'Minute', 'number', { start: 0 }),
    ],
    baseLength: 1 / 60, precision: 'day', pattern: '',
    leaps: [{ unit: 'month', name: 1, add: 1, per: 'year', every: 4, skip: 100, keep: 400 }],
    cycle: { unit: 'day', names: [...WEEKDAY_NAMES], at: { year: 2000, month: 0, day: 1 }, index: 5 },
    anchor: null,
  }
}

// Calendars a writer can start a system from (Time systems, + A system).
export const TIME_PRESETS: Array<{ key: string; name: string; build: (id: string) => TimeSystem }> = [
  { key: 'gregorian', name: 'Earth: the Gregorian calendar', build: id => standardSystem(id, 'Gregorian calendar') },
  {
    key: 'storyDays', name: 'Story days and hours',
    build: id => ({ id, name: 'Story days', units: [unit('day', 'Day', 'number', { holds: 24 }), unit('hour', 'Hour', 'number', { start: 0 })], baseLength: 1, precision: 'day' }),
  },
  {
    key: 'weeks', name: 'Weeks and days',
    build: id => ({ id, name: 'Weeks & days', units: [unit('week', 'Week', 'number', { holds: 7 }), unit('day', 'Day', 'number')], baseLength: 24 }),
  },
  {
    key: 'seasons', name: 'Years of four seasons',
    build: id => ({
      id, name: 'Seasons',
      units: [unit('year', 'Year', 'number', { holds: 4 }), unit('season', 'Season', 'named', { names: [...SEASON_NAMES], holds: 91 }), unit('day', 'Day', 'number')],
      baseLength: 24,
    }),
  },
  {
    key: 'split', name: 'Years in millennia, centuries and decades (1/9/9/0)',
    build: id => ({
      id, name: 'Split years',
      units: [
        unit('millennium', 'Millennium', 'number', { holds: 10, start: 0 }), unit('century', 'Century', 'number', { holds: 10, start: 0 }),
        unit('decade', 'Decade', 'number', { holds: 10, start: 0 }), unit('year', 'Year', 'number', { holds: 12, start: 0 }),
        unit('month', 'Month', 'named', { names: [...MONTH_NAMES], holds: 30, lengths: [...GREGORIAN_LENGTHS] }), unit('day', 'Day', 'number'),
      ],
      baseLength: 24, pattern: '{day} {month} {millennium}/{century}/{decade}/{year}',
      leaps: [{ unit: 'month', name: 1, add: 1, per: 'year', every: 4, skip: 100, keep: 400 }],
    }),
  },
]

// The system the selector starts in: the project's first (a book no longer picks one, ST9).
export const firstSystem = (systems: TimeSystem[]): TimeSystem => systems[0] ?? standardSystem()

// Whether a moment is given.
export const hasTime = (m: TimeMoment | null | undefined): m is TimeMoment => hasMoment(m)

// The systems with no anchor left to `id` (when `id` is deleted).
export function dropAnchorsTo(systems: TimeSystem[], id: string): TimeSystem[] {
  return systems.map(s => (s.anchor?.system === id ? { ...s, anchor: null } : s))
}

// Two moments the same (same system, same values).
export function sameMoment(a: TimeMoment | null | undefined, b: TimeMoment | null | undefined): boolean {
  if (!a || !b) return !a && !b
  if (a.system !== b.system) return false
  const ka = Object.keys(a.values).filter(k => typeof a.values[k] === 'number'), kb = Object.keys(b.values).filter(k => typeof b.values[k] === 'number')
  return ka.length === kb.length && ka.every(k => a.values[k] === b.values[k])
}
