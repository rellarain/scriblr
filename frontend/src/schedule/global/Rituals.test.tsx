import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { emptyItem, emptyPhase, emptyPlan, emptyRepeat, type OwnPlan, type SchedulePlan, type WriterSchedule } from '../../api/scheduleApi'
import { mockFetchBy } from '../../test/mockFetch'
import ScheduleTile from './ScheduleTile'

const TODAY = '2027-01-13' // a Wednesday

function backend() {
  const a = emptyPlan()
  a.lanes = [{ id: 'main', title: 'The book', hue: null, separate: false, order: 0 }]
  a.phases = [{
    ...emptyPhase('DR', 'Drafting'), laneId: 'main', start: '2027-01-04', deadline: { kind: 'loose', date: '2027-03-31', review: '2027-01-12' },
    aims: [{ id: 'aim1', text: 'Finish chapter two', done: false, week: null }],
  }]
  a.items = [
    { ...emptyItem('lt', 'task', 'Name the lieutenant'), phaseId: 'DR', date: '2027-01-11', addedOn: '2027-01-04', estimateMinutes: 45 },
    { ...emptyItem('words', 'routine', 'Morning words'), phaseId: 'DR', addedOn: '2027-01-01', time: { start: 480, end: 540 }, repeat: { ...emptyRepeat('regular'), days: [0, 1, 2, 3, 4] } },
  ]
  a.occurrences = [{ itemId: 'words', date: '2027-01-11', status: 'done', doneOn: '2027-01-11', movedTo: null, time: null, steps: [], minutes: null },
    { itemId: 'words', date: '2027-01-12', status: 'done', doneOn: '2027-01-12', movedTo: null, time: null, steps: [], minutes: null }]
  const plans: Record<string, SchedulePlan> = { a }
  const writer: WriterSchedule = { pledge: { low: 6, high: 10, per: 'week', times: [{ days: [0, 1, 2, 3, 4], time: { start: 540, end: 720 } }], shares: { a: 100 } }, library: [], own: { items: [], occurrences: [] } }
  const puts: Array<{ url: string; body: unknown }> = []
  mockFetchBy((url, init) => {
    if (init?.method === 'PUT') { const body = JSON.parse(String(init.body)); puts.push({ url, body }); return url.includes('writer-schedule') ? { ...writer, own: body } : body }
    if (url.endsWith('/writer-schedule')) return writer
    if (url.includes('/activity/facets')) return { today: TODAY, events: [], daily: { [TODAY]: { outline: 0, plot: 3, draft: 620, revision: 0, project: 0, flagsApplied: 0, flagsResolved: 0, books: {}, kinds: {} } }, monthly: {} }
    return plans[/\/projects\/([^/]+)\/plan/.exec(url)?.[1] ?? ''] ?? {}
  })
  const lastPlan = () => puts.filter(p => p.url === '/api/projects/a/plan').at(-1)?.body as SchedulePlan | undefined
  const lastOwn = () => puts.filter(p => p.url === '/api/writer-schedule/own').at(-1)?.body as OwnPlan | undefined
  return { lastPlan, lastOwn }
}

async function tile(now = 600) {
  const user = userEvent.setup()
  render(<ScheduleTile projects={[{ id: 'a', title: 'The Glass Orchard', hue: 210 }]} today={TODAY} now={now} />)
  await screen.findByRole('button', { name: 'Plan today' })
  await screen.findAllByText('Morning words')
  return user
}

describe('the day’s and the week’s routines', () => {
  it('plans today: places what was carried in the free pledged time, and ticks an aim', async () => {
    const { lastPlan } = backend()
    const user = await tile()
    await user.click(screen.getByRole('button', { name: 'Plan today' }))
    const plan = screen.getByRole('region', { name: /^Plan today · Wed 13 Jan/ })
    expect(within(plan).getByText('Name the lieutenant')).toBeInTheDocument()
    expect(within(plan).getByText(/10:00–12:00\./)).toBeInTheDocument()
    await user.click(within(plan).getByRole('button', { name: 'At 10:00' }))
    await user.click(within(plan).getByRole('checkbox'))
    await waitFor(() => {
      const saved = lastPlan()
      expect(saved?.items.find(i => i.id === 'lt')).toMatchObject({ date: TODAY, time: { start: 600, end: 645 } })
      expect(saved?.phases[0].aims[0]).toMatchObject({ done: true })
    }, { timeout: 2000 })
  })

  it('wraps up the day, and keeps a note for tomorrow among the writer’s own items', async () => {
    const { lastOwn } = backend()
    const user = await tile(1200)
    await user.click(screen.getByRole('button', { name: 'Wrap up the day' }))
    const wrap = screen.getByRole('region', { name: /^Wrap up · Wed 13 Jan/ })
    expect(await within(wrap).findByText('620')).toBeInTheDocument() // words today, from the activity log
    expect(within(wrap).getByText('Missed, if not done by tonight')).toBeInTheDocument()
    await user.type(within(wrap).getByLabelText('A note for tomorrow'), 'the duel')
    await user.click(within(wrap).getByRole('button', { name: 'Keep it for tomorrow' }))
    await waitFor(() => expect(lastOwn()?.items[0]).toMatchObject({ title: 'Where to start: the duel', date: '2027-01-14', kind: 'task' }), { timeout: 2000 })
  })

  it('reviews the week: a loose deadline whose review day has come is kept for another week', async () => {
    const { lastPlan } = backend()
    const user = await tile()
    await user.click(screen.getByRole('button', { name: 'Weekly review' }))
    const review = screen.getByRole('region', { name: /^Weekly review · 11 Jan – 17 Jan/ })
    expect(within(review).getByText('Review day: DR Drafting')).toBeInTheDocument()
    expect(within(review).getByText(/2 of 2 this week · streak 2/)).toBeInTheDocument()
    await user.click(within(review).getByRole('button', { name: 'Keep it, review in a week' }))
    await waitFor(() => expect(lastPlan()?.phases[0].deadline).toMatchObject({ date: '2027-03-31', review: '2027-01-20' }), { timeout: 2000 })
  })

  it('shows how a routine is kept when it is opened', async () => {
    backend()
    const user = await tile()
    await user.click(screen.getByRole('button', { name: 'Day' }))
    await user.click(screen.getByTitle(/^Morning words, 08:00 to 09:00/))
    const opened = screen.getByRole('region', { name: 'Morning words' })
    expect(within(opened).getByText('Times in a row')).toBeInTheDocument()
    expect(within(opened).getByText('2 of 2')).toBeInTheDocument() // this week: Mon and Tue done; today counts once it is done
    expect(within(opened).getByRole('img', { name: /how much of its tasks were done/ })).toBeInTheDocument()
  })
})
