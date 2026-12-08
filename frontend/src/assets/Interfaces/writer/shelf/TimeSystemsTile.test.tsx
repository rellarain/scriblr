import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { OutlineNode, TimeSystem } from '../../../../api/types'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { standardSystem } from '../timeSystem'
import TimeSystemsTile from './TimeSystemsTile'

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, extra: Partial<OutlineNode> = {}) =>
  ({ id, kind, parentId, order: 0, title: id, synopsis: '', draftRef: null, ...extra } as OutlineNode)
const tides = (link?: TimeSystem['link']): TimeSystem => ({ id: 'tides', name: 'The Tidal Reckoning', units: [{ id: 'year', label: 'Year', kind: 'number', names: [] }, { id: 'moon', label: 'Moon', kind: 'number', names: [] }], link })

function tile(systems: TimeSystem[]) {
  const updateTimeSystems = vi.fn()
  render(<TimeSystemsTile w={makeWorkspace({
    activeProject: { projectId: 'p1', title: 'Orchard', settings: { timeSystems: systems } },
    outlineNodes: [node('frost', 'book', null, { title: 'Frost', timeSystemId: 'tides' }), node('thaw', 'book', null, { title: 'Thaw' })],
    updateTimeSystems,
  })} />)
  return { updateTimeSystems, card: (name: string) => within(screen.getByRole('region', { name })) }
}

describe('the Outline console\'s Time systems tile (SL7)', () => {
  it('lists the systems side by side, each with its units, the books dated in it and its link', () => {
    const { card } = tile([standardSystem(), tides({ systemId: 'standard', at: 412, equals: 1871 })])
    expect(card('Standard date & time').getByText('built in')).toBeInTheDocument()
    expect(card('Standard date & time').getByText('Year › Month › Day › Time')).toBeInTheDocument()
    expect(card('Standard date & time').getByText('Dates Thaw')).toBeInTheDocument()
    expect(card('The Tidal Reckoning').getByText('this project’s')).toBeInTheDocument()
    expect(card('The Tidal Reckoning').getByText('Dates Frost')).toBeInTheDocument()
    expect(card('The Tidal Reckoning').getByText('Year 412 is Year 1871 in Standard date & time')).toBeInTheDocument()
    expect(card('Standard date & time').getByText('Not linked: in an order of its own')).toBeInTheDocument()
  })

  it('links a system\'s largest unit to another\'s, and unlinks it', () => {
    const { card, updateTimeSystems } = tile([standardSystem(), tides()])
    fireEvent.click(card('The Tidal Reckoning').getByRole('button', { name: 'Link' }))
    const form = screen.getByRole('group', { name: 'Link The Tidal Reckoning' })
    fireEvent.change(within(form).getByLabelText('Year in The Tidal Reckoning'), { target: { value: '412' } })
    fireEvent.change(within(form).getByLabelText('is Year in Standard date & time'), { target: { value: '1871' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Link' }))
    expect(updateTimeSystems).toHaveBeenLastCalledWith([standardSystem(), tides({ systemId: 'standard', at: 412, equals: 1871 })], true)
  })

  it('unlinks, and offers the built-in calendar to link to when the project has put it away', () => {
    const { card, updateTimeSystems } = tile([tides({ systemId: 'gone', at: 1, equals: 2 }), { ...tides(), id: 'moons', name: 'Moons', link: { systemId: 'tides', at: 1, equals: 5 } }])
    fireEvent.click(card('Moons').getByRole('button', { name: 'Unlink' }))
    expect(updateTimeSystems.mock.calls[0][0][1].link).toBeNull()
    fireEvent.click(card('The Tidal Reckoning').getByRole('button', { name: 'Link' }))
    const form = screen.getByRole('group', { name: 'Link The Tidal Reckoning' })
    fireEvent.change(within(form).getByRole('combobox'), { target: { value: 'standard' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Link' }))
    const saved = updateTimeSystems.mock.calls[1][0] as TimeSystem[]
    expect(saved.map(s => s.id)).toEqual(['tides', 'moons', 'standard'])
    expect(saved[0].link).toEqual({ systemId: 'standard', at: 1, equals: 1 })
  })

  it('adds a system from a preset, opening its units', () => {
    const { updateTimeSystems } = tile([standardSystem()])
    fireEvent.change(screen.getByRole('combobox', { name: 'Start from' }), { target: { value: 'seasons' } })
    fireEvent.click(screen.getByRole('button', { name: 'Time system' }))
    const saved = updateTimeSystems.mock.calls[0][0] as TimeSystem[]
    expect(saved.map(s => s.name)).toEqual(['Standard date & time', 'Seasons'])
  })
})
