import { useEffect } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import type { OutlineNode, PlotNode } from '../../../../../api/types'
import { __resetSettingsForTests } from '../../../../../settings/settingsStore'
import { draftBackend } from '../../../../../test/draftBackend'
import { outlineNode, placing, plotNode, projectIndex, standInBackend } from '../../../../../test/workspaceBackend'
import { __resetCastForTests } from '../../characters/castStore'
import { __resetItemsForTests } from '../../items/itemStore'
import { __resetOutlinesForTests } from '../../maps/placeOutlines'
import { useWriterWorkspace, type WriterWorkspace } from '../../useWriterWorkspace'
import { DraftsProvider, useDraftsHere } from '../../bookcase/draft/DraftsProvider'
import { AssignProvider } from '../../bookcase/plot/assignTool'
import PlotTab from './PlotTab'

// The desk's Plot tab (D6) on the real workspace, with a stand-in for the server: what is here first, the short card under a row, the editor beside the
// list, an entry named as it is added, and the View menu.

const on = (node: OutlineNode, over: Partial<OutlineNode>): OutlineNode => ({ ...node, ...over })
const OUTLINE = [
  outlineNode('b1', 'book', null, 'Low Water'), outlineNode('c1', 'chapter', 'b1', 'The ferry'),
  on(outlineNode('c2', 'chapter', 'b1', 'The vault', 1), { plotlineIds: ['heist'] }), on(outlineNode('t2', 'moment', 'c2', '', -1), { freeDraft: true }),
]
const TEXTS = { c2: { t2: 'They went in at dusk. A fire had been lit below.' } }
const PLOT = [
  plotNode('main', 'category', null, 'Main plots', { customFieldDefs: [{ id: 'f1', name: 'Beats' }] }),
  plotNode('heist', 'plotline', 'main', 'The vault job', { order: 1, body: 'They go in for the key.', keywords: ['rope'] }), plotNode('fire', 'plotline', 'main', 'A fire'),
  plotNode('p1', 'plotpoint', 'heist', 'The rope is cut', { fieldId: 'f1', placements: [placing('c2', 'front')] }), plotNode('p2', 'plotpoint', 'heist', 'The alarm rings', { fieldId: 'f1', order: 1 }),
  plotNode('el-character', 'element', null, '', { element: 'character' }), plotNode('el-items', 'element', null, '', { element: 'items' }),
  plotNode('cast', 'category', null, 'Cast', { element: 'character', order: 5 }),
]

let w: WriterWorkspace
// (In the desk the Draft asks for the texts of the page; here something has to.)
function Texts() { const drafts = useDraftsHere(); useEffect(() => { drafts.need(['c2']) }, []); return null } // eslint-disable-line react-hooks/exhaustive-deps
function Harness() {
  w = useWriterWorkspace()
  if (!w.hasOpenProject) return null
  return <DraftsProvider w={w}><AssignProvider w={w}><Texts /><div className="wr"><div className="bk"><PlotTab w={w} /></div></div></AssignProvider></DraftsProvider>
}
async function open(more: PlotNode[] = []) {
  const draft = draftBackend(TEXTS), posted: Array<{ path: string; body: Record<string, unknown> }> = []
  const cast: Array<Record<string, unknown>> = [], items: Array<Record<string, unknown>> = []
  standInBackend({ p1: { index: projectIndex('p1', 'First'), outline: OUTLINE, plot: [...PLOT, ...more] } }, (path, method, init) => {
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {}
    if (method === 'POST' && (path.endsWith('/characters') || path.endsWith('/items'))) {
      posted.push({ path, body })
      const made = { id: `${path.endsWith('/items') ? 'it' : 'ch'}-${posted.length}`, name: body.name, portrait: null, creatorLook: null, profile: {}, appearances: [] }
      ;(path.endsWith('/items') ? items : cast).push(made)
      return made
    }
    if (path.endsWith('/characters/all') || path.endsWith('/characters')) return cast
    if (path.endsWith('/items')) return items
    if (path.includes('/maps') || path.includes('/presets')) return []
    return draft.answer(path, method, init)
  })
  const view = render(<Harness />)
  await waitFor(() => expect(w.projects).toHaveLength(1))
  await act(async () => { await w.openProject('p1') })
  await screen.findByRole('button', { name: 'Main plots' })
  return { ...view, posted, user: userEvent.setup() }
}
const here = () => within(screen.getByRole('region', { name: /^Here/ }))
const hereRows = () => [...document.querySelectorAll<HTMLElement>('.dkPHere .bkPRow')].map(r => `${r.dataset.here}${r.classList.contains('bkPRow--apart') ? ' (apart)' : ''}`)
const treeRows = () => [...document.querySelectorAll<HTMLElement>('.bkPTree .bkPRow')].map(r => r.dataset.row)
const card = (name: string) => screen.getByRole('group', { name: `${name}: its card` })
const menuItem = (name: string | RegExp) => screen.findByRole('menuitem', { name })
const check = (name: string | RegExp) => screen.findByRole('menuitemcheckbox', { name })

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests(); __resetOutlinesForTests(); __resetItemsForTests(); __resetCastForTests() })

describe('here, and the rest of the plot', () => {
  it('shows first the plotlines assigned to the chapter chosen, then the entries named in its text', async () => {
    await open()
    // Nothing is chosen in the Outline yet.
    expect(hereRows()).toEqual([])
    expect(here().getByText(/Choose a book or a chapter in the Outline/)).toBeTruthy()
    act(() => w.pickOutline('c2'))
    expect(screen.getByRole('region', { name: 'Here: Chapter 2: The vault' })).toBeTruthy()
    // The vault job is assigned; A fire is only named in the text, and is drawn apart.
    await waitFor(() => expect(hereRows()).toEqual(['heist', 'fire (apart)']))
    expect(here().getByText('named, not assigned')).toBeTruthy()
    // Under them, the whole tree as it was.
    expect(treeRows().slice(0, 5)).toEqual(['main', 'fire', 'heist', 'p1', 'p2'])
    expect(treeRows()).toContain('el-character')
    // The rest folds away, and comes back.
    fireEvent.click(screen.getByRole('button', { name: 'The rest of the plot' }))
    expect(treeRows()).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'The rest of the plot' }))
    expect(treeRows()).toContain('heist')
  })

  it('searches the whole plot, with Here out of the way', async () => {
    const { user } = await open()
    act(() => w.pickOutline('c2'))
    await user.type(screen.getByLabelText('Search the plot'), 'alarm')
    expect(screen.queryByRole('region', { name: /^Here/ })).toBeNull()
    expect(treeRows()).toEqual(['main', 'heist', 'p2'])
  })
})

describe('a short card under its row', () => {
  it('opens in Here with the name, the description, the keywords and the plotpoints, and is typed in', async () => {
    const { user } = await open()
    act(() => w.pickOutline('c2'))
    await waitFor(() => expect(hereRows()).toHaveLength(2))
    await user.click(here().getByRole('button', { name: 'The vault job' }))
    const c = within(card('The vault job'))
    expect(document.querySelector('.dkPHere .dkPCard')).toBeTruthy()
    expect(c.getByText('Plotline')).toBeTruthy()
    expect(c.getByText(/in Main plots/)).toBeTruthy()
    expect(c.getByRole<HTMLInputElement>('textbox', { name: 'Title of The vault job' }).value).toBe('The vault job')
    expect(c.getByRole<HTMLTextAreaElement>('textbox', { name: 'Description of The vault job' }).value).toBe('They go in for the key.')
    expect(c.getByText('rope')).toBeTruthy()
    const points = within(c.getByRole('list', { name: 'Plotpoints of The vault job' })).getAllByRole('listitem')
    expect(points.map(p => p.textContent)).toEqual([expect.stringContaining('The rope is cut'), expect.stringContaining('The alarm ringsNot assigned yet')])
    fireEvent.change(c.getByRole('textbox', { name: 'Description of The vault job' }), { target: { value: 'In for the key, out by the river.' } })
    expect(w.plotNodeById.get('heist')?.body).toBe('In for the key, out by the river.')
    // It is drawn once: not under its row in the tree as well.
    expect(document.querySelectorAll('.dkPCard')).toHaveLength(1)
    // A second press on the row shuts it.
    await user.click(here().getByRole('button', { name: 'The vault job' }))
    expect(document.querySelector('.dkPCard')).toBeNull()
  })

  it('opens under the row pressed in the tree, and a plotpoint pressed opens its plotline', async () => {
    const { user } = await open()
    act(() => w.pickOutline('c2'))
    await waitFor(() => expect(hereRows()).toHaveLength(2))
    const tree = within(document.querySelector<HTMLElement>('.bkPTree')!)
    await user.click(tree.getByRole('button', { name: 'The vault job' }))
    expect(document.querySelector('.bkPTree .dkPCard')).toBeTruthy()
    expect(document.querySelector('.dkPHere .dkPCard')).toBeNull()
    // A category has its card too: its name and its description.
    await user.click(tree.getByRole('button', { name: 'Main plots' }))
    expect(within(card('Main plots')).getByRole<HTMLInputElement>('textbox', { name: 'Title of Main plots' }).value).toBe('Main plots')
    await user.click(tree.getByRole('button', { name: 'The alarm rings' }))
    expect(w.focusedPlotNodeId).toBe('heist')
    expect(w.highlightedPointId).toBe('p2')
    expect(card('The vault job')).toBeTruthy()
  })
})

describe('everything about a node', () => {
  it('opens beside the list from the card\u2019s Edit, and closes again', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'The vault job' }))
    await user.click(screen.getByRole('button', { name: 'Edit The vault job' }))
    const editor = within(screen.getByRole('region', { name: 'The vault job: its editor' }))
    expect(editor.getByRole('heading', { name: 'The vault job' })).toBeTruthy()
    expect(editor.getByText('Keywords and links')).toBeTruthy()
    // Another row pressed: the editor follows.
    await user.click(screen.getByRole('button', { name: 'A fire' }))
    expect(screen.getByRole('region', { name: 'A fire: its editor' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Close the editor' }))
    expect(screen.queryByRole('region', { name: /its editor$/ })).toBeNull()
    // The card is still there.
    expect(card('A fire')).toBeTruthy()
  })
})

describe('the Setting element', () => {
  it('has its levels in its editor', async () => {
    const { user } = await open([plotNode('el-setting', 'element', null, '', { element: 'setting' })])
    await user.click(screen.getByRole('button', { name: 'Setting' }))
    await user.click(screen.getByRole('button', { name: 'Edit Setting' }))
    const editor = within(screen.getByRole('region', { name: /its editor$/ }))
    expect(editor.getByText('Setting levels')).toBeTruthy()
    expect(editor.getByText('Places in it')).toBeTruthy()
  })
})

describe('adding, named first', () => {
  it('makes a character with no category chosen, at the first open spot', async () => {
    const { user, posted } = await open()
    await user.click(screen.getByRole('button', { name: 'Add to the plot' }))
    await user.click(await menuItem('Character'))
    const form = within(screen.getByRole('form', { name: 'A new character' }))
    expect(form.getByText(/in Cast/)).toBeTruthy()
    await user.type(form.getByRole('textbox', { name: 'The character\u2019s name' }), 'Joss{Enter}')
    await waitFor(() => expect(posted).toEqual([{ path: '/projects/p1/characters', body: { name: 'Joss' } }]))
    await waitFor(() => expect(w.plotNodes.find(n => n.title === 'Joss')).toMatchObject({ kind: 'plotline', parentId: 'cast', characterId: 'ch-1' }))
    expect(form.getByRole('status').textContent).toBe('Joss is in Cast.')
    // It is open, on its card; the line is ready for the next.
    await waitFor(() => expect(card('Joss')).toBeTruthy())
    expect(form.getByRole<HTMLInputElement>('textbox', { name: 'The character\u2019s name' }).value).toBe('')
    // The next goes beside it: the group that is open is the one Joss is in.
    await user.type(form.getByRole('textbox', { name: 'The character\u2019s name' }), 'Old Tam{Enter}')
    await waitFor(() => expect(w.plotNodes.find(n => n.title === 'Old Tam')?.parentId).toBe('cast'))
  })

  it('makes a group for an entry whose element has none', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Add to the plot' }))
    await user.click(await menuItem('Item'))
    const form = within(screen.getByRole('form', { name: 'A new item' }))
    expect(form.getByText(/in Items, in a new category, Unsorted/)).toBeTruthy()
    await user.type(form.getByRole('textbox', { name: 'The item\u2019s name' }), 'The seal{Enter}')
    await waitFor(() => expect(w.plotNodes.find(n => n.title === 'The seal')).toBeTruthy())
    const made = w.plotNodes.find(n => n.title === 'The seal')!
    expect(w.plotNodeById.get(made.parentId!)).toMatchObject({ kind: 'category', title: 'Unsorted', element: 'items' })
  })

  it('asks for the name of what the tree\u2019s own plus adds, and of a plotpoint', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Add under Main plots' }))
    await user.click(screen.getByRole('button', { name: 'subcategory' }))
    const sub = within(screen.getByRole('form', { name: 'A new subcategory' }))
    expect(sub.getByText(/in Main plots/)).toBeTruthy()
    await user.type(sub.getByRole('textbox', { name: 'The subcategory\u2019s name' }), 'Jobs{Enter}')
    await waitFor(() => expect(w.plotNodes.find(n => n.title === 'Jobs')).toMatchObject({ kind: 'subcategory', parentId: 'main' }))
    // A plotpoint of the plotline that is open, from its card.
    await user.click(screen.getByRole('button', { name: 'The vault job' }))
    await user.click(within(card('The vault job')).getByRole('button', { name: 'Plotpoint' }))
    const point = within(screen.getByRole('form', { name: 'A new plotpoint' }))
    await user.type(point.getByRole('textbox', { name: 'What happens' }), 'They are seen{Enter}')
    await waitFor(() => expect(w.plotNodes.find(n => n.title === 'They are seen')).toMatchObject({ kind: 'plotpoint', parentId: 'heist', fieldId: 'f1' }))
    expect(point.getByRole('status').textContent).toBe('Added to The vault job.')
    // Escape puts the line away.
    fireEvent.keyDown(point.getByRole('textbox', { name: 'What happens' }), { key: 'Escape' })
    expect(screen.queryByRole('form')).toBeNull()
  })
})

describe('the View menu', () => {
  it('has the tree\u2019s switches, and the tab\u2019s own', async () => {
    const { user } = await open()
    act(() => w.pickOutline('c2'))
    await user.click(screen.getByRole('button', { name: 'View' }))
    // What is assigned only: the plotline with a placed plotpoint, and that plotpoint.
    await user.click(await check('Assigned'))
    expect(treeRows()).toEqual(['main', 'heist', 'p1'])
    await user.click(await check('All'))
    // No plotpoints in the tree.
    await user.click(await check('Plotpoints in the tree'))
    expect(treeRows()).not.toContain('p1')
    await user.click(await check('Plotpoints in the tree'))
    // A whole level folded.
    await user.click(await check('Categories'))
    expect(treeRows()).not.toContain('heist')
    expect((await check('Categories')).getAttribute('aria-checked')).toBe('true')
    await user.click(await check('Categories'))
    expect(treeRows()).toContain('heist')
    // Without Here, the tab is the tree alone.
    await user.click(await check(/^Here first/))
    expect(screen.queryByRole('region', { name: /^Here/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'The rest of the plot' })).toBeNull()
    // Threads are still here, until the Grid.
    await user.click(await check(/^Threads/))
    expect(document.querySelector('.bkPTree')).toBeNull()
  })
})
