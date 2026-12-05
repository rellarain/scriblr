import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { feedbackBackend } from '../../../test/feedbackBackend'
import UserNotifications from './UserNotifications'
import NotificationKinds from './NotificationKinds'
import HeaderUserCard from '../../../HeaderUserCard'
import { postNotices } from '../../../notifications/notificationStore'

beforeEach(() => { feedbackBackend() })

describe('User > Dashboard > Notifications', () => {
  it('puts the questions asked of you first, then where the rest of your feedback stands', async () => {
    render(<UserNotifications />)
    const asking = await screen.findByRole('region', { name: 'Questions for you' })
    expect(within(asking).getByText('Questions for you (1)')).toBeInTheDocument()
    expect(within(asking).getByText(/Search inside the library/)).toBeInTheDocument()
    const rest = screen.getByRole('region', { name: 'Your feedback' })
    expect(within(rest).getByText(/The editor freezes/)).toBeInTheDocument()
    expect(within(rest).getByRole('listitem', { current: 'step' })).toHaveTextContent('In voting')
  })

  it('answers a question there, which moves the feedback down to the rest', async () => {
    render(<UserNotifications />)
    fireEvent.change(await screen.findByLabelText('Your answer to: Which words did you search for?'), { target: { value: 'Dragons.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send the answer' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Questions for you' })).toBeNull())
    expect(within(screen.getByRole('region', { name: 'Your feedback' })).getByText('Dragons.')).toBeInTheDocument()
  })

  it('lists the notices newest first, unread in bold, and counts them on the header card (U4)', async () => {
    render(<><HeaderUserCard user={{ displayName: 'Jordan Ellis', orgId: 'ORG-4471', role: 'admin' }} open={false} onToggle={() => {}} /><UserNotifications /></>)
    const list = await screen.findByRole('list', { name: 'Notices' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows.map(r => r.className)).toEqual(['uNote uNote--unread', 'uNote uNote--unread', 'uNote uNote--unread', 'uNote', 'uNote'])
    expect(rows[0]).toHaveTextContent('Draft session “Chapter 12” starts at 1:45 PM.')
    expect(screen.getByRole('button', { name: 'Open user panel: 3 unread notifications' })).toHaveTextContent('3')
    fireEvent.click(within(rows[0]).getByRole('button', { name: 'Mark read' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Open user panel: 2 unread notifications' })).toBeInTheDocument())
    fireEvent.click(within(rows[1]).getByRole('button', { name: 'Dismiss' }))
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Notices' })).getAllByRole('listitem')).toHaveLength(4))
    fireEvent.click(screen.getByRole('button', { name: 'Mark all read' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Open user panel' })).toBeInTheDocument())
    expect((screen.getByRole('button', { name: 'Mark all read' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows one kind at a time, and opens what a notice is about', async () => {
    render(<UserNotifications />)
    await screen.findByRole('list', { name: 'Notices' })
    fireEvent.click(within(screen.getByRole('group', { name: 'Show' })).getByRole('button', { name: 'Goals and streaks' }))
    const rows = within(screen.getByRole('list', { name: 'Notices' })).getAllByRole('listitem')
    expect(rows.map(r => r.textContent)).toEqual([expect.stringContaining('Streak at risk'), expect.stringContaining('Goal reached')])
    const opened = vi.fn()
    window.addEventListener('scriblr:open-notice', opened)
    fireEvent.click(within(rows[0]).getByRole('button', { name: 'Open the Writer' }))
    window.removeEventListener('scriblr:open-notice', opened)
    expect((opened.mock.calls[0][0] as CustomEvent).detail).toEqual({ page: 'writer', target: '', label: 'Open the Writer' })
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Notices' })).getAllByRole('listitem')[0].className).toBe('uNote'))
  })

  it('keeps a notice the app posts once, and turns kinds off in Settings', async () => {
    render(<><NotificationKinds /><UserNotifications /></>)
    await screen.findByRole('list', { name: 'Notices' })
    const goal = { key: 'goals:reached:p1:g9', kind: 'goals' as const, text: 'Goal reached: Salt’s plot goal.', open: { page: 'writer' as const, target: 'goals', label: 'Open the goals' } }
    await act(async () => { await postNotices([goal]); await postNotices([goal]) })
    expect(within(screen.getByRole('list', { name: 'Notices' })).getAllByText('Goal reached: Salt’s plot goal.')).toHaveLength(1)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Goals and streaks' }))
    await waitFor(() => expect(screen.queryByText('Goal reached: Salt’s plot goal.')).toBeNull())
    expect(within(screen.getByRole('group', { name: 'Show' })).queryByRole('button', { name: 'Goals and streaks' })).toBeNull()
  })
})
