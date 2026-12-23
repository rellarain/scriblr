import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyItem, emptyPlan, type WriterSchedule } from '../../api/scheduleApi'
import { mockFetchBy } from '../../test/mockFetch'
import { __resetCalendarForTests } from '../calendarStore'
import type { RoleBlock } from '../roleCalendar'
import RoleScheduleTile from './RoleScheduleTile'

// 2027-01-13 is a Wednesday.
const TODAY = '2027-01-13'
const CLUB: RoleBlock = {
  id: 'club', role: 'reading', kind: 'club', title: 'Book club', date: '2027-01-06', startSlot: 114, endSlot: 120, allDay: false,
  recurrence: { kind: 'weekly', every: 1, unit: 'week', days: [2], rangeMax: null, anchor: '2027-01-06', until: null }, pauses: [], skipped: [], overrides: {}, note: '',
}

function backend() {
  const puts: Array<{ url: string; body: unknown }> = []
  const plan = { ...emptyPlan(), items: [{ ...emptyItem('call', 'task', 'Call the editor'), date: TODAY, time: { start: 840, end: 870 } }] }
  const writer: WriterSchedule = { pledge: { low: 0, high: 0, per: 'week', times: [], shares: {} }, library: [], own: { items: [], occurrences: [] } }
  mockFetchBy((url, init) => {
    if (init?.method === 'PUT') {
      const body = JSON.parse(String(init.body))
      puts.push({ url, body })
      return body
    }
    if (url === '/api/projects') return [{ projectId: 'p1', title: 'Orchard' }]
    if (url === '/api/projects/p1/plan') return plan
    if (url === '/api/writer-schedule') return writer
    if (url === '/api/calendar') return { blocks: [CLUB] }
    return {}
  })
  return { puts }
}

beforeEach(() => {
  __resetCalendarForTests()
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.setSystemTime(new Date(2027, 0, 13, 10, 0))
})
afterEach(() => { vi.useRealTimers() })

describe('the User UI\u2019s Schedule, a lane for each role', () => {
  it('shows the projects\u2019 plans and the reading blocks together, and keeps a time of a block done', async () => {
    const { puts } = backend()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<RoleScheduleTile roles={['writing', 'reading']} />)
    expect(await screen.findByText('Call the editor')).toBeInTheDocument()
    expect(screen.getByText('Every role')).toBeInTheDocument()
    await user.click(await screen.findByTitle('Book club, 19:00 to 20:00'))
    const opened = screen.getByRole('region', { name: 'Book club' })
    await user.click(within(opened).getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(puts.map(p => p.url)).toContain('/api/calendar'))
    const saved = (puts.find(p => p.url === '/api/calendar')!.body as { blocks: RoleBlock[] }).blocks
    expect(saved).toEqual([expect.objectContaining({ id: 'club', done: [TODAY] })])
  })

  it('makes a reading block with the creator, in the reading lane', async () => {
    const { puts } = backend()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<RoleScheduleTile roles={['writing', 'reading']} />)
    await screen.findByText('Call the editor')
    await user.click(screen.getByRole('button', { name: 'Make something' }))
    await user.click(within(screen.getByRole('region', { name: 'Make something' })).getByRole('button', { name: /^Task/ }))
    const form = screen.getByRole('region', { name: 'New task' })
    await user.type(within(form).getByLabelText('Title'), 'Finish Salt Roads')
    await user.click(within(form).getByRole('button', { name: 'Reading' }))
    expect(within(form).queryByText('Phase')).toBeNull()
    await user.click(within(form).getByRole('button', { name: 'Make it' }))
    await waitFor(() => expect(puts.map(p => p.url)).toContain('/api/calendar'))
    const saved = (puts.find(p => p.url === '/api/calendar')!.body as { blocks: RoleBlock[] }).blocks
    expect(saved.map(b => [b.title, b.role, b.kind, b.date])).toEqual([['Book club', 'reading', 'club', '2027-01-06'], ['Finish Salt Roads', 'reading', 'session', TODAY]])
  })
})
