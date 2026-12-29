import type { TimeMoment, TimeSystem } from '../../../../../api/types'
import { hasMoment, positionOf, startOf, unitsOf } from '../../../../../lib/calendar'

// A character's age at a moment, in whole years of the calendar they were born on (R3): the years between, less one when the day of their birth has not come round
// yet. A moment on another calendar is measured on the shared line, by the length of the birth calendar's year there. None when either is not given or the two
// cannot be compared. Pure.
export function ageAt(systems: TimeSystem[], born: TimeMoment | null | undefined, at: TimeMoment | null | undefined): number | null {
  if (!hasMoment(born) || !hasMoment(at)) return null
  const s = systems.find(x => x.id === born.system)
  if (!s || s.units.length === 0) return null
  const units = unitsOf(s), top = units[0]
  const of = (m: TimeMoment, i: number): number => { const v = m.values[units[i].id]; return typeof v === 'number' ? v : startOf(units[i]) }
  if (at.system === born.system) {
    let years = of(at, 0) - of(born, 0)
    for (let i = 1; i < units.length; i += 1) { const x = of(at, i), y = of(born, i); if (x !== y) { if (x < y) years -= 1; break } }
    return years
  }
  const span = positionOf(systems, at) - positionOf(systems, born)
  const year = positionOf(systems, { system: s.id, values: { [top.id]: of(born, 0) + 1 } }) - positionOf(systems, { system: s.id, values: { [top.id]: of(born, 0) } })
  return Number.isNaN(span) || !(year > 0) ? null : Math.floor(span / year)
}
