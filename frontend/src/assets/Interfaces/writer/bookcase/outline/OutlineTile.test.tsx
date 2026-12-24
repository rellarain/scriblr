import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutlineNode } from '../../../../../api/types'
import { __resetSettingsForTests } from '../../../../../settings/settingsStore'
import { outlineNode, placing, plotNode, projectIndex, standInBackend } from '../../../../../test/workspaceBackend'
import { pointerEvent } from '../../../../../test/tileDrag'
import { useWriterWorkspace, type WriterWorkspace } from '../../useWriterWorkspace'
import { AssignProvider } from '../plot/assignTool'
import OutlineTile from './OutlineTile'

// The Outline tile on the real workspace.

const on = (node: OutlineNode, over: Partial<OutlineNode>): OutlineNode => ({ ...node, ...over })
const OUTLINE = [
  outlineNode('s', 'series', null, 'Harbor Cycle'), on(outlineNode('b1', 'book', 's', 'Low Water'), { wordCountGoal: 90000, chapterCountTarget: 30, plotlineIds: ['heist'] }), outlineNode('b2', 'book', 's', 'High Water', 1),
  outlineNode('a1', 'arc', 'b1', 'The way in'), outlineNode('c1', 'chapter', 'a1', 'The ferry'), outlineNode('c2', 'chapter', 'a1', 'The vault', 1), outlineNode('a2', 'arc', 'b1', 'The way out', 1), outlineNode('c3', 'chapter', 'a2', 'After'),
  on(outlineNode('s1', 'scene', 'c2', 'The door'), { placeIds: ['vault'], time: { system: 'standard', values: { year: 1884, month: 9, day: 12 } } }),
]
const PLOT = [
  plotNode('main', 'category', null, 'Main plots'), plotNode('heist', 'plotline', 'main', 'The vault job', { customFieldDefs: [{ id: 'f1', name: 'Beats' }] }),
  plotNode('p1', 'plotpoint', 'heist', 'The rope is cut', { fieldId: 'f1', placements: [placing('s1', 'front')] }),
  // Setting's places (ST3): a place in a place.
  plotNode('where', 'place', null, 'Lowmoor', { element: 'setting', level: 'regional', order: 1 }), plotNode('vault', 'place', 'where', 'The glassworks', { element: 'setting', level: 'architectural' }),
  plotNode('canal', 'place', 'where', 'The canal', { element: 'setting', level: 'local', order: 1 }),
]
let w: WriterWorkspace
const opened = vi.fn()
function Harness() {
  w = useWriterWorkspace()
  return w.hasOpenProject ? <AssignProvider w={w}><OutlineTile w={w} onPlot={opened} /></AssignProvider> : null
}
async function open(levels = ['series', 'arc', 'scene']) {
  const index = projectIndex('p1', 'First')
  standInBackend({ p1: { index: { ...index, settings: { ...index.settings, outlineLevels: levels as never } }, outline: OUTLINE, plot: PLOT } })
  render(<Harness />)
  await waitFor(() => expect(w.projects).toHaveLength(1))
  await act(async () => { await w.openProject('p1') })
  await screen.findByRole('button', { name: /^Low Water, book 1/ })
  return userEvent.setup()
}
const node = (id: string) => w.outlineNodes.find(n => n.id === id)!
const rows = (pane = 0) => [...(document.querySelectorAll('.bkPane')[pane]?.querySelectorAll<HTMLElement>('.bkORow') ?? [])].map(r => r.dataset.row)
const row = (id: string, pane = 0) => within(document.querySelectorAll('.bkPane')[pane].querySelector<HTMLElement>(`[data-row="${id}"]`)!)
const book = () => screen.getByRole('button', { name: /^Low Water, book 1/ })

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests(); opened.mockClear() })

describe('the spines', () => {
  it('open a book, then a chapter beside it, and close them again', async () => {
    const user = await open()
    expect(screen.getByText('Choose a book to see its arcs and chapters.')).toBeTruthy()
    await user.click(book())
    expect(rows()).toEqual(['b1', 'a1', 'c1', 'c2', 'a2', 'c3'])
    await user.click(row('c2').getByRole('button', { name: /^Chapter 2/ }))
    expect(rows(1)).toEqual(['c2', 's1'])
    expect(w.activeChapterId).toBe('c2')
    await user.click(screen.getByRole('button', { name: 'Close the chapter outline' }))
    expect(w.pickedId).toBe('b1')
    await user.click(book())
    expect(w.pickedId).toBeNull()
  })

  it('are put in order by the arrow keys, and a series opens its settings', async () => {
    const user = await open()
    book().focus()
    await user.keyboard('{ArrowRight}')
    expect(node('b1').order).toBeGreaterThan(node('b2').order)
    await user.click(screen.getByRole('button', { name: 'Harbor Cycle: series settings' }))
    fireEvent.change(screen.getByLabelText('Series working title'), { target: { value: 'The harbor' } })
    expect(node('s').title).toBe('The harbor')
  })
})

describe('the rows', () => {
  it('add what the project uses, named at once', async () => {
    const user = await open()
    await user.click(book())
    // A chapter goes into the last arc; nothing lower than a scene is offered.
    await user.click(screen.getByRole('button', { name: 'Chapter' }))
    const made = w.outlineNodes.find(n => n.parentId === 'a2' && n.id !== 'c3')!
    expect(made.kind).toBe('chapter')
    await waitFor(() => expect(row(made.id).getByLabelText('Chapter working title')).toHaveFocus())
    await user.keyboard('Dawn{Enter}')
    expect(node(made.id).title).toBe('Dawn')
    expect(w.outlineNodes.filter(n => n.parentId === 'a2')).toHaveLength(3)
    await user.click(row('c1').getByRole('button', { name: 'Add a scene in Chapter 1' }))
    expect(w.outlineNodes.filter(n => n.parentId === 'c1').map(n => n.kind)).toEqual(['scene'])
    expect(w.pickedId).toBe('c1')
  })

  it('move by the keys on their grip, out of one arc into the next, and by dragging', async () => {
    const user = await open()
    await user.click(book())
    row('c2').getByRole('button', { name: /^Move Chapter 2/ }).focus()
    await user.keyboard('{ArrowDown}')
    expect(node('c2').parentId).toBe('a2')
    expect(rows()).toEqual(['b1', 'a1', 'c1', 'a2', 'c2', 'c3'])
    // Onto an arc, into it.
    document.querySelectorAll<HTMLElement>('.bkORow').forEach((el, i) => { el.getBoundingClientRect = () => ({ left: 0, right: 100, top: i * 20, bottom: i * 20 + 19, width: 100, height: 19, x: 0, y: i * 20, toJSON: () => ({}) }) })
    fireEvent(row('c3').getByRole('button', { name: /^Move Chapter 3/ }), pointerEvent('pointerdown', { clientX: 5, clientY: 105 }))
    act(() => { window.dispatchEvent(pointerEvent('pointermove', { clientX: 5, clientY: 30 })) })
    expect(document.querySelector('[data-row="a1"]')).toHaveClass('bkInto')
    act(() => { window.dispatchEvent(pointerEvent('pointerup', { clientX: 5, clientY: 30 })) })
    expect(node('c3').parentId).toBe('a1')
  })

  it('show their plotpoints, with the eye and a way off', async () => {
    const user = await open()
    act(() => { w.pickOutline('c2') })
    const scene = row('s1', 1)
    expect(scene.getByRole('button', { name: /Change awareness/ })).toBeTruthy()
    await user.click(scene.getByRole('button', { name: 'The rope is cut' }))
    expect(opened).toHaveBeenCalledWith('p1')
    await user.click(scene.getByRole('button', { name: /^Take The rope is cut off/ }))
    expect(w.plotNodeById.get('p1')?.placements).toEqual([])
  })
})

describe('the form', () => {
  it('shares the book\u2019s goal among its chapters until every one has its own', async () => {
    const user = await open()
    await user.click(book())
    await user.click(row('c1').getByRole('button', { name: 'Edit Chapter 1' }))
    const goal = row('c1').getByLabelText('Word goal')
    expect(goal).toHaveAttribute('placeholder', '3,000 (estimate)')
    fireEvent.change(goal, { target: { value: '6,000' } })
    expect(node('c1').wordCountGoal).toBe(6000)
    expect(row('c2').getByTitle('0 of 2,897 words')).toBeTruthy()
    act(() => { w.updateOutlineNode('b1', { chapterCountTarget: 3 }); w.updateOutlineNode('c2', { wordCountGoal: 2000 }); w.updateOutlineNode('c3', { wordCountGoal: 1000 }) })
    await user.click(row('b1').getByRole('button', { name: 'Edit Book' }))
    expect(row('b1').getByLabelText('Word goal')).toHaveValue('9,000')
    expect(row('b1').getByLabelText('Word goal')).toHaveAttribute('readonly')
  })

  it('reads a scene\u2019s place and time on its chapter, beside the chapter\u2019s own', async () => {
    const user = await open()
    act(() => { w.pickOutline('c2') })
    await user.click(row('c2', 1).getByRole('button', { name: 'Edit Chapter 2' }))
    const form = row('c2', 1)
    expect(form.getAllByTitle('From Chapter 2, scene 1: The door')).toHaveLength(2)
    expect(form.getByText('The glassworks')).toHaveAttribute('title', 'From Chapter 2, scene 1: The door')
    await user.click(form.getByRole('button', { name: 'Place' }))
    await user.click(within(form.getByRole('group', { name: 'Choose a place' })).getByRole('button', { name: 'The canal' }))
    expect(node('c2').placeIds).toEqual(['canal'])
    // A scene has one place: choosing is over once it has it.
    await user.click(row('s1', 1).getByRole('button', { name: 'Edit Scene 1' }))
    expect(row('s1', 1).queryByRole('button', { name: 'Place' })).toBeNull()
    expect(row('s1', 1).queryByLabelText(/^Description/)).toBeNull()
  })

  it('chooses a place from the recent ones, a search, or level by level (ST9)', async () => {
    const user = await open()
    act(() => { w.pickOutline('c2') })
    await user.click(row('c2', 1).getByRole('button', { name: 'Edit Chapter 2' }))
    const form = row('c2', 1)
    await user.click(form.getByRole('button', { name: 'Place' }))
    const picker = () => within(form.getByRole('group', { name: 'Choose a place' }))
    // The scene in it is at the glassworks: used nearest in the book.
    expect(within(picker().getByRole('group', { name: 'Used nearest in the book' })).getByRole('button', { name: 'The glassworks' })).toBeInTheDocument()
    await user.type(picker().getByLabelText('Find a place'), 'can')
    expect(picker().queryByRole('button', { name: 'The glassworks' })).toBeNull()
    await user.clear(picker().getByLabelText('Find a place'))
    await user.click(picker().getByRole('button', { name: 'Level by level' }))
    expect(picker().queryByRole('button', { name: 'The canal' })).toBeNull()
    await user.click(picker().getByRole('button', { name: 'Go into Lowmoor' }))
    await user.click(picker().getByRole('button', { name: 'The canal' }))
    expect(node('c2').placeIds).toEqual(['canal'])
  })

  it('switches a plotline from the book off and on again in a chapter', async () => {
    const user = await open()
    act(() => { w.pickOutline('c2') })
    await user.click(row('c2', 1).getByRole('button', { name: 'Edit Chapter 2' }))
    await user.click(row('c2', 1).getByRole('button', { name: 'Switch The vault job off here' }))
    expect(node('c2').plotlineOffIds).toEqual(['heist'])
    await user.click(row('c2', 1).getByRole('button', { name: 'Switch The vault job back on here' }))
    expect(node('c2').plotlineOffIds).toEqual([])
  })

  it('works out how far a chapter has come until it is said by hand', async () => {
    const user = await open()
    await user.click(book())
    expect(row('c1').getByRole('img', { name: 'Idea' })).toBeTruthy()
    expect(row('c2').getByRole('img', { name: 'Outlined' })).toBeTruthy()
    await user.click(row('c1').getByRole('button', { name: 'Edit Chapter 1' }))
    await user.click(row('c1').getByRole('button', { name: 'Revised' }))
    expect(row('c1').getByRole('img', { name: 'Revised, set by you' })).toBeTruthy()
    await user.click(row('c1').getByRole('button', { name: 'Work it out' }))
    expect(node('c1').status).toBeNull()
  })
})
