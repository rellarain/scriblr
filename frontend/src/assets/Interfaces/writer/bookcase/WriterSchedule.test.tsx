import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { emptyItem, emptyPhase, emptyPlan, type LibraryEntry, type Pledge, type SchedulePlan, type WriterSchedule as Writer } from '../../../../api/scheduleApi'
import { mockFetchBy } from '../../../../test/mockFetch'
import WriterSchedule from './WriterSchedule'

const PROJECTS = [{ id: 'a', title: 'The Glass Orchard' }, { id: 'b', title: 'Salt Roads' }, { id: 'c', title: 'Wren' }]

function backend() {
  const a = emptyPlan()
  a.lanes = [{ id: 'main', title: 'The project', hue: null, separate: false, order: 0 }]
  a.phases = [{ ...emptyPhase('DR', 'Drafting'), laneId: 'main', start: '2027-01-04' }]
  const plans: Record<string, SchedulePlan> = { a, b: emptyPlan(), c: emptyPlan() }
  const library: LibraryEntry[] = [
    { id: 'lib_rev', kind: 'phase', title: 'Revising', item: null, phase: { phase: emptyPhase('RV', 'Revising'), items: [] }, durations: [], timesDone: 0, usedIn: [] },
    { id: 'lib_sprint', kind: 'routine', title: 'Morning sprint', item: { ...emptyItem('x', 'routine', 'Morning sprint'), estimateMinutes: 45 }, phase: null, durations: [], timesDone: 0, usedIn: [] },
  ]
  const writer: Writer = { pledge: { low: 6, high: 10, per: 'week', times: [], shares: { a: 60, b: 40 } }, library, own: { items: [], occurrences: [] } }
  const puts: Array<{ url: string; body: unknown }> = []
  mockFetchBy((url, init) => {
    if (init?.method === 'PUT') {
      const body = JSON.parse(String(init.body))
      puts.push({ url, body })
      return body
    }
    if (url.endsWith('/writer-schedule')) return writer
    const id = /\/projects\/([^/]+)\/plan/.exec(url)?.[1]
    return id ? plans[id] : {}
  })
  const last = (end: string) => [...puts].reverse().find(p => p.url.endsWith(end))?.body
  return { puts, last }
}

describe('the pledge and the library, in the Writer’s settings', () => {
  it('changes the pledge: its hours, a pledged time and the shares', async () => {
    const { last } = backend()
    const user = userEvent.setup()
    render(<WriterSchedule projects={PROJECTS} open={null} />)
    const card = within(await screen.findByRole('region', { name: 'Your pledge' }))
    expect(card.getByLabelText("The Glass Orchard's share, in percent")).toHaveValue(60)
    expect(card.getByText('All of it is shared.')).toBeInTheDocument()
    await user.selectOptions(card.getByLabelText('Hours per'), 'day')
    expect(card.getByText('That is 42 to 70 hours a week.')).toBeInTheDocument()
    await user.click(card.getByRole('button', { name: 'A pledged time' }))
    await user.click(card.getByRole('button', { name: 'Saturday' }))
    await user.click(card.getByRole('button', { name: 'Share it evenly' }))
    await waitFor(() => expect(last('/writer-schedule/pledge')).toEqual<Pledge>({
      low: 6, high: 10, per: 'day', times: [{ days: [0, 1, 2, 3, 4, 5], time: { start: 540, end: 660 } }], shares: { a: 34, b: 33, c: 33 },
    }), { timeout: 2000 })
    expect(card.getByText('All of it is shared.')).toBeInTheDocument()
  })

  it('copies a phase from the library into a project, and takes an entry out', async () => {
    const { last } = backend()
    const user = userEvent.setup()
    render(<WriterSchedule projects={PROJECTS} open="a" />)
    const card = within(await screen.findByRole('region', { name: 'Your library' }))
    expect(card.getByRole('button', { name: /Processes and checklists 0/ })).toHaveAttribute('aria-pressed', 'true')
    await user.click(card.getByRole('button', { name: /Phases 1/ }))
    await user.click(card.getByRole('button', { name: 'Change or copy Revising' }))
    await user.click(card.getByRole('button', { name: "Copy Revising into this project's plan" }))
    expect(card.getByRole('status')).toHaveTextContent('Revising is in The Glass Orchard\'s plan as RE, after its last phase.')
    await waitFor(() => expect((last('/projects/a/plan') as SchedulePlan | undefined)?.phases.map(p => [p.id, p.after])).toEqual([['DR', []], ['RE', ['DR01']]]), { timeout: 2000 })
    expect((last('/writer-schedule/library') as LibraryEntry[]).find(e => e.id === 'lib_rev')!.usedIn).toEqual(['a'])

    await user.click(card.getByRole('button', { name: /Routines and exercises 1/ }))
    expect(card.getByText(/Routine · about 45 min/)).toBeInTheDocument()
    await user.click(card.getByRole('button', { name: 'Change or copy Morning sprint' }))
    await user.click(card.getByRole('button', { name: 'Take it out' }))
    await user.click(card.getByRole('button', { name: 'Take it out of the library' }))
    await waitFor(() => expect((last('/writer-schedule/library') as LibraryEntry[]).map(e => e.id)).toEqual(['lib_rev']), { timeout: 2000 })
    expect(card.getByText(/None yet\. Open a routine/)).toBeInTheDocument()
  })
})
