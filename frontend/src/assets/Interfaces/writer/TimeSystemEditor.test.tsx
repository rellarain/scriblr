import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { TimeSystem } from '../../../api/types'
import { makeWorkspace } from '../../../test/makeWorkspace'
import { TIME_PRESETS, standardSystem } from './timeSystem'
import TimeSystemEditor, { patternSaved, patternShown, plural, readLength, showLength } from './TimeSystemEditor'

// The project's time systems (ST9: on the Timeline element): calendars with lengths per name, leap rules, weekdays, precision, the id's pattern,
// the base unit and anchors.

const seasons = (): TimeSystem => TIME_PRESETS.find(p => p.key === 'seasons')!.build('seasons')

function editor(systems: TimeSystem[]) {
  const updateTimeSystems = vi.fn()
  render(<TimeSystemEditor w={makeWorkspace({ activeProject: { projectId: 'p1', title: 'Orchard', settings: { timeSystems: systems } }, updateTimeSystems })} />)
  const saved = (): TimeSystem[] => updateTimeSystems.mock.calls[updateTimeSystems.mock.calls.length - 1][0]
  return { updateTimeSystems, saved, card: (name: string) => within(screen.getByRole('region', { name })) }
}

describe('the time systems (ST9)', () => {
  it('adds a calendar from a preset', () => {
    const { saved } = editor([standardSystem()])
    fireEvent.change(screen.getByRole('combobox', { name: 'Start from' }), { target: { value: 'seasons' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add calendar' }))
    expect(saved().map(s => s.name)).toEqual(['Standard date & time', 'Seasons'])
    expect(saved()[1].id).not.toBe('standard')
  })

  it('gives each name of a named unit its own length', () => {
    const { saved, card } = editor([standardSystem()])
    fireEvent.change(card('Standard date & time').getByLabelText('Days in February'), { target: { value: '29' } })
    expect(saved()[0].units[1].lengths).toEqual([31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31])
    fireEvent.change(card('Standard date & time').getByLabelText('Hours in a day'), { target: { value: '20' } })
    expect(saved()[0].units[2].holds).toBe(20)
  })

  it('adds a leap rule, weekdays and an anchor to another calendar', () => {
    const { saved, card } = editor([standardSystem(), seasons()])
    const c = card('Seasons')
    fireEvent.click(c.getByRole('button', { name: 'Leap rule' }))
    expect(saved()[1].leaps).toEqual([{ unit: 'season', name: null, add: 1, per: 'year', every: 4, skip: null, keep: null }])
    fireEvent.click(c.getByRole('button', { name: 'Weekdays' }))
    expect(saved()[1].cycle).toMatchObject({ unit: 'day', index: 0 })
    fireEvent.click(c.getByRole('button', { name: 'Anchor it' }))
    expect(saved()[1].anchor).toEqual({ system: 'standard', at: {}, equals: {} })
  })

  it('sets how long the smallest unit is in hours, what a moment is told apart by, and which calendar is first', () => {
    const { saved, card } = editor([standardSystem(), seasons()])
    fireEvent.change(card('Seasons').getByLabelText('Day in hours'), { target: { value: '1/2' } })
    expect(saved()[1].baseLength).toBe(0.5)
    fireEvent.change(card('Seasons').getByLabelText('Precision'), { target: { value: 'season' } })
    expect(saved()[1].precision).toBe('season')
    fireEvent.click(card('Seasons').getByRole('button', { name: 'Make it the first calendar' }))
    expect(saved().map(s => s.id)).toEqual(['seasons', 'standard'])
  })

  it('reads the id\u2019s pattern back, and warns when anchors go round', () => {
    const a: TimeSystem = { ...seasons(), id: 'a', name: 'A', anchor: { system: 'b', at: {}, equals: {} } }
    const b: TimeSystem = { ...seasons(), id: 'b', name: 'B', anchor: { system: 'a', at: {}, equals: {} } }
    const { card } = editor([a, b])
    expect(card('A').getByText('Reads: Year 1884, Winter, Day 1')).toBeInTheDocument()
    expect(card('A').getByRole('alert')).toHaveTextContent('go round')
  })
})

describe('the editor\u2019s small rules', () => {
  it('writes a pattern with units by name and saves it with their ids', () => {
    const s: TimeSystem = { id: 's', name: 'S', units: [{ id: 'unit_ab', label: 'Moon', kind: 'number', names: [] }, { id: 'unit_cd', label: 'Time of day', kind: 'number', names: [] }], pattern: '{unit_cd:00} of {unit_ab}' }
    expect(patternShown(s)).toBe('{timeofday:00} of {moon}')
    expect(patternSaved(s, '{moon}/{timeofday:00} {weekday}')).toBe('{unit_ab}/{unit_cd:00} {weekday}')
  })

  it('reads lengths as fractions or numbers, and names units in the plural', () => {
    expect(readLength('1/60')).toBeCloseTo(1 / 60)
    expect(readLength('24')).toBe(24)
    expect(readLength('0')).toBeNull()
    expect(readLength('1/')).toBeNull()
    expect(showLength(1 / 60)).toBe('1/60')
    expect(showLength(2802)).toBe('2802')
    expect(['Day', 'Century', 'Millennium', 'Watch', 'Moon'].map(plural)).toEqual(['Days', 'Centuries', 'Millennia', 'Watches', 'Moons'])
  })
})
