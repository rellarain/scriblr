import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyPlanner, newChecklist, newTask, type Planner } from '../../../../../lib/facets'
import { mockFetchBy } from '../../../../../test/mockFetch'
import { holdTile } from '../../../../../test/tileDrag'
import { planStore } from '../../schedule/planStore'
import { localToday } from '../../schedule/useSchedule'
import Schedule from './Schedule'

const today = localToday()
const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7
const plans: Record<string, Planner> = {}
const onExercise = vi.fn()

beforeEach(() => {
  onExercise.mockClear()
  plans.glass = {
    ...emptyPlanner(),
    checklists: [newChecklist('week', 'This week'), newChecklist('list_exercises', 'Writing exercises', { order: 1 }), newChecklist('steps', 'Revise a chapter', { order: 2, ordered: true, reusable: true })],
    items: [
      newTask('i1', 'Draft the canal scene', today, { listId: 'week', order: 0, dueDate: today }), newTask('i2', 'Name the ferry', today, { listId: 'week', order: 1 }),
      newTask('x1', 'A room', today, { listId: 'list_exercises', exercise: true, estimateMinutes: 10 }),
      newTask('s1', 'Read it', today, { listId: 'steps', order: 0 }), newTask('s2', 'Cut it', today, { listId: 'steps', order: 1 }),
    ],
    shifts: [{ id: 'morning', title: 'Draft, two hours', facet: 'draft', date: today, startSlot: 48, endSlot: 60, targetNodeId: null, targetTree: null, target: null, pauses: [], skipped: [], overrides: {}, recurrence: { kind: 'weekly', every: 1, unit: 'day', days: [weekday], rangeMax: null, anchor: today, until: null } }],
    goals: [{ id: 'g', facet: 'draft', scope: 'project', nodeId: null, kind: null, daily: 1000, weekly: null, total: null, deadline: null }],
  }
  plans.salt = emptyPlanner()
  mockFetchBy((url, init) => {
    const id = /projects\/(\w+)/.exec(url)?.[1] ?? ''
    if (url.endsWith('/planner')) return init?.method === 'PUT' ? JSON.parse(String(init.body)) : plans[id]
    if (url.endsWith('/activity/facets')) return { today, events: id === 'glass' ? [{ ts: 'a', date: today, slot: 80, facet: 'draft', action: 'words', nodeId: 'm', kind: 'moment', label: 'The vault', amount: 640 }] : [], daily: id === 'glass' ? { [today]: { outline: 0, plot: 0, draft: 640, revision: 0, project: 0, flagsApplied: 0, flagsResolved: 0, books: {}, kinds: {} } } : {}, monthly: {} }
    if (url.endsWith('/analytics')) return { totals: { totalWordCount: 640 }, nodeWordCounts: {} }
    if (/\/(outline|plot)$/.test(url)) return { nodes: url.endsWith('outline') && id === 'glass' ? [{ id: 'c1', kind: 'chapter', parentId: null, title: 'The ferry' }] : [] }
    return []
  })
})

const PROJECTS = [{ id: 'glass', title: 'The Glass Harbor', hue: 205 }, { id: 'salt', title: 'Saltmarsh', hue: 92 }]
const show = async (open: string | null = null) => {
  const view = render(<Schedule projects={PROJECTS} open={open} savedAt="" onExercise={onExercise} />)
  await screen.findByText('Draft the canal scene', { selector: 'button' })
  return view
}
const now = () => planStore.get('glass')!
const list = (name: string) => within(screen.getByRole('group', { name }))

describe('the Schedule with no project open', () => {
  it('has the week\u2019s sessions and what is due, the checklists, the goals and the activity', async () => {
    await show()
    const days = document.querySelectorAll<HTMLElement>('[data-day]')
    expect(days).toHaveLength(7)
    const day = within(document.querySelector<HTMLElement>(`[data-day="${today}"]`)!)
    expect(day.getByRole('button', { name: 'Draft, two hours, 8:00 AM, The Glass Harbor' })).toBeTruthy()
    expect(day.getByText('Draft the canal scene')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Words today: 640 of 1,000' })).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Activity' })).getByText('Wrote 640 words in The vault')).toBeTruthy()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Month' }))
    expect(document.querySelectorAll('[data-day]').length).toBeGreaterThanOrEqual(28)
  })

  it('changes a session on one day or on all of them', async () => {
    const user = userEvent.setup()
    await show()
    await user.click(screen.getByRole('button', { name: /^Draft, two hours/ }))
    const panel = within(screen.getByRole('form', { name: 'Session' }))
    fireEvent.change(panel.getByLabelText('What it is for'), { target: { value: 'The canal' } })
    expect(now().shifts[0]).toMatchObject({ title: 'Draft, two hours', overrides: { [today]: { title: 'The canal' } } })
    // The days can be chosen afterwards: the same change, for all of them.
    await user.click(panel.getByRole('button', { name: 'All of them' }))
    expect(now().shifts).toHaveLength(1)
    expect(now().shifts[0]).toMatchObject({ title: 'The canal', overrides: {} })
    await user.click(panel.getByRole('button', { name: 'Delete the session' }))
    expect(now().shifts).toEqual([])
  })

  it('makes a session for a project, and forgets one never named', async () => {
    const user = userEvent.setup()
    await show()
    await user.click(screen.getByRole('button', { name: 'Session' }))
    expect(now().shifts).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Close the session' }))
    expect(now().shifts).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Session' }))
    const panel = within(screen.getByRole('form', { name: 'New session' }))
    fireEvent.change(panel.getByLabelText('What it is for'), { target: { value: 'Outline' } })
    fireEvent.change(panel.getByLabelText('Project'), { target: { value: 'salt' } })
    expect(now().shifts).toHaveLength(1)
    expect(planStore.get('salt')!.shifts).toMatchObject([{ title: 'Outline', recurrence: null }])
  })

  it('adds a goal and shows how far it is', async () => {
    const user = userEvent.setup()
    await show()
    await user.click(screen.getByRole('button', { name: 'Add a goal' }))
    fireEvent.change(screen.getByLabelText('For'), { target: { value: 'glass' } })
    await user.type(screen.getByLabelText('In all'), '90000')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(now().goals[1]).toMatchObject({ facet: 'draft', total: 90000, scope: 'project' })
    expect(screen.getByRole('img', { name: 'Words, The Glass Harbor: 640 of 90,000' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Delete the goal: Words, The Glass Harbor' }))
    expect(now().goals).toHaveLength(1)
  })
})

describe('the checklists', () => {
  it('ticks an item, adds one with its day, and opens one to change it', async () => {
    const user = userEvent.setup()
    await show()
    await user.click(list('This week').getByRole('checkbox', { name: 'Name the ferry' }))
    expect(now().items.find(i => i.id === 'i2')!.doneOn).toBe(today)
    await user.type(list('This week').getByLabelText('Add to This week'), 'Read it aloud today{Enter}')
    expect(now().items.at(-1)).toMatchObject({ label: 'Read it aloud', listId: 'week', order: 2, dueDate: today, exercise: false })
    await user.click(list('This week').getByRole('button', { name: 'Name the ferry' }))
    fireEvent.change(screen.getByLabelText('List'), { target: { value: 'steps' } })
    expect(now().items.find(i => i.id === 'i2')!.listId).toBe('steps')
  })

  it('keeps a list done in order in order, and starts it again', async () => {
    const user = userEvent.setup()
    await show()
    const steps = () => list('Revise a chapter')
    expect(steps().getByRole('checkbox', { name: 'Cut it' })).toBeDisabled()
    await user.click(steps().getByRole('checkbox', { name: 'Read it' }))
    await user.click(steps().getByRole('checkbox', { name: 'Cut it' }))
    await user.click(steps().getByRole('button', { name: 'Start again' }))
    expect(steps().getAllByRole('checkbox').map(c => (c as HTMLInputElement).checked)).toEqual([false, false])
  })

  it('moves an item by the keys on its grip and by dragging it', async () => {
    await show()
    const order = () => now().items.filter(i => i.listId === 'week').sort((a, b) => a.order! - b.order!).map(i => i.id)
    const grip = () => screen.getByRole('button', { name: /^Move Name the ferry/ })
    fireEvent.keyDown(grip(), { key: 'ArrowUp' })
    expect(order()).toEqual(['i2', 'i1'])
    // Every box is at 0, 0 in the test page: give the row it goes to a place.
    const row = document.querySelector<HTMLElement>('[data-row="i1"]')!
    row.getBoundingClientRect = () => ({ left: 0, right: 200, top: 100, bottom: 130, height: 30, width: 200 } as DOMRect)
    const held = holdTile(grip(), { x: 10, y: 10 })
    held.moveTo(50, 125)
    expect(row).toHaveClass('bkAfter')
    held.drop()
    expect(order()).toEqual(['i1', 'i2'])
  })

  it('makes a list, names it, and deletes it once sure', async () => {
    const user = userEvent.setup()
    await show()
    await user.click(screen.getByRole('button', { name: 'List' }))
    await user.type(screen.getByLabelText('Name'), 'Before revising')
    expect(now().checklists!.at(-1)).toMatchObject({ name: 'Before revising', order: 3 })
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Delete it and its items' }))
    expect(now().checklists).toHaveLength(3)
  })

  it('starts a timed exercise', async () => {
    await show()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Start: A room, 10 minutes' }))
    expect(onExercise).toHaveBeenCalledWith('glass', expect.objectContaining({ id: 'x1' }))
  })
})

describe('the Schedule beside an open project', () => {
  it('is that project\u2019s day in one column', async () => {
    await show('glass')
    expect(document.querySelector('[data-day]')).toBeNull()
    expect(within(screen.getByRole('region', { name: 'Words today' })).getByText('640 of 1,000')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Sessions' })).getAllByText(/^Draft, two hours/).map(x => x.textContent)).toEqual(['Draft, two hours', 'Draft, two hours, 8:00 AM'])
    expect(list('This week').getByRole('checkbox', { name: 'Name the ferry' })).toBeTruthy()
    expect(screen.queryByText('Saltmarsh')).toBeNull()
  })

  it('reads the activity again after a save', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { rerender } = await show('glass')
    const asked = () => vi.mocked(fetch).mock.calls.filter(c => String(c[0]).endsWith('/activity/facets')).length
    const before = asked()
    rerender(<Schedule projects={PROJECTS} open="glass" savedAt="1" onExercise={onExercise} />)
    await act(async () => { await vi.advanceTimersByTimeAsync(1600) })
    await waitFor(() => expect(asked()).toBe(before + 1))
    vi.useRealTimers()
  })
})
