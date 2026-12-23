import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetSettingsForTests } from '../settings/settingsStore'
import { mockFetchBy } from '../test/mockFetch'
import { emptyPlanner, FACETS } from '../lib/facets'
import { emptyItem, emptyPlan } from '../api/scheduleApi'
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
    if (url === '/api/projects/p1/plan') return { ...emptyPlan(), items: [
      { ...emptyItem('draft', 'task', 'Draft the storm'), date: '2026-12-06', time: { start: 540, end: 630 } },
      { ...emptyItem('call', 'task', 'Call the editor'), date: '2026-12-06', time: { start: 840, end: 870 } },
    ] }
    if (url === '/api/writer-schedule') return { pledge: { low: 0, high: 0, per: 'week', times: [], shares: {} }, library: [], own: { items: [], occurrences: [] } }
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

  it('says Now and next along its foot, across every role, and opens the Schedule from it', async () => {
    render(<Harness />)
    const strip = await screen.findByRole('button', { name: 'Now: Draft the storm, until 10:30. Next: Call the editor, at 14:00, in 4 h 18. Open the Schedule' })
    expect(strip.querySelectorAll('.nnDot')).toHaveLength(2)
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
  it('has nothing for the interfaces: each closes from its own button', () => {
    render(<MemoryRouter><ShellBar currentUser={{ displayName: 'Mara Quill', orgId: 'ORG-1', role: 'user' }} drawer={null} onDrawer={() => {}} /></MemoryRouter>)
    expect(screen.queryByRole('group', { name: /^Interfaces/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Writer' })).toBeNull()
  })
})
