import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyPlanner, type Planner } from '../lib/facets'
import { getKv } from '../settings/settingsStore'
import { rolesOf } from '../assets/Interfaces/user/UserSchedule'
import RoleSchedule from './RoleSchedule'
import { __resetCalendarForTests } from './calendarStore'
import { weeklyOn, type RoleBlock } from './roleCalendar'

// The Schedule console (UUI U5) against a pretend backend: the user's own blocks (/api/calendar) and a project's planner.

let blocks: RoleBlock[]
let planner: Planner
let puts: Array<{ url: string; body: unknown }>
const reply = (status: number, body: unknown) => ({ ok: status < 400, status, statusText: '', json: async () => body })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-05T12:00:00'))
  __resetCalendarForTests()
  blocks = [{ id: 'b1', role: 'reading', kind: 'club', title: 'Book club', date: '2026-12-03', startSlot: 114, endSlot: 120, allDay: false, recurrence: weeklyOn([3], '2026-12-03'), pauses: [], skipped: [], overrides: {}, note: '' }]
  planner = { ...emptyPlanner(), shifts: [{ id: 's1', title: 'Chapter 12', facet: 'draft', date: '2026-11-30', startSlot: 54, endSlot: 66, targetNodeId: null, targetTree: null, target: null, recurrence: weeklyOn([0, 2], '2026-11-30'), pauses: [], skipped: [], overrides: {} }] }
  puts = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    if (init?.method === 'PUT') puts.push({ url, body })
    if (url === '/api/calendar') {
      if (init?.method === 'PUT') blocks = (body as { blocks: RoleBlock[] }).blocks
      return reply(200, { schemaVersion: 1, blocks })
    }
    if (url === '/api/projects') return reply(200, [{ projectId: 'p1', title: 'Harbour Lights' }])
    if (url === '/api/projects/p1/planner') {
      if (init?.method === 'PUT') planner = body as Planner
      return reply(200, planner)
    }
    return reply(404, { detail: 'Not here' })
  }))
})
afterEach(() => { vi.useRealTimers() })

describe('the Schedule console', () => {
  it("shows the user's own blocks, and changes a repeating one on one day", async () => {
    render(<RoleSchedule roles={['reading', 'learning', 'admin']} label="Schedule" />)
    await screen.findByRole('button', { name: /^Book club/ })
    // The series' first day changes the whole series (as in the Writer's Agenda): the next Thursday is changed alone.
    fireEvent.click(screen.getByRole('button', { name: 'The week after' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Book club, Reading, Book club · 19:00–20:00 · repeats/ }))
    const editor = screen.getByRole('complementary', { name: 'The chosen reading block' })
    expect(within(editor).getByRole('button', { name: 'This day' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(editor).getByRole('button', { name: 'Thu' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.change(within(editor).getByLabelText('From'), { target: { value: '18:30' } })
    await waitFor(() => expect(blocks[0].overrides['2026-12-10']).toEqual({ startSlot: 111 }))
    expect(blocks[0].startSlot).toBe(114) // the other Thursdays stay
    fireEvent.click(within(screen.getByRole('complementary', { name: 'The chosen reading block' })).getByRole('button', { name: 'Fri' }))
    await waitFor(() => expect(blocks[0].recurrence?.days).toEqual([3, 4]))
    fireEvent.click(within(screen.getByRole('complementary', { name: 'The chosen reading block' })).getByRole('button', { name: 'Remove every day' }))
    await waitFor(() => expect(blocks).toEqual([]))
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('adds a block of a role it shows, on today in this week, and opens it', async () => {
    render(<RoleSchedule roles={['reading', 'learning', 'admin']} label="Schedule" />)
    await screen.findByRole('button', { name: /^Book club/ })
    const add = screen.getByLabelText('Add') as HTMLSelectElement
    expect([...add.options].map(o => o.text)).toEqual(['+ Add…', 'Reading session', 'Book club', 'Study session', 'Learning deadline', 'Admin block', 'Admin deadline'])
    fireEvent.change(add, { target: { value: [...add.options].find(o => o.text === 'Learning deadline')?.value } })
    await waitFor(() => expect(blocks).toHaveLength(2))
    expect(blocks[1]).toMatchObject({ role: 'learning', kind: 'deadline', date: '2026-12-05', allDay: true })
    const editor = await screen.findByRole('complementary', { name: 'The chosen learning block' })
    fireEvent.change(within(editor).getByLabelText('Title'), { target: { value: 'Quiz due: Scene goals' } })
    fireEvent.blur(within(editor).getByLabelText('Title'))
    await waitFor(() => expect(blocks[1].title).toBe('Quiz due: Scene goals'))
    expect(screen.getByRole('button', { name: /^Quiz due: Scene goals, Learning/ })).toBeTruthy()
  })

  it("shows writing sessions from the planners and changes one on every day; a new one goes in the account's planner", async () => {
    render(<RoleSchedule roles={['writing']} label="Writing" />)
    const monday = await screen.findByRole('button', { name: /^Chapter 12, Writing, Harbour Lights · 09:00–11:00 · repeats, Monday/ })
    expect(screen.getAllByRole('button', { name: /^Chapter 12, Writing/ })).toHaveLength(2)
    expect(screen.queryByRole('group', { name: 'Roles shown' })).toBeNull() // one role: no role choice
    fireEvent.click(monday)
    const editor = screen.getByRole('complementary', { name: 'The chosen writing block' })
    fireEvent.click(within(editor).getByRole('button', { name: 'Every day' }))
    fireEvent.change(within(editor).getByLabelText('To'), { target: { value: '11:30' } })
    await waitFor(() => expect(planner.shifts[0].endSlot).toBe(69))
    expect(puts.at(-1)?.url).toBe('/api/projects/p1/planner')
    fireEvent.click(screen.getByRole('button', { name: 'Writing session' }))
    await waitFor(() => expect(getKv<Planner>('scriblr.writer.planner.account')?.shifts).toHaveLength(1))
    expect(getKv<Planner>('scriblr.writer.planner.account')?.shifts[0]).toMatchObject({ date: '2026-12-05', startSlot: 54, endSlot: 60, facet: 'draft' })
  })

  it('moves by weeks and days, and hides a role', async () => {
    render(<RoleSchedule roles={['writing', 'reading']} label="Schedule" />)
    await screen.findByRole('button', { name: /^Book club/ })
    fireEvent.click(screen.getByRole('button', { name: 'The week after' }))
    expect(await screen.findByRole('button', { name: /^Book club, .*Thursday, (Dec 10|10 Dec)/ })).toBeTruthy()
    fireEvent.click(within(screen.getByRole('group', { name: 'Roles shown' })).getByRole('checkbox', { name: 'Reading' }))
    expect(screen.queryByRole('button', { name: /^Book club/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    fireEvent.click(within(screen.getByRole('group', { name: 'View' })).getByRole('button', { name: 'Day' }))
    expect(screen.queryAllByRole('button', { name: /^Chapter 12/ })).toHaveLength(0) // Saturday: no session
  })

  it('shows the roles the account holds, Learning always', () => {
    expect(rolesOf(null)).toEqual(['writing', 'reading', 'learning', 'helper', 'admin'])
    expect(rolesOf(['writer', 'helper'])).toEqual(['writing', 'learning', 'helper'])
    expect(rolesOf(['reader'])).toEqual(['reading', 'learning'])
  })
})
