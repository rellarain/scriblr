import { describe, expect, it } from 'vitest'
import { positionOf } from '../../../../lib/calendar'
import { standardSystem } from '../timeSystem'
import { levelNear, momentAt, momentOfPlace, nextOf, ticksOf, unitLength, zoomLevels } from './lanes'

// The Timeline's lanes (ST10): zoom levels from a calendar's units, the moment at a place on the line, and a ruler's ticks.

const g = standardSystem()
const systems = [g]
const at = (year: number, month = 0, day = 1) => positionOf(systems, { system: 'standard', values: { year, month, day } })

describe('levels and lengths', () => {
  it('zooms from millennia down to the calendar\'s precision, each about as long as it is', () => {
    const levels = zoomLevels(systems, g)
    expect(levels.map(l => l.label)).toEqual(['Millennia', 'Centuries', 'Decades', 'Years', 'Months', 'Days'])
    expect(unitLength(systems, g, 2)).toBe(24)
    expect(Math.round(unitLength(systems, g, 0) / 24)).toBeGreaterThanOrEqual(365)
    expect(levelNear(levels, 24 * 400)!.label).toBe('Years')
  })
})

describe('the moment at a place', () => {
  it('finds the year, month and day a place on the line is in, and the next of a unit', () => {
    expect(momentAt(systems, g, at(1884, 9, 12) + 5, 2)).toEqual({ year: 1884, month: 9, day: 12 })
    expect(momentAt(systems, g, at(1884, 9, 12) - 1, 2)).toEqual({ year: 1884, month: 9, day: 11 })
    expect(momentAt(systems, g, at(-44, 2, 15), 1)).toEqual({ year: -44, month: 2 })
    expect(nextOf(g, { year: 1884, month: 11, day: 31 }, 2)).toEqual({ year: 1885, month: 0, day: 1 })
    expect(nextOf(g, { year: 1900, month: 1, day: 28 }, 2)).toEqual({ year: 1900, month: 2, day: 1 })
    expect(momentOfPlace(systems, g, at(1884, 9, 12) + 30, zoomLevels(systems, g)[4])).toEqual({ system: 'standard', values: { year: 1884, month: 9, day: 1 } })
  })
})

describe('a ruler', () => {
  it('marks each month between two places, the year where it turns', () => {
    const months = zoomLevels(systems, g).find(l => l.label === 'Months')!
    const ticks = ticksOf(systems, g, months, at(1884, 10), at(1885, 1, 15))
    expect(ticks.map(t => t.label)).toEqual(['Nov 1884', 'Dec', 'Jan 1885', 'Feb'])
    expect(ticks.map(t => t.major)).toEqual([true, false, true, false])
  })

  it('marks decades on round years', () => {
    const decades = zoomLevels(systems, g).find(l => l.label === 'Decades')!
    expect(ticksOf(systems, g, decades, at(1872), at(1905)).map(t => t.label)).toEqual(['1880', '1890', '1900'])
  })
})
