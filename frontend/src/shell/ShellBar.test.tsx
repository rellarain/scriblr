import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetSettingsForTests } from '../settings/settingsStore'
import { mockFetchBy } from '../test/mockFetch'
import { emptyPlanner, FACETS } from '../lib/facets'
import ShellBar from './ShellBar'
import type { DrawerKind } from './ShellDrawer'

const zeros = () => Object.fromEntries(FACETS.map(f => [f, Array(144).fill(0)])) as Record<string, number[]>
const shift = (id: string, startSlot: number, endSlot: number) => ({ id, title: id, facet: 'draft', date: '2026-12-06', startSlot, endSlot, targetNodeId: null, targetTree: null, target: null, recurrence: null, pauses: [], skipped: [], overrides: {} })

beforeEach(() => {
  window.localStorage.clear()
  __resetSettingsForTests()
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.setSystemTime(new Date(2026, 11, 6, 9, 42))
  mockFetchBy(url => {
    if (url === '/api/activity/ribbon') return { date: '2026-12-06', today: zeros(), average: zeros() }
    if (url === '/api/projects') return [{ projectId: 'p1', title: 'Orchard' }]
    if (url === '/api/projects/p1/planner') return { ...emptyPlanner(), shifts: [shift('morning', 42, 54)] }
    if (url.startsWith('/api/account')) return { name: 'Mara', displayName: 'Mara', orgId: 'ORG-1', roles: ['writer'], picture: null }
    return {}
  })
  return () => vi.useRealTimers()
})

// The bar with the drawer state App.tsx keeps: one drawer at a time.
function Harness() {
  const [drawer, setDrawer] = useState<DrawerKind | null>(null)
  return (
    <MemoryRouter>
      <ShellBar
        view="learning"
        currentUser={{ displayName: 'Mara Quill', orgId: 'ORG-1', role: 'user' }}
        drawer={drawer} onDrawer={kind => setDrawer(open => (open === kind ? null : kind))}
      />
      <output data-testid="drawer">{drawer ?? 'none'}</output>
    </MemoryRouter>
  )
}

describe('the UUI bar (the shell round)', () => {
  it('opens UUI from the account card and the Schedule from the Clock, one at a time', () => {
    render(<Harness />)
    const drawer = () => screen.getByTestId('drawer').textContent
    fireEvent.click(screen.getByRole('button', { name: /^Open user panel/ }))
    expect(drawer()).toBe('user')
    fireEvent.click(screen.getByRole('button', { name: 'Open the Schedule' }))
    expect(drawer()).toBe('schedule')
    expect(screen.getByRole('button', { name: 'Close the Schedule' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Close the Schedule' }))
    expect(drawer()).toBe('none')
  })

  it("draws today's schedule along its foot, by role, and opens the Schedule from it", async () => {
    render(<Harness />)
    const strip = await screen.findByRole('button', { name: /^Today: Writing 07:00 to 09:00\. Open the Schedule$/ })
    await waitFor(() => expect(strip.querySelectorAll('.scheduleStripBlock')).toHaveLength(1))
    expect(strip.querySelector<HTMLElement>('.scheduleStripNow')!.style.left).toBe(`${(58 / 144) * 100}%`)
    fireEvent.click(strip)
    expect(screen.getByTestId('drawer').textContent).toBe('schedule')
  })

  it('holds the account card and the Clock, and no page buttons or Admin and Helper toggles (the interfaces open from All Interfaces)', () => {
    render(<Harness />)
    expect(screen.getByRole('group', { name: 'Clock' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Learning' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Writer' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Admin/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Helper/ })).toBeNull()
  })
  it('shows a button for each interface while one is maximized, the one shown pressed, to switch (SR7)', () => {
    const onInterface = vi.fn()
    const user = { displayName: 'Mara Quill', orgId: 'ORG-1', role: 'user' as const }
    const { rerender } = render(<MemoryRouter><ShellBar view="home" pages={['writer', 'learning']} onInterface={onInterface} currentUser={user} drawer={null} onDrawer={() => {}} /></MemoryRouter>)
    expect(screen.queryByRole('group', { name: /^Interfaces/ })).toBeNull()
    rerender(<MemoryRouter><ShellBar view="learning" pages={['writer', 'learning']} onInterface={onInterface} currentUser={user} drawer={null} onDrawer={() => {}} /></MemoryRouter>)
    const group = screen.getByRole('group', { name: 'Interfaces: one is maximized' })
    const buttons = [...group.querySelectorAll('button')]
    expect(buttons.map(b => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['Welcome', 'false'], ['Learning', 'true'], ['Writer', 'false']])
    fireEvent.click(screen.getByRole('button', { name: 'Writer' }))
    expect(onInterface).toHaveBeenCalledWith('writer')
  })
})
