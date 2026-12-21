import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { emptyItem, emptyPhase, emptyPlan, emptyRepeat, type Item, type SchedulePlan, type WriterSchedule } from '../../api/scheduleApi'
import { mockFetchBy } from '../../test/mockFetch'
import ScheduleTile from './ScheduleTile'

const TODAY = '2027-01-13' // a Wednesday
const item = (id: string, over: Partial<Item>): Item => ({ ...emptyItem(id, over.kind ?? 'task', over.title ?? id), ...over })
const PROJECTS = [{ id: 'a', title: 'The Glass Orchard', hue: 210 }, { id: 'b', title: 'Salt Roads', hue: 20 }]

function backend() {
  const a = emptyPlan()
  a.lanes = [{ id: 'main', title: 'The project', hue: null, separate: false, order: 0 }]
  a.phases = [{ ...emptyPhase('DR', 'Drafting'), laneId: 'main', start: '2027-01-04', deadline: { kind: 'loose', date: '2027-02-28', review: null } }]
  a.items = [item('sprint', { kind: 'routine', title: 'Morning sprint', phaseId: 'DR', time: { start: 540, end: 600 }, repeat: { ...emptyRepeat('regular'), days: [0, 2, 4] } })]
  const b = emptyPlan()
  b.items = [item('call', { title: 'Call the editor', date: TODAY, time: { start: 480, end: 510 } })]
  const plans: Record<string, SchedulePlan> = { a, b }
  const writer: WriterSchedule = { pledge: { low: 6, high: 10, per: 'week', times: [{ days: [0, 1, 2, 3, 4], time: { start: 540, end: 660 } }], shares: { a: 60, b: 40 } }, library: [], own: { items: [], occurrences: [] } }
  const puts: Array<{ url: string; body: unknown }> = []
  const fetch = mockFetchBy((url, init) => {
    if (init?.method === 'PUT') {
      const body = JSON.parse(String(init.body))
      puts.push({ url, body })
      return body
    }
    if (url.endsWith('/writer-schedule')) return writer
    const id = /\/projects\/([^/]+)\/plan/.exec(url)?.[1]
    return id ? plans[id] : {}
  })
  return { fetch, puts }
}

describe('the Schedule tile', () => {
  it('shows the week of every project, with the pledge meter', async () => {
    const { fetch } = backend()
    render(<ScheduleTile projects={PROJECTS} today={TODAY} now={600} />)
    expect(await screen.findByText('Call the editor')).toBeInTheDocument()
    expect(screen.getByText('Every project')).toBeInTheDocument()
    // Monday's (gone by, not done), Wednesday's and Friday's.
    expect(screen.getAllByTitle(/^Morning sprint, 09:00 to 10:00/).map(b => b.title)).toEqual(['Morning sprint, 09:00 to 10:00 · missed', 'Morning sprint, 09:00 to 10:00', 'Morning sprint, 09:00 to 10:00'])
    expect(screen.getByRole('meter')).toHaveAccessibleName(/Pledged this week: .* of 6–10 h/)
    expect(fetch.mock.calls.map(c => String(c[0])).sort()).toEqual(['/api/projects/a/plan', '/api/projects/b/plan', '/api/writer-schedule'])
  })

  it('shows only the open project’s plan beside it', async () => {
    const { fetch } = backend()
    render(<ScheduleTile projects={PROJECTS} open="b" today={TODAY} now={600} />)
    expect(await screen.findByText('Call the editor')).toBeInTheDocument()
    expect(screen.queryByTitle('Morning sprint, 09:00 to 10:00')).toBeNull()
    expect(screen.getByText('Salt Roads')).toBeInTheDocument()
    expect(fetch.mock.calls.map(c => String(c[0]))).not.toContain('/api/projects/a/plan')
  })

  it('marks this time of a routine done, and saves the plan', async () => {
    const { puts } = backend()
    const user = userEvent.setup()
    render(<ScheduleTile projects={PROJECTS} today={TODAY} now={600} />)
    await screen.findByText('Call the editor')
    await user.click(screen.getByRole('button', { name: 'Day' }))
    await user.click(screen.getByTitle('Morning sprint, 09:00 to 10:00'))
    const opened = screen.getByRole('region', { name: 'Morning sprint' })
    await user.click(within(opened).getByRole('button', { name: 'Done' }))
    expect(within(opened).getByRole('button', { name: 'Not done' })).toBeInTheDocument()
    await waitFor(() => expect(puts.map(p => p.url)).toContain('/api/projects/a/plan'), { timeout: 2000 })
    const saved = puts.find(p => p.url === '/api/projects/a/plan')!.body as SchedulePlan
    expect(saved.occurrences).toEqual([expect.objectContaining({ itemId: 'sprint', date: TODAY, status: 'done', doneOn: TODAY })])
  })

  it('makes a task from the plus, in the phase running then', async () => {
    const { puts } = backend()
    const user = userEvent.setup()
    render(<ScheduleTile projects={PROJECTS} today={TODAY} now={600} />)
    await screen.findByText('Call the editor')
    await user.click(screen.getByRole('button', { name: 'Make something' }))
    const creator = screen.getByRole('region', { name: 'Make something' })
    await user.click(within(creator).getByRole('button', { name: /^Task/ }))
    const form = screen.getByRole('region', { name: 'New task' })
    await user.type(within(form).getByLabelText('Title'), 'Name the lieutenant')
    await user.click(within(form).getByRole('button', { name: 'Make it' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Made Name the lieutenant in DR.')
    await waitFor(() => expect(puts.map(p => p.url)).toContain('/api/projects/a/plan'), { timeout: 2000 })
    const saved = puts.find(p => p.url === '/api/projects/a/plan')!.body as SchedulePlan
    expect(saved.items.find(i => i.title === 'Name the lieutenant')).toMatchObject({ kind: 'task', phaseId: 'DR', date: TODAY, time: { start: 600, end: 660 } })
  })

  it('brings the timeline into focus from its banner, and back', async () => {
    backend()
    const user = userEvent.setup()
    render(<ScheduleTile projects={PROJECTS} today={TODAY} now={560} />)
    await screen.findByText('Call the editor')
    await user.click(screen.getByRole('button', { name: 'Bring the timeline into focus' }))
    expect(screen.getByRole('group', { name: 'The timeline' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'The week' })).toBeNull()
    // The schedule is the banner now: what is under way (the sprint, 09:00 to 10:00) and today's list.
    const now = screen.getByText('Now').parentElement!
    expect(now).toHaveTextContent('Morning sprint09:00–10:00 · 40 min left')
    await user.click(screen.getByRole('button', { name: 'Bring the schedule into focus' }))
    expect(screen.getByRole('group', { name: 'The week' })).toBeInTheDocument()
  })
})
