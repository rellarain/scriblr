import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { emptyItem, emptyPlan, type WriterSchedule } from '../../api/scheduleApi'
import { mockFetchBy } from '../../test/mockFetch'
import { takeOpen } from './openRequest'
import ScheduleReminder from './ScheduleReminder'

const TODAY = '2027-01-13'

function backend() {
  const a = emptyPlan()
  a.items = [{ ...emptyItem('call', 'task', 'Call the editor'), date: TODAY, time: { start: 540, end: 570 } }]
  const writer: WriterSchedule = { pledge: { low: 0, high: 0, per: 'week', times: [], shares: {} }, library: [], own: { items: [], occurrences: [] } }
  mockFetchBy(url => {
    if (url.endsWith('/writer-schedule')) return writer
    if (url.endsWith('/api/projects')) return [{ projectId: 'a', title: 'The Glass Orchard' }, { projectId: 'course', title: 'A course', courseId: 'c1', shelved: false }]
    if (url.endsWith('/projects/a/plan')) return a
    return {}
  })
}

const at = (now: number) => render(
  <MemoryRouter initialEntries={['/']}>
    <Routes>
      <Route path="/" element={<ScheduleReminder today={TODAY} now={now} />} />
      <Route path="/write" element={<p>The Writer</p>} />
    </Routes>
  </MemoryRouter>,
)

describe('the top bar’s reminder', () => {
  it('shows the next timed item within ten minutes, and goes when dismissed', async () => {
    backend()
    const user = userEvent.setup()
    at(532)
    const reminder = await screen.findByRole('status', { name: 'Coming up: Call the editor, at 09:00, in 8 min' })
    expect(reminder).toHaveTextContent('Call the editor')
    await user.click(screen.getByRole('button', { name: 'Dismiss the reminder for Call the editor' }))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('says nothing earlier than that', async () => {
    backend()
    at(500)
    await new Promise(r => setTimeout(r, 50))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('opens the item in the Writer’s Schedule', async () => {
    backend()
    const user = userEvent.setup()
    at(535)
    await user.click(await screen.findByRole('button', { name: 'Open' }))
    expect(screen.getByText('The Writer')).toBeInTheDocument()
    expect(takeOpen()).toEqual({ projectId: 'a', key: expect.stringContaining('call'), day: TODAY })
  })
})
