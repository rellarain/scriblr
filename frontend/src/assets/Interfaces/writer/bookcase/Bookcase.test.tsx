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

// (What is in the tile has its own tests: settings/SettingsTile.test.tsx.)
vi.mock('./settings/SettingsTile', () => ({ default: () => <p>The settings</p> }))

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

  it('opens a project over the bookcase with the Schedule one column, and closes it again', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const wide = parseFloat(screen.getByRole('region', { name: 'Schedule' }).style.width)
    await user.click(screen.getByRole('button', { name: 'Open The Glass Harbor' }))
    expect(shelf('The Glass Harbor')).toHaveClass('bkShelf--open')
    expect(shelf('Saltmarsh')).toHaveClass('bkShelf--off')
    expect(parseFloat(screen.getByRole('region', { name: 'Schedule' }).style.width)).toBeLessThan(wide)
    // The Drafting arrangement first: the outline, the draft and the plot, the other two waiting at the left.
    for (const name of ['Outline', 'Draft', 'Plot']) expect(screen.getByRole('region', { name })).toBeTruthy()
    const hidden = screen.getByRole('group', { name: 'Hidden components' })
    expect(within(hidden).getAllByRole('button').map(b => b.getAttribute('aria-label'))).toEqual(['Open Project settings', 'Open Scratchpad'])
    await user.click(screen.getByRole('button', { name: 'Close the project' }))
    expect(shelf('Saltmarsh')).not.toHaveClass('bkShelf--off')
  })

  it('opens what was clicked: a bar its component, a spine its book', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open High Water, book 2' }))
    expect(opened).toHaveBeenCalledWith('glass', 'b2')
    expect(screen.getByRole('region', { name: 'Outline' })).toHaveClass('bkTile--max')
  })

  it('waits for the project to load', async () => {
    render(<Harness loaded={false} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Open The Glass Harbor' }))
    expect(screen.getByRole('status')).toHaveTextContent('Opening The Glass Harbor')
  })

  it('hides the Schedule while a project is open, and brings it back from the rail', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open The Glass Harbor' }))
    const before = parseFloat(shelf('The Glass Harbor').style.width)
    await user.click(screen.getAllByRole('button', { name: 'Hide the Schedule' })[0])
    expect(parseFloat(shelf('The Glass Harbor').style.width)).toBeGreaterThan(before)
    await user.click(screen.getByRole('button', { name: 'Show the Schedule' }))
    expect(parseFloat(shelf('The Glass Harbor').style.width)).toBe(before)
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

  it('changes arrangement with one press, and keeps it for the project', async () => {
    const user = await openGlass()
    expect(tiles()).toEqual(['Outline', 'Draft', 'Plot'])
    await user.click(screen.getByRole('button', { name: 'Plotting' }))
    expect(tiles()).toEqual(['Plot', 'Outline'])
    await user.click(screen.getByRole('button', { name: 'Close the project' }))
    await user.click(screen.getByRole('button', { name: 'Open The Glass Harbor' }))
    expect(tiles()).toEqual(['Plot', 'Outline'])
  })

  it('says that a part of the project\u2019s file could not be read, until the notice is closed', async () => {
    const user = userEvent.setup()
    render(<Harness warnings={['The plot in this project\u2019s file could not be read.']} />)
    expect(screen.queryByRole('alert')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Open The Glass Harbor' }))
    expect(screen.getByRole('alert')).toHaveTextContent('The plot in this project\u2019s file could not be read.')
    await user.click(screen.getByRole('button', { name: 'Close this notice' }))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('saves an arrangement of the writer\u2019s own and deletes it', async () => {
    const user = await openGlass()
    await user.click(screen.getByRole('button', { name: 'Hide Plot' }))
    await user.click(screen.getByRole('button', { name: 'Save this arrangement' }))
    await user.click(screen.getByRole('button', { name: 'Reading' }))
    expect(tiles()).toEqual(['Draft', 'Scratchpad'])
    await user.click(screen.getByRole('button', { name: 'Mine 1' }))
    expect(tiles()).toEqual(['Outline', 'Draft'])
    await user.click(screen.getByRole('button', { name: 'Delete the arrangement Mine 1' }))
    expect(screen.queryByRole('button', { name: 'Mine 1' })).toBeNull()
  })

  it('makes a tile mini or max, gives it the whole shelf, hides it and brings it back', async () => {
    const user = await openGlass()
    expect(screen.getByRole('region', { name: 'Draft' })).toHaveClass('bkTile--max')
    await user.click(screen.getByRole('button', { name: 'Make Draft mini' }))
    expect(screen.getByRole('region', { name: 'Draft' })).toHaveClass('bkTile--mini')
    await user.click(screen.getByRole('button', { name: 'Give Plot the whole shelf' }))
    expect(tiles()).toEqual(['Plot'])
    expect(screen.getByRole('region', { name: 'Plot' })).toHaveClass('bkTile--max')
    await user.click(screen.getByRole('button', { name: 'Restore Plot' }))
    expect(tiles()).toHaveLength(3)
    await user.click(screen.getByRole('button', { name: 'Hide Outline' }))
    await user.click(within(screen.getByRole('group', { name: 'Hidden components' })).getByRole('button', { name: 'Open Outline' }))
    expect(tiles()).toContain('Outline')
  })

  it('moves a tile by its title bar: a gap shows where it would land, and Escape takes it back', async () => {
    await openGlass()
    const head = () => screen.getByLabelText(/^Plot: drag to move it/)
    const plot = screen.getByRole('region', { name: 'Plot' }), outline = screen.getByRole('region', { name: 'Outline' })
    const from = { x: parseFloat(plot.style.left) + 60, y: 10 }
    const held = holdTile(head(), from)
    held.moveTo(parseFloat(outline.style.width) / 2, parseFloat(outline.style.height) - 40)
    expect(plot).toHaveClass('bkTile--lifted')
    expect(document.querySelector('.bkGap')).toBeTruthy()
    held.cancel()
    expect(document.querySelector('.bkGap')).toBeNull()
    expect(tiles()).toEqual(['Outline', 'Draft', 'Plot'])
    const again = holdTile(head(), from)
    again.moveTo(parseFloat(outline.style.width) / 2, parseFloat(outline.style.height) - 40)
    again.drop()
    expect(parseFloat(plot.style.left)).toBe(0)
    expect(parseFloat(plot.style.top)).toBeGreaterThan(parseFloat(outline.style.height))
    // A press on a button of the bar is not the start of a drag.
    fireEvent(screen.getByRole('button', { name: 'Hide Plot' }), pointerEvent('pointerdown', { clientX: 5, clientY: 5 }))
    expect(document.querySelector('.bkTile--lifted')).toBeNull()
  })

  it('moves a tile by the arrow keys on its title bar and keeps the focus on it', async () => {
    await openGlass()
    const head = screen.getByLabelText(/^Plot: drag to move it/)
    act(() => head.focus())
    fireEvent.keyDown(head, { key: 'ArrowLeft' })
    expect(tiles()).toEqual(['Outline', 'Plot', 'Draft'])
    expect(document.activeElement).toBe(screen.getByLabelText(/^Plot: drag to move it/))
  })

  it('resizes two columns by the keys on the strip between them', async () => {
    await openGlass()
    const width = () => parseFloat(screen.getByRole('region', { name: 'Outline' }).style.width)
    const was = width()
    fireEvent.keyDown(screen.getAllByRole('separator', { name: /Resize the columns/ })[0], { key: 'ArrowRight' })
    expect(width()).toBe(was + 24)
  })

  it('opens Project settings from the title', async () => {
    const user = await openGlass()
    await user.click(screen.getByRole('button', { name: 'The Glass Harbor: project settings' }))
    expect(within(screen.getByRole('region', { name: 'Project settings' })).getByText('The settings')).toBeTruthy()
  })
})
