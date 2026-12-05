import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ActivityLog from './ActivityLog'

// UUI Dashboard › Activity Log (U6) against a pretend backend with one project's facet activity (the other roles' stores answer nothing here).

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, statusText: '', json: async () => body })
const event = (date: string, slot: number, amount: number) => ({ ts: '', date, slot, facet: 'draft', action: 'words', nodeId: 'c12', kind: null, label: 'Chapter 12', amount })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-05T12:00:00'))
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/projects') return reply(200, [{ projectId: 'p1', title: 'Harbour Lights' }])
    if (url === '/api/projects/p1/activity/facets') {
      return reply(200, {
        today: '2026-12-05', monthly: {},
        events: [event('2026-12-05', 55, 860), event('2026-12-03', 60, 400), event('2026-11-27', 60, 100)],
        daily: { '2026-12-05': { outline: 0, plot: 0, draft: 860, revision: 0, project: 0 }, '2026-12-03': { outline: 0, plot: 0, draft: 400, revision: 0, project: 0 }, '2026-11-27': { outline: 0, plot: 0, draft: 100, revision: 0, project: 0 } },
      })
    }
    return reply(404, { detail: 'Not here' })
  }))
})
afterEach(() => { vi.useRealTimers() })

describe('the Activity Log', () => {
  it('lists this week up to today, newest first, a line per role that opens to its events', async () => {
    render(<ActivityLog roles={['writing', 'reading']} />)
    const today = await screen.findByRole('region', { name: /Saturday/ })
    expect(within(today).getByRole('heading').textContent).toMatch(/^Today · Saturday/)
    const line = await within(today).findByRole('button', { name: /Writing\W+860 words in 1 project · 10 min/ })
    expect(line).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(line)
    expect(within(today).getByRole('list', { name: /^Writing on Saturday/ })).toHaveTextContent('09:10Harbour Lights · Draft, Chapter 12: 860 words')
    const days = screen.getAllByRole('region').map(r => r.getAttribute('aria-label'))
    expect(days).toHaveLength(6) // Monday to Saturday; Sunday is still to come
    expect(within(screen.getByRole('region', { name: /Friday/ })).getByText('Nothing recorded.')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: /Thursday/ })).getByRole('button', { name: /Writing\W+400 words/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'The week after' })).toBeDisabled()
  })

  it('shows one role with its chip, and goes back a week', async () => {
    render(<ActivityLog roles={['writing', 'reading']} />)
    await screen.findByRole('button', { name: /Writing\W+860 words/ })
    fireEvent.click(within(screen.getByRole('group', { name: 'Show the activity of' })).getByRole('button', { name: 'Reading' }))
    expect(screen.queryByRole('button', { name: /^Writing\W/ })).toBeNull()
    fireEvent.click(within(screen.getByRole('group', { name: 'Show the activity of' })).getByRole('button', { name: 'Every role' }))
    fireEvent.click(screen.getByRole('button', { name: 'The week before' }))
    expect(screen.getAllByRole('region')).toHaveLength(7)
    expect(within(screen.getByRole('region', { name: /Friday/ })).getByRole('button', { name: /Writing\W+100 words/ })).toBeTruthy()
  })
})
