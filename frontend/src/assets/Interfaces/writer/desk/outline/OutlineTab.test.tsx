import { useState } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutlineNode, PlotNode } from '../../../../../api/types'
import { __resetSettingsForTests } from '../../../../../settings/settingsStore'
import { outlineNode, placing, plotNode, projectIndex, standInBackend } from '../../../../../test/workspaceBackend'
import { OutlineIcon } from '../../../../icons'
import { AssignProvider } from '../../bookcase/plot/assignTool'
import { useWriterWorkspace, type WriterWorkspace } from '../../useWriterWorkspace'
import Desk from '../Desk'
import type { Side, Wide } from '../deskFrame'
import OutlineTab from './OutlineTab'

// The desk's Outline tab on the real workspace, in a desk of its own (so that its editor can widen its side).

const on = (node: OutlineNode, over: Partial<OutlineNode>): OutlineNode => ({ ...node, ...over })
const OUTLINE = [
  outlineNode('s', 'series', null, 'Harbor Cycle'), on(outlineNode('b1', 'book', 's', 'Low Water'), { wordCountGoal: 90000 }), outlineNode('b2', 'book', 's', 'High Water', 1),
  outlineNode('a1', 'arc', 'b1', 'The way in'), outlineNode('c1', 'chapter', 'a1', 'The ferry'), outlineNode('c2', 'chapter', 'a1', 'The vault', 1),
  outlineNode('a2', 'arc', 'b1', 'The way out', 1), outlineNode('c3', 'chapter', 'a2', 'After'),
  outlineNode('c4', 'chapter', 'b1', 'Coda', 2),
  outlineNode('s1', 'scene', 'c2', 'The door'), outlineNode('m1', 'moment', 's1', 'The lock'),
  on(outlineNode('l1', 'scene', 'b1', 'The letter', 5), { loose: true }), on(outlineNode('l2', 'scene', 'b1', '', 6), { loose: true }),
]
// A plot for the ticks and the Grid (D7): two plotlines, and two plotpoints placed on a moment of chapter 2, one of them not known to the reader yet.
const PLOT = [
  plotNode('main', 'category', null, 'Main plots', { customFieldDefs: [{ id: 'f1', name: 'Beats' }] }),
  plotNode('heist', 'plotline', 'main', 'The vault job'), plotNode('fire', 'plotline', 'main', 'A fire', { order: 1 }),
  plotNode('p1', 'plotpoint', 'heist', 'The rope is cut', { fieldId: 'f1', placements: [placing('m1')] }),
  plotNode('p2', 'plotpoint', 'heist', 'The alarm rings', { fieldId: 'f1', order: 1, placements: [{ ...placing('m1', null, 'at-alarm'), readerKnows: false, charactersKnow: true }] }),
]
// The vault job is assigned to chapter 2, A fire to the second arc.
const ASSIGNED = OUTLINE.map(n => (n.id === 'c2' ? on(n, { plotlineIds: ['heist'] }) : n.id === 'a2' ? on(n, { plotlineIds: ['fire'] }) : n))
let w: WriterWorkspace
const split = vi.fn(() => false)
// (What the Plot tab gives and takes: the plotline whose editor is open there, and the node whose editor is open here.)
let tickLine: string | null = null
const plotted = vi.fn(), edited = vi.fn()
function Harness() {
  w = useWriterWorkspace()
  const [wide, setWide] = useState<Record<Side, Wide>>({ left: null, right: null })
  if (!w.hasOpenProject) return null
  return (
    <AssignProvider w={w}>
      <Desk
        width={1308} height={800} fold={false} active={{ left: 'outline', right: 'plot' }} lw={292} rw={332} wide={wide} drawer={null}
        tabs={{ left: [{ id: 'outline', title: 'Outline', Icon: OutlineIcon, body: () => <OutlineTab w={w} onPlot={plotted} onSplit={split} tickLine={tickLine} onEditing={edited} /> }], right: [{ id: 'plot', title: 'Plot', Icon: OutlineIcon, body: () => <p>The plot</p> }] }}
        draft={() => <p>The page</p>} onTab={() => {}} onWidth={() => {}} onWide={(side, to) => setWide(a => ({ ...a, [side]: to }))} onDrawer={() => {}}
      />
    </AssignProvider>
  )
}
async function open(levels = ['series', 'arc', 'scene', 'moment'], outline = OUTLINE, pick: string | null = 'b1', plot: PlotNode[] = []) {
  const index = projectIndex('p1', 'First')
  standInBackend({ p1: { index: { ...index, settings: { ...index.settings, outlineLevels: levels as never } }, outline, plot } }, path => (path.startsWith('/projects/p1/analytics') ? { perChapter: [], perBook: [], nodeWordCounts: { b1: 4200, c1: 1800, c2: 2400, s1: 2400, m1: 2400, l1: 310 } } : undefined))
  render(<Harness />)
  await waitFor(() => expect(w.projects).toHaveLength(1))
  await act(async () => { await w.openProject('p1') })
  if (pick) act(() => w.pickOutline(pick))
  await waitFor(() => expect(document.querySelector('[data-outline]')).not.toBeNull())
  return userEvent.setup()
}
const node = (id: string) => w.outlineNodes.find(n => n.id === id)!
const listed = (name: string) => [...within(screen.getByRole('list', { name })).getAllByRole('listitem')].map(li => li.querySelector<HTMLElement>('[data-row]')!.dataset.row)
const left = () => screen.getByRole('region', { name: 'Project and Outline' })

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests(); split.mockClear(); plotted.mockClear(); edited.mockClear(); tickLine = null })

describe('the desk’s Outline tab', () => {
  it('lists the chosen book’s arcs and chapters, and nothing lower', async () => {
    await open()
    expect(screen.getByRole('button', { name: 'Book 1 \u00b7 Low Water' })).toHaveAttribute('aria-current', 'true')
    expect(listed('Arcs and chapters')).toEqual(['a1', 'c1', 'c2', 'a2', 'c3', 'c4'])
    // Acts, scenes and moments are the Draft's: no row for them here, and no Timeline view.
    expect(document.querySelector('[data-row="s1"], [data-row="m1"]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Timeline' })).toBeNull()
    // A chapter by its number in the book, with its words; an arc with how many chapters it has.
    const c2 = within(document.querySelector<HTMLElement>('[data-row="c2"]')!)
    expect(c2.getByRole('button', { name: 'Chapter 2: The vault' })).toHaveTextContent('2The vault')
    expect(c2.getByText('2,400')).toBeTruthy()
    expect(within(document.querySelector<HTMLElement>('[data-row="a1"]')!).getByText('2 chapters')).toBeTruthy()
  })

  it('says how far each chapter has come, read from the work', async () => {
    await open()
    await waitFor(() => expect(within(document.querySelector<HTMLElement>('[data-row="c2"]')!).getByRole('img', { name: 'Drafted' })).toBeTruthy())
    expect(within(document.querySelector<HTMLElement>('[data-row="c1"]')!).getByRole('img', { name: 'Drafted' })).toBeTruthy()
    expect(within(document.querySelector<HTMLElement>('[data-row="c3"]')!).getByRole('img', { name: 'Empty' })).toBeTruthy()
  })

  it('shows a chapter in the Draft at a press, and the whole book from its own line', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Chapter 3: After' }))
    expect(w.pickedId).toBe('c3')
    expect(screen.getByRole('button', { name: 'Chapter 3: After' })).toHaveAttribute('aria-current', 'true')
    await user.click(screen.getByRole('button', { name: 'Book 1 \u00b7 Low Water' }))
    expect(w.pickedId).toBe('b1')
  })

  it('folds an arc, and keeps it folded', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Fold Arc 1' }))
    expect(listed('Arcs and chapters')).toEqual(['a1', 'a2', 'c3', 'c4'])
    expect(screen.getByRole('button', { name: 'Unfold Arc 1' })).toHaveAttribute('aria-expanded', 'false')
    await user.click(screen.getByRole('button', { name: 'The way in' }))
    expect(listed('Arcs and chapters')).toEqual(['a1', 'c1', 'c2', 'a2', 'c3', 'c4'])
  })

  it('opens a node’s editor beside the list, the side widening over the Draft for it', async () => {
    const user = await open()
    expect(parseFloat(left().style.width)).toBe(292)
    await user.click(screen.getByRole('button', { name: 'Edit Chapter 2' }))
    expect(parseFloat(left().style.width)).toBe(652)
    const editor = within(screen.getByRole('region', { name: 'Chapter 2: editor' }))
    expect(editor.getByLabelText('Chapter working title')).toHaveValue('The vault')
    // The desk's own words for how far it has come, and Done only ever said.
    expect(within(editor.getByRole('group', { name: 'Status' })).getAllByRole('button').map(b => b.textContent)).toEqual(['Empty', 'Sketched', 'Drafted', 'Revised', 'Done'])
    await user.click(editor.getByRole('button', { name: 'Done' }))
    expect(node('c2').status).toBe('done')
    expect(editor.getByText('Set by you.')).toBeTruthy()
    await user.click(editor.getByRole('button', { name: 'Read it from the work' }))
    expect(node('c2').status).toBeNull()

    // Another node's pencil changes what is edited; Close, Escape, or the side's own button brings the side back.
    await user.click(screen.getByRole('button', { name: 'Edit Low Water' }))
    expect(screen.getByRole('region', { name: 'Book: editor' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Close the editor' }))
    expect(screen.queryByRole('region', { name: /editor$/ })).toBeNull()
    expect(parseFloat(left().style.width)).toBe(292)
    await user.click(screen.getByRole('button', { name: 'Edit Arc 2' }))
    fireEvent.keyDown(screen.getByLabelText('Arc working title'), { key: 'Escape' })
    expect(screen.queryByRole('region', { name: /editor$/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Edit Arc 2' }))
    await user.click(screen.getByRole('button', { name: 'Outline: back to its column' }))
    expect(screen.queryByRole('region', { name: /editor$/ })).toBeNull()
  })

  it('adds a chapter into the book’s last arc and names it first', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Chapter' }))
    const added = w.outlineNodes.find(n => n.kind === 'chapter' && !['c1', 'c2', 'c3', 'c4'].includes(n.id))!
    expect(added.parentId).toBe('a2')
    expect(w.pickedId).toBe(added.id)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Chapter working title')))
    await user.keyboard('The tide')
    expect(node(added.id).title).toBe('The tide')
  })

  it('switches a level on where it is first used', async () => {
    const user = await open(['scene'], OUTLINE.filter(n => n.kind !== 'arc' && n.kind !== 'series').map(n => (n.parentId === 's' ? { ...n, parentId: null } : n.parentId?.startsWith('a') ? { ...n, parentId: 'b1' } : n)))
    expect(w.activeProject?.settings.outlineLevels).toEqual(['scene'])
    await user.click(screen.getByRole('button', { name: 'Arc' }))
    await waitFor(() => expect(w.activeProject?.settings.outlineLevels).toContain('arc'))
    expect(w.outlineNodes.some(n => n.kind === 'arc' && n.parentId === 'b1')).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Series' }))
    await waitFor(() => expect(w.activeProject?.settings.outlineLevels).toContain('series'))
    expect(screen.getByRole('region', { name: 'Series: editor' })).toBeTruthy()
  })

  it('keeps the loose scenes under the chapters, and adds one to write now', async () => {
    const user = await open()
    expect(listed('Loose scenes')).toEqual(['l1', 'l2'])
    expect(screen.getByRole('button', { name: 'Loose scene 1: The letter' })).toBeTruthy()
    expect(within(document.querySelector<HTMLElement>('[data-row="l1"]')!).getByText('310')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Add a loose scene' }))
    const added = w.outlineNodes.find(n => n.loose && !['l1', 'l2'].includes(n.id))!
    expect([added.kind, added.parentId, added.loose]).toEqual(['scene', 'b1', true])
    // It is chosen, so the Draft is its page; and nothing asked to cut the book's text into it.
    expect(w.pickedId).toBe(added.id)
    expect(split).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Hide the loose scenes' }))
    expect(screen.queryByRole('list', { name: 'Loose scenes' })).toBeNull()
  })

  it('switches scenes on when the first loose scene is added', async () => {
    const user = await open([], OUTLINE.filter(n => ['b1', 'c4'].includes(n.id)).map(n => ({ ...n, parentId: n.id === 'b1' ? null : 'b1' })))
    await user.click(screen.getByRole('button', { name: 'Add a loose scene' }))
    await waitFor(() => expect(w.activeProject?.settings.outlineLevels).toContain('scene'))
  })

  it('puts a loose scene into a chapter, where it is loose no more', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Put The letter into a chapter' }))
    const choose = screen.getByRole('combobox', { name: 'The chapter The letter goes into' })
    expect(within(choose).getAllByRole('option').map(o => o.textContent)).toEqual(['Put it into\u2026', 'Chapter 1: The ferry', 'Chapter 2: The vault', 'Chapter 3: After', 'Chapter 4: Coda'])
    await user.selectOptions(choose, 'c3')
    expect([node('l1').parentId, node('l1').loose]).toEqual(['c3', false])
    expect(listed('Loose scenes')).toEqual(['l2'])
    // One step of Undo takes it out again, loose as it was.
    act(() => { w.history.undo('outline') })
    expect([node('l1').parentId, node('l1').loose]).toEqual(['b1', true])
  })

  it('moves a chapter with the keys on its grip, past the end of its arc into the next', async () => {
    await open()
    const grip = () => screen.getByRole('button', { name: /^Move Chapter 2/ })
    fireEvent.keyDown(grip(), { key: 'ArrowUp' })
    expect(listed('Arcs and chapters').slice(0, 3)).toEqual(['a1', 'c2', 'c1'])
    fireEvent.keyDown(screen.getByRole('button', { name: /^Move Chapter 2/ }), { key: 'ArrowDown' })
    expect(node('c1').parentId).toBe('a2')
    // A loose scene moves among the loose scenes only.
    fireEvent.keyDown(screen.getByRole('button', { name: /^Move Loose scene 1/ }), { key: 'ArrowUp' })
    expect(listed('Loose scenes')).toEqual(['l1', 'l2'])
    fireEvent.keyDown(screen.getByRole('button', { name: /^Move Loose scene 1/ }), { key: 'ArrowDown' })
    expect(listed('Loose scenes')).toEqual(['l2', 'l1'])
    expect(node('l1').parentId).toBe('b1')
  })

  it('says what to do before there is a book', async () => {
    await open(['scene'], [], null)
    expect(screen.getByText(/^No books yet\./)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Add a loose scene' })).toBeNull()
  })
})

describe('assigning by checkboxes, in the Outline', () => {
  const tick = (place: string) => screen.getByRole('checkbox', { name: `The vault job: relevant to ${place}` })
  const state = (place: string) => tick(place).getAttribute('aria-checked')
  const ALL = ['Low Water', 'Arc 1', 'Chapter 1', 'Chapter 2', 'Arc 2', 'Chapter 3', 'Chapter 4']

  it('has a tick on the book, its arcs and its chapters for the plotline whose editor is open in the Plot', async () => {
    tickLine = 'heist'
    const user = await open(undefined, ASSIGNED, 'b1', PLOT)
    expect(screen.getByText(/is relevant/).textContent).toBe('Where The vault job is relevant: tick the book, its arcs or its chapters.')
    // It is in chapter 2 only: the arc and the book above are ticked in part.
    expect(ALL.map(state)).toEqual(['mixed', 'mixed', 'false', 'true', 'false', 'false', 'false'])
    // (A loose scene is in no chapter yet: nothing to tick.)
    expect(within(document.querySelector<HTMLElement>('[data-row="l1"]')!).queryByRole('checkbox')).toBeNull()
    // An arc ticked is ticked with all that is inside; the chapter no longer says it again.
    await user.click(tick('Arc 1'))
    expect([node('a1').plotlineIds, node('c2').plotlineIds]).toEqual([['heist'], []])
    expect(ALL.slice(0, 4).map(state)).toEqual(['mixed', 'true', 'true', 'true'])
    // One unticked inside: the arc is in part again.
    await user.click(tick('Chapter 1'))
    expect(node('c1').plotlineOffIds).toEqual(['heist'])
    expect(ALL.slice(0, 4).map(state)).toEqual(['mixed', 'mixed', 'false', 'true'])
    // The whole book.
    await user.click(tick('Low Water'))
    expect([node('b1').plotlineIds, node('a1').plotlineIds, node('c1').plotlineOffIds]).toEqual([['heist'], [], []])
    expect(ALL.map(state)).toEqual(ALL.map(() => 'true'))
    // And off again, everywhere.
    await user.click(tick('Low Water'))
    expect(ALL.map(state)).toEqual(ALL.map(() => 'false'))
    // One step of Undo brings the ticks back.
    act(() => { w.history.undo('outline') })
    expect(ALL.map(state)).toEqual(ALL.map(() => 'true'))
  })

  it('has no ticks while no plotline is edited, and tells the Plot of the book, arc or chapter edited here', async () => {
    const user = await open(undefined, ASSIGNED, 'b1', PLOT)
    expect(screen.queryByRole('checkbox')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Edit Chapter 2' }))
    await waitFor(() => expect(edited).toHaveBeenLastCalledWith('c2'))
    await user.click(screen.getByRole('button', { name: 'Edit Arc 2' }))
    await waitFor(() => expect(edited).toHaveBeenLastCalledWith('a2'))
    await user.click(screen.getByRole('button', { name: 'Close the editor' }))
    await waitFor(() => expect(edited).toHaveBeenLastCalledWith(null))
  })
})

describe('the Grid', () => {
  const grid = () => within(screen.getByRole('region', { name: 'The Grid of Low Water' }))
  const rowOf = (chapter: string) => within(grid().getByRole('button', { name: chapter }).closest('tr')!)

  it('lays the book out, its chapters down under their arcs and its plotlines across', async () => {
    const user = await open(undefined, ASSIGNED, 'b1', PLOT)
    await user.click(screen.getByRole('button', { name: 'The Grid of Low Water' }))
    // It has the Draft's whole room.
    expect(parseFloat(left().style.width)).toBeGreaterThan(700)
    expect([...document.querySelectorAll('.dkGrid thead th')].map(th => th.textContent)).toEqual(['A fire', 'The vault job'])
    expect([...document.querySelectorAll('.dkGrid tbody tr')].map(tr => tr.querySelector('th')!.textContent)).toEqual(['The way in', '1The ferry', '2The vault', 'The way out', '3After', '4Coda'])
    // A cell holds the plotpoints placed in the chapter: hollow where the reader does not know yet.
    expect(rowOf('Chapter 2: The vault').getByRole('button', { name: 'The rope is cut' }).className).not.toContain('hollow')
    expect(rowOf('Chapter 2: The vault').getByRole('button', { name: 'The alarm rings' }).className).toContain('dkGridPoint--hollow')
    // Meant to be there with nothing yet: a ring. Not meant: nothing.
    expect(rowOf('Chapter 3: After').getByRole('img', { name: 'A fire is meant to be here: no plotpoint yet' })).toBeTruthy()
    expect(rowOf('Chapter 2: The vault').queryByRole('img')).toBeNull()
    expect(rowOf('Chapter 1: The ferry').queryByRole('img')).toBeNull()
    expect(document.querySelectorAll('.dkGrid td.dkGridOn')).toHaveLength(2)
    // A chapter unfolds to its scenes.
    await user.click(grid().getByRole('button', { name: 'Unfold chapter 2' }))
    expect(within(grid().getByRole('button', { name: 'The door' }).closest('tr')!).getByRole('button', { name: 'The alarm rings' })).toBeTruthy()
    await user.click(grid().getByRole('button', { name: 'Fold chapter 2' }))
    expect(grid().queryByRole('button', { name: 'The door' })).toBeNull()
    // A plotline's name, or a plotpoint, shows it in the Plot; a chapter's name shows it in the Draft.
    await user.click(grid().getByRole('button', { name: 'The vault job' }))
    expect(plotted).toHaveBeenLastCalledWith('heist')
    await user.click(grid().getByRole('button', { name: 'The alarm rings' }))
    expect(plotted).toHaveBeenLastCalledWith('p2')
    await user.click(grid().getByRole('button', { name: 'Chapter 3: After' }))
    expect(w.pickedId).toBe('c3')
    // An editor opened meanwhile lies over it, and it is there again after.
    await user.click(screen.getByRole('button', { name: 'Edit Chapter 2' }))
    expect(screen.queryByRole('region', { name: 'The Grid of Low Water' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Close the editor' }))
    await user.click(grid().getByRole('button', { name: 'Close the Grid' }))
    expect(screen.queryByRole('region', { name: 'The Grid of Low Water' })).toBeNull()
    expect(parseFloat(left().style.width)).toBe(292)
  })

  it('says so while nothing is assigned in the book', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'The Grid of Low Water' }))
    expect(grid().getByText(/No plotline is assigned in this book yet/)).toBeTruthy()
  })
})

// Structure guides (D11): the project's guide is chosen in the Outline and laid over the book as markers. The book is to have 90,000 words in
// four chapters, none of them past its share yet, so each chapter is a quarter of the book.
describe('a structure guide in the Outline', () => {
  const beatsAt = (n: number) => { const el = within(left()).queryByRole('group', { name: `Three acts at Chapter ${n}` }); return el ? [...el.querySelectorAll('.dkBeat')].map(b => b.textContent) : [] }

  it('is chosen for the project, and marks the chapters its beats fall in', async () => {
    const user = await open()
    const pick = within(left()).getByRole('combobox', { name: 'Structure guide' })
    expect(pick).toHaveValue('')
    expect(document.querySelectorAll('.dkBeat')).toHaveLength(0)
    await user.selectOptions(pick, 'three-acts')
    await waitFor(() => expect(w.activeProject?.settings.guideId).toBe('three-acts'))
    expect(within(left()).getByText('A beginning, a middle twice as long, and an end.')).toBeTruthy()
    expect([1, 2, 3, 4].map(beatsAt)).toEqual([['Act one', 'Something happens'], ['First turn', 'Act two'], ['Midpoint'], ['Second turn', 'Act three', 'Climax']])
    // Taken off, the markers go.
    await user.selectOptions(pick, '')
    await waitFor(() => expect(w.activeProject?.settings.guideId || null).toBeNull())
    expect(document.querySelectorAll('.dkBeat')).toHaveLength(0)
  })

  it('has a column of its own in the Grid', async () => {
    const user = await open(undefined, ASSIGNED, 'b1', PLOT)
    await user.selectOptions(within(left()).getByRole('combobox', { name: 'Structure guide' }), 'three-acts')
    await user.click(screen.getByRole('button', { name: 'The Grid of Low Water' }))
    const table = within(screen.getByRole('region', { name: 'The Grid of Low Water' }))
    expect(table.getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Three acts', 'A fire', 'The vault job'])
    // Chapter 3 is inside act two, which began before it.
    const third = within(table.getByRole('group', { name: 'Three acts at chapter 3' }))
    expect([...third.getByText('Act two').classList]).toContain('dkBeat--in')
    expect(third.getByText('Midpoint')).toBeTruthy()
  })
})
