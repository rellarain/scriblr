import { useState } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutlineNode, ProjectIndex } from '../../../../api/types'
import { getKv, setKv } from '../../../../settings/settingsStore'
import { __resetSittingForTests, isSitting } from '../../../../shell/sittingStore'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { mockFetchBy } from '../../../../test/mockFetch'
import { LAST_OPEN_KEY } from '../desk/useDeskLayout'
import { __resetOpenProjectRequestForTests, requestOpenProject } from '../openProjectRequest'
import Bookcase from './Bookcase'

// The Writer as a desk (D2): with the switch on, an open project is three sections in place of the tiles. What is in each has its own tests.
vi.mock('../../../../deskSwitch', () => ({ DESK: true }))
vi.mock('./settings/SettingsTile', () => ({ default: () => <p>The settings</p> }))
vi.mock('./outline/OutlineTile', () => ({ default: () => <p>The outline</p> }))
vi.mock('../desk/outline/OutlineTab', () => ({ default: () => <p>The outline</p> }))
vi.mock('./plot/PlotTile', () => ({ default: () => <p>The plot</p> }))
vi.mock('../desk/plot/PlotTab', () => ({ default: () => <p>The plot</p> }))
vi.mock('./scratch/ScratchTile', () => ({ default: () => <p>The notes</p> }))
vi.mock('./draft/DraftTile', () => ({
  default: ({ show, quiet, onQuiet, onPlace }: { show: { key: string; start: number } | null; quiet: boolean; onQuiet: (on: boolean) => void; onPlace?: (key: string, offset: number) => void }) => (
    <div>
      <p>{show ? `The caret is put at ${show.key}, ${show.start}` : 'The page as it was'}</p>
      <button type="button" aria-pressed={quiet} onClick={() => onQuiet(!quiet)}>Only the page</button>
      <button type="button" onClick={() => onPlace?.('c1', 40)}>Type in chapter one</button>
      <button type="button" onClick={() => onPlace?.('project', 7)}>Type in the project’s text</button>
    </div>
  ),
}))

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, over: Partial<OutlineNode> = {}) =>
  ({ id, kind, parentId, order: 0, title: id, synopsis: '', draftRef: null, plotlineIds: [], ...over } as OutlineNode)
const project = (projectId: string, title: string) => ({ projectId, title, settings: {} } as unknown as ProjectIndex)
const PROJECTS = [project('glass', 'The Glass Harbor'), project('salt', 'Saltmarsh')]
const OUTLINE = [node('b1', 'book', null, { title: 'Low Water' }), node('c1', 'chapter', 'b1'), node('c1-text', 'moment', 'c1', { freeDraft: true })]
const BARS = { words: { done: 0, total: 0 }, plotlines: [] }

const opened = vi.fn()
const picked = vi.fn()
function Harness({ listed = true }: { listed?: boolean }) {
  const [open, setOpen] = useState<string | null>(null)
  const [pickedId, setPicked] = useState<string | null>(null)
  const active = PROJECTS.find(p => p.projectId === open)
  return (
    <Bookcase
      w={makeWorkspace({
        projects: listed ? PROJECTS : [], projectsStatus: 'idle', projectOutlines: { glass: OUTLINE, salt: [] }, projectProgress: {}, shelfBars: { glass: BARS, salt: BARS },
        hasOpenProject: active !== undefined, activeProjectId: open, activeProject: active, outlineStatus: 'idle', warnings: [], plotNodes: [], outlineNodes: open === 'glass' ? OUTLINE : [], plotStatus: 'idle', plotNodeById: new Map(),
        projectHue: 205, projectHueOf: () => 205, pickedId, pickOutline: (id: string | null) => { picked(id); setPicked(id) },
        saveStatus: { state: 'saved', lastSavedAt: null }, saveCountdown: { nextSaveAt: null, wait: null }, history: { canUndo: () => false, canRedo: () => false },
        openProject: async (id: string, nodeId?: string) => { opened(id, nodeId); setOpen(id) }, backToShelves: () => setOpen(null), createProject: async () => {},
      })}
    />
  )
}

const shelf = (name: string) => screen.getByRole('region', { name })
let stopped: { nodeId: string | null; offset: number; at: string } | null
let fetched: ReturnType<typeof mockFetchBy>
const patches = () => fetched.mock.calls.filter(([url, init]) => String(url).endsWith('/projects/glass/desk') && init?.method === 'PATCH').map(([, init]) => JSON.parse(String(init?.body)))

beforeEach(() => {
  window.localStorage.clear()
  __resetSittingForTests()
  __resetOpenProjectRequestForTests()
  opened.mockClear()
  picked.mockClear()
  stopped = null
  fetched = mockFetchBy(url => (url.endsWith('/desk') ? { stoppedAt: stopped, next: '' } : {}))
})

describe('the bookcase, with the desk on', () => {
  it('opens a project as three sections, with the bookcase’s whole width and no tiles to arrange', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open The Glass Harbor' }))
    const glass = within(shelf('The Glass Harbor'))
    for (const name of ['Project and Outline', 'Draft', 'Plot and Notes']) expect(glass.getByRole('region', { name })).toBeTruthy()
    expect(glass.getAllByRole('tab').map(t => [t.textContent, t.getAttribute('aria-selected')])).toEqual([['Project', 'false'], ['Outline', 'true'], ['Plot', 'true'], ['Notes', 'false']])
    expect(glass.getByText('The outline')).toBeVisible()
    expect(glass.getByText('The plot')).toBeVisible()
    expect(screen.queryByRole('group', { name: 'Hidden components' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Move (Outline|Draft|Plot)/ })).toBeNull()
    // The Schedule is not beside an open project, and the rail has no button for it.
    expect(screen.getByRole('region', { name: 'Schedule' })).toHaveClass('bkCase--hidden')
    expect(screen.queryByRole('button', { name: /the Schedule$/ })).toBeNull()
    expect(parseFloat(shelf('The Glass Harbor').style.left)).toBe(6)
  })

  it('brings a part forward when it is asked for: the title its Project tab, a bar its tab', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open The Glass Harbor' }))
    await user.click(screen.getByRole('button', { name: 'The Glass Harbor: project settings' }))
    expect(screen.getByRole('tab', { name: 'Project' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('The settings')).toBeVisible()
    // Each project's desk is kept as it was left.
    await user.click(screen.getByRole('tab', { name: 'Notes' }))
    unmount()
    // (Back in the Writer, the project that was open opens again.)
    render(<Harness />)
    await waitFor(() => expect(shelf('The Glass Harbor')).toHaveClass('bkShelf--open'))
    expect(screen.getAllByRole('tab').filter(t => t.getAttribute('aria-selected') === 'true').map(t => t.textContent)).toEqual(['Project', 'Notes'])
    await user.click(screen.getByRole('button', { name: 'Close the project' }))
    await user.click(screen.getByRole('button', { name: 'Open Saltmarsh' }))
    expect(screen.getAllByRole('tab').filter(t => t.getAttribute('aria-selected') === 'true').map(t => t.textContent)).toEqual(['Outline', 'Plot'])
  })

  it('opens where the writing stopped: the project that was open when the Writer was left', async () => {
    const user = userEvent.setup()
    const first = render(<Harness />)
    expect(opened).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Open The Glass Harbor' }))
    expect(getKv(LAST_OPEN_KEY)).toBe('glass')
    first.unmount()

    opened.mockClear()
    const second = render(<Harness />)
    await waitFor(() => expect(opened).toHaveBeenCalledWith('glass', undefined))
    expect(shelf('The Glass Harbor')).toHaveClass('bkShelf--open')
    // Closed by the writer, the bookcase is where they left: it is what opens next.
    await user.click(screen.getByRole('button', { name: 'Close the project' }))
    expect(getKv(LAST_OPEN_KEY)).toBeNull()
    second.unmount()
    opened.mockClear()
    render(<Harness />)
    expect(opened).not.toHaveBeenCalled()
  })

  it('does not reopen a project that is gone, nor over one asked for from elsewhere', () => {
    setKv(LAST_OPEN_KEY, 'burnt')
    render(<Harness />).unmount()
    expect(opened).not.toHaveBeenCalled()
    setKv(LAST_OPEN_KEY, 'glass')
    requestOpenProject('salt')
    render(<Harness />)
    expect(opened).not.toHaveBeenCalledWith('glass', undefined)
  })

  it('puts the caret back where the writing stopped', async () => {
    stopped = { nodeId: 'c1', offset: 412, at: '2026-12-26T10:00:00Z' }
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open The Glass Harbor' }))
    expect(await screen.findByText('The caret is put at c1, 412')).toBeTruthy()
    // The text was not on the page chosen (none was): its own is.
    expect(picked).toHaveBeenCalledWith('c1')
  })

  it('leaves the page as it was for an opening that names a book, a place that is gone, or none kept', async () => {
    stopped = { nodeId: 'c1', offset: 412, at: '2026-12-26T10:00:00Z' }
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open Low Water, book 1' }))
    expect(opened).toHaveBeenCalledWith('glass', 'b1')
    await waitFor(() => expect(fetched.mock.calls.some(([url]) => String(url).endsWith('/projects/glass/desk'))).toBe(true))
    expect(screen.getByText('The page as it was')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Close the project' }))
    stopped = { nodeId: 'cut-scene', offset: 3, at: '2026-12-26T10:00:00Z' }
    await user.click(screen.getByRole('button', { name: 'Open The Glass Harbor' }))
    await waitFor(() => expect(fetched.mock.calls.filter(([url]) => String(url).endsWith('/projects/glass/desk')).length).toBe(2))
    expect(screen.getByText('The page as it was')).toBeTruthy()
    expect(picked).not.toHaveBeenCalled()
  })

  it('keeps where the caret is when the project is left', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open The Glass Harbor' }))
    await user.click(screen.getByRole('button', { name: 'Type in chapter one' }))
    await user.click(screen.getByRole('button', { name: 'Type in the project’s text' }))
    // Not at every move of the caret: once it has rested, or when the desk is left.
    expect(patches()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Close the project' }))
    expect(patches()).toEqual([{ stoppedAt: { nodeId: null, offset: 7 } }])
  })

  it('steps the shell back for a sitting: only the page folds the sides, and the rail is a thin edge', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open The Glass Harbor' }))
    const rail = screen.getByRole('navigation', { name: 'Writer' })
    expect(isSitting()).toBe(false)
    expect(parseFloat(rail.style.width)).toBe(36)

    await user.click(screen.getByRole('button', { name: 'Only the page' }))
    expect(isSitting()).toBe(true)
    expect(rail).toHaveClass('bkSide--edge')
    expect(parseFloat(rail.style.width)).toBe(4)
    expect(screen.queryByRole('region', { name: 'Plot and Notes' })).toBeNull()
    expect(screen.getByRole('group', { name: 'Plot and Notes' })).toBeTruthy()
    // A part asked for in a sitting slides out as a drawer; the sitting goes on.
    await user.click(screen.getByRole('button', { name: 'The Glass Harbor: project settings' }))
    expect(screen.getByRole('region', { name: 'Project and Outline' })).toHaveClass('dkSide--drawer')
    expect(isSitting()).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Only the page' }))
    expect(isSitting()).toBe(false)
    expect(parseFloat(rail.style.width)).toBe(36)
    await user.click(screen.getByRole('button', { name: 'Only the page' }))
    await user.click(screen.getByRole('button', { name: 'Close the project' }))
    expect(isSitting()).toBe(false)
  })
})
