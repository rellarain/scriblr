import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { emptyItem, emptyPhase, emptyPlan, type Phase, type SchedulePlan, type WriterSchedule } from '../../api/scheduleApi'
import { mockFetchBy } from '../../test/mockFetch'
import ScheduleTile from './ScheduleTile'

const TODAY = '2027-01-13'
const ph = (id: string, over: Partial<Phase>): Phase => ({ ...emptyPhase(id, over.title ?? id), ...over })
const ms = (n: number, title = '') => ({ n, title, at: null, date: null, locked: false, reached: null, conditions: [] })

function backend() {
  const a = emptyPlan()
  a.lanes = [{ id: 'main', title: 'The book', hue: null, separate: false, order: 0 }, { id: 'ongoing', title: 'Ongoing', hue: null, separate: true, order: 1 }]
  a.phases = [
    ph('OU', { title: 'Outlining', laneId: 'main', order: 0, start: '2027-01-04', deadline: { kind: 'strict', date: '2027-01-31', review: null }, milestones: [ms(1, 'Done')] }),
    ph('DR', { title: 'Drafting', laneId: 'main', order: 1, after: ['OU01'], deadline: { kind: 'loose', date: '2027-04-30', review: '2027-04-25' }, milestones: [ms(1, 'Act one'), ms(2, 'Done')] }),
  ]
  a.items = [{ ...emptyItem('beats', 'process', 'Beat sheet'), phaseId: 'OU', at: [0, 0.5], steps: [{ id: 's1', text: 'Opening image', done: false, doneOn: null, date: null, time: null, estimateMinutes: null }] }]
  const plans: Record<string, SchedulePlan> = { a }
  const writer: WriterSchedule = { pledge: { low: 6, high: 10, per: 'week', times: [], shares: { a: 100 } }, library: [], own: { items: [], occurrences: [] } }
  const puts: Array<{ url: string; body: SchedulePlan }> = []
  mockFetchBy((url, init) => {
    if (init?.method === 'PUT') { const body = JSON.parse(String(init.body)); puts.push({ url, body }); return body }
    if (url.endsWith('/writer-schedule')) return writer
    if (url.endsWith('/plot')) return { schemaVersion: 1, nodes: [] }
    if (url.endsWith('/outline')) return { schemaVersion: 1, nodes: [] }
    if (url.endsWith('/analytics')) return { perChapter: [], perBook: [], nodeWordCounts: {} }
    return plans[/\/projects\/([^/]+)\/plan/.exec(url)?.[1] ?? ''] ?? {}
  })
  const last = () => puts.filter(p => p.url === '/api/projects/a/plan').at(-1)?.body
  return { puts, last }
}

async function timeline() {
  const user = userEvent.setup()
  render(<ScheduleTile projects={[{ id: 'a', title: 'The Glass Orchard', hue: 210 }]} today={TODAY} now={600} />)
  await screen.findByRole('button', { name: 'Bring the timeline into focus' })
  await user.click(screen.getByRole('button', { name: 'Bring the timeline into focus' }))
  return user
}

describe('the timeline in focus', () => {
  it('draws the lanes, phases, cards and milestones', async () => {
    backend()
    await timeline()
    const tl = screen.getByRole('group', { name: 'The timeline' })
    expect(within(tl).getByRole('button', { name: /^Phase OU Outlining, Strict · 31 Jan, 0% done/ })).toBeInTheDocument()
    expect(within(tl).getByRole('button', { name: /^Phase DR Drafting, Loose · 30 Apr, review 25 Apr/ })).toBeInTheDocument()
    expect(within(tl).getByRole('button', { name: /^Process Beat sheet, 0\/1: open it/ })).toBeInTheDocument()
    expect(within(tl).getByRole('button', { name: /^Milestone DR01, Act one/ })).toBeInTheDocument()
    expect(within(tl).getByText('The book')).toBeInTheDocument()
  })

  it('opens a phase in its editor and saves a new title', async () => {
    const { last } = backend()
    const user = await timeline()
    await user.click(screen.getByRole('button', { name: /^Phase DR Drafting/ }))
    const editor = screen.getByRole('region', { name: 'The phase DR Drafting' })
    const title = within(editor).getByLabelText('Title')
    await user.clear(title)
    await user.type(title, 'Drafting the book')
    await user.tab()
    await waitFor(() => expect(last()?.phases.find(p => p.id === 'DR')?.title).toBe('Drafting the book'), { timeout: 2000 })
  })

  it('moves a phase a day with Alt and an arrow, its deadline with it', async () => {
    const { last } = backend()
    const user = await timeline()
    screen.getByRole('button', { name: /^Phase OU Outlining/ }).focus()
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}')
    await waitFor(() => expect(last()?.phases.find(p => p.id === 'OU')).toMatchObject({ start: '2027-01-05', deadline: { date: '2027-02-01' } }), { timeout: 2000 })
  })

  it('adds a phase at the end of a lane and opens it', async () => {
    const { last } = backend()
    const user = await timeline()
    await user.click(screen.getByRole('button', { name: 'Add a phase to The book' }))
    expect(screen.getByRole('region', { name: 'The phase ANP A new phase' })).toBeInTheDocument()
    await waitFor(() => expect(last()?.phases.find(p => p.id === 'ANP')).toMatchObject({ laneId: 'main', after: ['DR02'] }), { timeout: 2000 })
  })

  it('makes a measured goal in a phase, read from the project', async () => {
    const { last } = backend()
    const user = await timeline()
    await user.click(screen.getByRole('button', { name: /^Phase DR Drafting/ }))
    await user.click(within(screen.getByRole('region', { name: 'The phase DR Drafting' })).getByRole('button', { name: 'A measured goal' }))
    const builder = screen.getByRole('region', { name: 'A measured goal' })
    await within(builder).findByText(/0 of 0 plotlines complete/)
    await user.click(within(builder).getByRole('button', { name: 'Make it' }))
    await waitFor(() => expect(last()?.items.find(i => i.kind === 'goal')).toMatchObject({ phaseId: 'DR', title: 'Every complete plotline', goal: { preset: 'plotline', part: 'all' } }), { timeout: 2000 })
  })
})
