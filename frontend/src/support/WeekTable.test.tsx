import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { feedbackBackend } from '../test/feedbackBackend'
import { getRosterState, useRoster } from '../staff/rosterStore'
import WeekTable from './WeekTable'

vi.setConfig({ testTimeout: 30000 })

beforeEach(() => { feedbackBackend() })

// The roster's people of one team, as the Office's Team tile gives them.
function TeamWeek({ teamId }: { teamId: string }) {
  const { view } = useRoster()
  if (!view) return null
  return <WeekTable label="Shifts of the team" people={view.people.filter(p => p.teamId === teamId)} />
}

describe('the week table', () => {
  it("shows a team's people with helper hours, day by day, this week or next (read only)", async () => {
    render(<TeamWeek teamId="team-help" />)
    const table = await screen.findByRole('table', { name: 'Shifts of the team, this week' })
    expect(within(table).getAllByRole('rowheader').map(r => r.textContent).sort()).toEqual(['Ari Chen', 'Noor Haddad', 'Sam Ortiz'])
    expect(within(table).getAllByRole('columnheader').map(c => c.textContent)).toEqual(['Name', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Hours'])
    const ari = within(table).getByRole('row', { name: /Ari Chen/ })
    expect(ari).toHaveTextContent(/\d+:00–\d+:00/)
    expect(ari).toHaveTextContent('4 h')
    expect(within(table).queryByRole('button')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Next week' }))
    expect(screen.getByRole('table', { name: 'Shifts of the team, next week' })).toBeInTheDocument()
    // Dana and Lee (another team) are not listed
    expect(getRosterState().view?.people.some(p => p.id === 'adm-lee')).toBe(true)
    expect(screen.queryByText('Lee Park')).toBeNull()
  })
})
