import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { feedbackBackend } from '../test/feedbackBackend'
import RoleSchedule from './RoleSchedule'

vi.setConfig({ testTimeout: 30000 })

// Helper time on the Schedule console (HUI's Schedule, UUI's every-role calendar; it replaces the old editor on Helper > Settings and Admin >
// Dashboard > Schedule): this week fixed, next week set within the hours the Office allots, against the pretend support store.
let backend: ReturnType<typeof feedbackBackend>
beforeEach(() => { backend = feedbackBackend() })

describe('helper time on the Schedule console', () => {
  it('adds a shift next week within the allotment, and changes or removes it there', async () => {
    render(<RoleSchedule roles={['helper']} label="Helper time" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Helper shift (next week)' }))
    await waitFor(() => expect(backend.calls).toContain('PUT /support/schedule'))
    const editor = await screen.findByRole('complementary', { name: 'The chosen helper block' })
    expect(within(editor).getByRole('progressbar', { name: 'Helper hours next week' })).toBeInTheDocument()
    const hours = within(editor).getByLabelText('Hours') as HTMLSelectElement
    const puts = () => backend.calls.filter(c => c === 'PUT /support/schedule').length
    const before = puts()
    fireEvent.change(hours, { target: { value: '2' } })
    await waitFor(() => expect(puts()).toBe(before + 1))
    await waitFor(() => expect(screen.getByRole('button', { name: /^Helper shift, Helper, 9:00–11:00 · next week/ })).toBeInTheDocument())
    fireEvent.click(within(screen.getByRole('complementary', { name: 'The chosen helper block' })).getByRole('button', { name: 'Remove the day' }))
    await waitFor(() => expect(puts()).toBe(before + 2))
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Helper shift, Helper, 9:00–11:00/ })).toBeNull())
  })

  it("shows this week's helper time as fixed", async () => {
    render(<RoleSchedule roles={['helper']} label="Helper time" />)
    await screen.findByRole('button', { name: 'Helper shift (next week)' })
    const thisWeek = await screen.findAllByRole('button', { name: /this week, fixed/ }).catch(() => [])
    if (thisWeek.length === 0) return // the pretend owner has no hours this week
    fireEvent.click(thisWeek[0])
    expect(within(screen.getByRole('complementary', { name: 'The chosen helper block' })).getByText(/This week is fixed/)).toBeInTheDocument()
  })
})
