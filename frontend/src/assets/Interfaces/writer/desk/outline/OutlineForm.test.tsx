import { useState } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutlineNode } from '../../../../../api/types'
import { __resetSettingsForTests } from '../../../../../settings/settingsStore'
import { pointerEvent } from '../../../../../test/tileDrag'
import { outlineNode, placing, plotNode, projectIndex, standInBackend } from '../../../../../test/workspaceBackend'
import { AssignProvider } from '../../bookcase/plot/assignTool'
import { useWriterWorkspace, type WriterWorkspace } from '../../useWriterWorkspace'
import OutlineTab from './OutlineTab'

// The Outline tab's spines and a node's form (its editor beside the list), on the real workspace. (The list itself, the loose scenes, the ticks, the
// Grid and the guides are in OutlineTab.test.tsx.)

const on = (node: OutlineNode, over: Partial<OutlineNode>): OutlineNode => ({ ...node, ...over })
const OUTLINE = [
  outlineNode('s', 'series', null, 'Harbor Cycle'), on(outlineNode('b1', 'book', 's', 'Low Water'), { wordCountGoal: 90000, chapterCountTarget: 30, plotlineIds: ['heist'] }), outlineNode('b2', 'book', 's', 'High Water', 1),
  outlineNode('a1', 'arc', 'b1', 'The way in'), outlineNode('c1', 'chapter', 'a1', 'The ferry'), outlineNode('c2', 'chapter', 'a1', 'The vault', 1), outlineNode('a2', 'arc', 'b1', 'The way out', 1), outlineNode('c3', 'chapter', 'a2', 'After'),
  on(outlineNode('s1', 'scene', 'c2', 'The door'), { placeIds: ['vault'], time: { system: 'standard', values: { year: 1884, month: 9, day: 12 } } }),
]
const PLOT = [
  plotNode('main', 'category', null, 'Main plots'), plotNode('heist', 'plotline', 'main', 'The vault job', { customFieldDefs: [{ id: 'f1', name: 'Beats' }] }),
  plotNode('p1', 'plotpoint', 'heist', 'The rope is cut', { fieldId: 'f1', placements: [placing('s1')] }),
  // Setting's places (ST3): a place in a place.
  plotNode('where', 'place', null, 'Lowmoor', { element: 'setting', level: 'regional', order: 1 }), plotNode('vault', 'place', 'where', 'The glassworks', { element: 'setting', level: 'architectural' }),
  plotNode('canal', 'place', 'where', 'The canal', { element: 'setting', level: 'local', order: 1 }),
]
let w: WriterWorkspace
// (What the Draft does from a container's menu: asks for the editor of an act, a scene or a moment, which have no row here.)
let ask: (id: string) => void = () => {}
const opened = vi.fn()
function Harness() {
  w = useWriterWorkspace()
  const [edit, setEdit] = useState<{ id: string; n: number } | null>(null)
  ask = id => setEdit(was => ({ id, n: (was?.n ?? 0) + 1 }))
  return w.hasOpenProject ? <AssignProvider w={w}><div className="wr"><div className="bk"><OutlineTab w={w} onPlot={opened} edit={edit} /></div></div></AssignProvider> : null
}
async function open(pick: string | null = 'b1') {
  const index = projectIndex('p1', 'First')
  standInBackend({ p1: { index: { ...index, settings: { ...index.settings, outlineLevels: ['series', 'arc', 'scene'] as never } }, outline: OUTLINE, plot: PLOT } })
  render(<Harness />)
  await waitFor(() => expect(w.projects).toHaveLength(1))
  await act(async () => { await w.openProject('p1') })
  await screen.findByRole('button', { name: /^Low Water, book 1/ })
  if (pick) act(() => w.pickOutline(pick))
  return userEvent.setup()
}
const node = (id: string) => w.outlineNodes.find(n => n.id === id)!
const rows = () => [...document.querySelectorAll<HTMLElement>('.dkoRows .dkoRow[data-row]')].map(r => r.dataset.row)
const row = (id: string) => within(document.querySelector<HTMLElement>(`.dkoRows [data-row="${id}"]`)!)
const book = () => screen.getByRole('button', { name: /^Low Water, book 1/ })
const form = (name: string) => within(screen.getByRole('region', { name: `${name}: editor` }))

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests(); opened.mockClear() })

describe('the spines', () => {
  it('choose a book, whose arcs and chapters are listed, and let it go again', async () => {
    const user = await open(null)
    expect(screen.getByText('Choose a book to see its arcs and chapters.')).toBeTruthy()
    await user.click(book())
    expect(rows()).toEqual(['a1', 'c1', 'c2', 'a2', 'c3'])
    await user.click(book())
    expect(w.pickedId).toBeNull()
  })

  it('are put in order by the arrow keys, and a series opens its settings in the editor', async () => {
    const user = await open(null)
    book().focus()
    await user.keyboard('{ArrowRight}')
    expect(node('b1').order).toBeGreaterThan(node('b2').order)
    await user.click(screen.getByRole('button', { name: 'Harbor Cycle: series settings' }))
    fireEvent.change(form('Series').getByLabelText('Series working title'), { target: { value: 'The harbor' } })
    expect(node('s').title).toBe('The harbor')
  })
})

describe('the rows', () => {
  it('are dragged by their grip onto an arc, into it', async () => {
    await open()
    document.querySelectorAll<HTMLElement>('.dkoRows .dkoRow[data-row]').forEach((el, i) => { el.getBoundingClientRect = () => ({ left: 0, right: 100, top: i * 20, bottom: i * 20 + 19, width: 100, height: 19, x: 0, y: i * 20, toJSON: () => ({}) }) })
    fireEvent(row('c3').getByRole('button', { name: /^Move Chapter 3/ }), pointerEvent('pointerdown', { clientX: 5, clientY: 85 }))
    act(() => { window.dispatchEvent(pointerEvent('pointermove', { clientX: 5, clientY: 10 })) })
    expect(document.querySelector('.dkoRows [data-row="a1"]')).toHaveClass('bkInto')
    act(() => { window.dispatchEvent(pointerEvent('pointerup', { clientX: 5, clientY: 10 })) })
    expect(node('c3').parentId).toBe('a1')
  })
})

describe('a node\u2019s form', () => {
  it('shares the book\u2019s goal among its chapters until every one has its own', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Edit Chapter 1' }))
    const goal = form('Chapter 1').getByLabelText('Word goal')
    expect(goal).toHaveAttribute('placeholder', '3,000 (estimate)')
    fireEvent.change(goal, { target: { value: '6,000' } })
    expect(node('c1').wordCountGoal).toBe(6000)
    expect(row('c2').getByTitle('0 of 2,897 words')).toBeTruthy()
    act(() => { w.updateOutlineNode('b1', { chapterCountTarget: 3 }); w.updateOutlineNode('c2', { wordCountGoal: 2000 }); w.updateOutlineNode('c3', { wordCountGoal: 1000 }) })
    await user.click(screen.getByRole('button', { name: 'Edit Low Water' }))
    expect(form('Book').getByLabelText('Word goal')).toHaveValue('9,000')
    expect(form('Book').getByLabelText('Word goal')).toHaveAttribute('readonly')
  })

  it('reads a scene\u2019s place and time on its chapter, beside the chapter\u2019s own', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Edit Chapter 2' }))
    const chapter = form('Chapter 2')
    expect(chapter.getAllByTitle('From Chapter 2, scene 1: The door')).toHaveLength(2)
    expect(chapter.getByText('The glassworks')).toHaveAttribute('title', 'From Chapter 2, scene 1: The door')
    await user.click(chapter.getByRole('button', { name: 'Place' }))
    await user.click(within(chapter.getByRole('group', { name: 'Choose a place' })).getByRole('button', { name: 'The canal' }))
    expect(node('c2').placeIds).toEqual(['canal'])
    // A scene has one place: choosing is over once it has it. It has a one-line summary in place of a description, and how far it has come.
    act(() => ask('s1'))
    const scene = form('Scene 1')
    expect(scene.queryByRole('button', { name: 'Place' })).toBeNull()
    expect(scene.queryByLabelText(/^Description/)).toBeNull()
    fireEvent.change(scene.getByLabelText('Summary'), { target: { value: 'The door will not open.' } })
    expect(node('s1').synopsis).toBe('The door will not open.')
    expect(scene.getByRole('group', { name: 'Status' })).toBeTruthy()
  })

  it('chooses a place from the recent ones, a search, or level by level (ST9)', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Edit Chapter 2' }))
    const chapter = form('Chapter 2')
    await user.click(chapter.getByRole('button', { name: 'Place' }))
    const picker = () => within(chapter.getByRole('group', { name: 'Choose a place' }))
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
    await user.click(screen.getByRole('button', { name: 'Edit Chapter 2' }))
    const chapter = form('Chapter 2')
    await user.click(chapter.getByRole('button', { name: 'Switch The vault job off here' }))
    expect(node('c2').plotlineOffIds).toEqual(['heist'])
    await user.click(chapter.getByRole('button', { name: 'Switch The vault job back on here' }))
    expect(node('c2').plotlineOffIds).toEqual([])
  })
})
