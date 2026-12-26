import { useState } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutlineNode, ProjectIndex } from '../../../../api/types'
import { getKv } from '../../../../settings/settingsStore'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { mockFetch } from '../../../../test/mockFetch'
import { holdTile, pointerEvent } from '../../../../test/tileDrag'
import Bookcase from './Bookcase'

vi.mock('../desk/project/ProjectTab', () => ({ default: () => <p>The settings</p> }))

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, over: Partial<OutlineNode> = {}) =>
  ({ id, kind, parentId, order: 0, title: id, synopsis: '', draftRef: null, plotlineIds: [], ...over } as OutlineNode)
const project = (projectId: string, title: string) => ({ projectId, title, settings: {} } as unknown as ProjectIndex)
const PROJECTS = [project('glass', 'The Glass Harbor'), project('salt', 'Saltmarsh')]
const OUTLINES = {
  glass: [node('s1', 'series', null, { title: 'Harbor Cycle' }), node('b1', 'book', 's1', { title: 'Low Water', wordCountGoal: 90000 }), node('b2', 'book', 's1', { title: 'High Water', order: 1 })],
  salt: [],
}
const BARS = {
  glass: { words: { done: 41260, total: 90000 }, plotlines: [{ id: 'l1', title: 'The vault job', hue: 34, total: 4, placed: 3 }, { id: 'l2', title: 'Mara and Idris', hue: null, total: 2, placed: 0 }] },
  salt: { words: { done: 120, total: 100 }, plotlines: [] },
}

const created = vi.fn()
const opened = vi.fn()
// The workspace's part in it: which project is open.
function Harness({ loaded = true, warnings = [] }: { loaded?: boolean; warnings?: string[] }) {
  const [open, setOpen] = useState<string | null>(null)
  const active = PROJECTS.find(p => p.projectId === open)
  return (
    <Bookcase
      w={makeWorkspace({
        projects: PROJECTS, projectsStatus: 'idle', projectOutlines: OUTLINES, projectProgress: {}, shelfBars: BARS,
        hasOpenProject: active !== undefined, activeProjectId: open, activeProject: active, outlineStatus: loaded ? 'idle' : 'loading', warnings, plotNodes: [], outlineNodes: [], plotStatus: 'idle', plotNodeById: new Map(), plotChildrenByParentId: new Map(), focusedPlotNodeId: null, pickedId: null, activeChapterId: null, followNames: () => {},
        projectHue: 205, projectHueOf: () => 205,
        saveStatus: { state: 'saved', lastSavedAt: null }, saveCountdown: { nextSaveAt: null, wait: null }, history: { canUndo: () => false, canRedo: () => false },
        openProject: async (id: string, bookId?: string) => { opened(id, bookId); setOpen(id) }, backToShelves: () => setOpen(null), createProject: async (title: string) => { created(title) },
      })}
    />
  )
}

const shelf = (name: string) => screen.getByRole('region', { name })
const top = (el: HTMLElement) => parseFloat(el.style.top)

beforeEach(() => { mockFetch(); created.mockClear(); opened.mockClear() })

describe('the bookcase', () => {
  it('shows each project as a shelf: its two bars, its title, its series and its books', () => {
    render(<Harness />)
    const glass = within(shelf('The Glass Harbor'))
    expect(glass.getByRole('button', { name: 'Draft: 41,260 of 90,000 words. Open the Draft' })).toBeTruthy()
    expect(glass.getByRole('button', { name: 'Plot: 3 of 6 plotpoints assigned. Open the Plot' })).toBeTruthy()
    expect(glass.getByTitle('The vault job: 3 of 4 plotpoints assigned')).toBeTruthy()
    expect(glass.getByRole('button', { name: 'Open the series Harbor Cycle' })).toBeTruthy()
    expect(glass.getByRole('button', { name: 'Open Low Water, book 1' })).toBeTruthy()
    expect(within(shelf('Saltmarsh')).getByText(/No books yet/)).toBeTruthy()
    // Past its goal, a draft's bar takes the alert colour and says so.
    expect(within(shelf('Saltmarsh')).getByRole('button', { name: /120 of 100 words, past the goal/ })).toHaveClass('bkMeter--past')
  })

  it('waits for the project to load', async () => {
    render(<Harness loaded={false} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Open The Glass Harbor' }))
    expect(screen.getByRole('status')).toHaveTextContent('Opening The Glass Harbor')
  })

  it('keeps Help and the settings in the rail at the right, each a column beside the shelves', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const rail = within(screen.getByRole('navigation', { name: 'Writer' }))
    await user.click(rail.getByRole('button', { name: 'Help' }))
    expect(rail.getByRole('button', { name: 'Help' })).toHaveAttribute('aria-pressed', 'true')
    const help = screen.getByRole('region', { name: 'Help' }), glass = shelf('The Glass Harbor')
    expect(parseFloat(glass.style.left) + parseFloat(glass.style.width)).toBeLessThan(parseFloat(help.style.left))
    await user.click(rail.getByRole('button', { name: 'Writer settings' }))
    expect(screen.queryByRole('region', { name: 'Help' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Close Writer settings' }))
    expect(screen.queryByRole('region', { name: 'Writer settings' })).toBeNull()
  })

  it('moves a shelf with the arrow keys on its grip, or by dragging it', () => {
    render(<Harness />)
    expect(top(shelf('The Glass Harbor'))).toBeLessThan(top(shelf('Saltmarsh')))
    const grip = screen.getByRole('button', { name: /^Move The Glass Harbor/ })
    fireEvent.keyDown(grip, { key: 'ArrowDown' })
    expect(getKv('scriblr.writer.bookcase.order')).toEqual(['salt', 'glass'])
    expect(top(shelf('The Glass Harbor'))).toBeGreaterThan(top(shelf('Saltmarsh')))
    const held = holdTile(screen.getByRole('button', { name: /^Move The Glass Harbor/ }), { x: 10, y: 600 })
    held.moveTo(10, 320)
    expect(shelf('The Glass Harbor')).toHaveClass('bkShelf--held')
    held.drop()
    expect(getKv('scriblr.writer.bookcase.order')).toEqual(['glass', 'salt'])
  })

  it('resizes the shelves with the keys, within their limits', () => {
    render(<Harness />)
    const edge = screen.getByRole('separator', { name: /Width of the shelves/ })
    const was = Number(edge.getAttribute('aria-valuenow'))
    fireEvent.keyDown(edge, { key: 'ArrowLeft' })
    expect(Number(edge.getAttribute('aria-valuenow'))).toBe(was + 24)
    for (let i = 0; i < 60; i += 1) fireEvent.keyDown(edge, { key: 'ArrowRight' })
    expect(edge.getAttribute('aria-valuenow')).toBe(edge.getAttribute('aria-valuemin'))
  })

  it('makes a project from its title', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    expect(screen.getByRole('button', { name: 'Project' })).toBeDisabled()
    await user.type(screen.getByLabelText('New project title'), 'Nine Small Fires{Enter}')
    expect(created).toHaveBeenCalledWith('Nine Small Fires')
    expect(screen.getByLabelText('New project title')).toHaveValue('')
  })
})

describe('the open shelf', () => {
  const openGlass = async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open The Glass Harbor' }))
    return user
  }
  const tiles = () => Array.from(document.querySelectorAll<HTMLElement>('.bkTile')).sort((a, b) => parseFloat(a.style.left) - parseFloat(b.style.left)).map(t => t.getAttribute('aria-label'))

  it('says that a part of the project\u2019s file could not be read, until the notice is closed', async () => {
    const user = userEvent.setup()
    render(<Harness warnings={['The plot in this project\u2019s file could not be read.']} />)
    expect(screen.queryByRole('alert')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Open The Glass Harbor' }))
    expect(screen.getByRole('alert')).toHaveTextContent('The plot in this project\u2019s file could not be read.')
    await user.click(screen.getByRole('button', { name: 'Close this notice' }))
    expect(screen.queryByRole('alert')).toBeNull()
  })

})
