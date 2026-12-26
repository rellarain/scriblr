import { useState } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutlineNode } from '../../../../../api/types'
import { __resetSettingsForTests } from '../../../../../settings/settingsStore'
import { outlineNode, projectIndex, standInBackend } from '../../../../../test/workspaceBackend'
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
let w: WriterWorkspace
const split = vi.fn(() => false)
function Harness() {
  w = useWriterWorkspace()
  const [wide, setWide] = useState<Record<Side, Wide>>({ left: null, right: null })
  if (!w.hasOpenProject) return null
  return (
    <AssignProvider w={w}>
      <Desk
        width={1308} height={800} fold={false} active={{ left: 'outline', right: 'plot' }} lw={292} rw={332} wide={wide} drawer={null}
        tabs={{ left: [{ id: 'outline', title: 'Outline', Icon: OutlineIcon, body: () => <OutlineTab w={w} onPlot={() => {}} onSplit={split} /> }], right: [{ id: 'plot', title: 'Plot', Icon: OutlineIcon, body: () => <p>The plot</p> }] }}
        draft={() => <p>The page</p>} onTab={() => {}} onWidth={() => {}} onWide={(side, to) => setWide(a => ({ ...a, [side]: to }))} onDrawer={() => {}}
      />
    </AssignProvider>
  )
}
async function open(levels = ['series', 'arc', 'scene', 'moment'], outline = OUTLINE, pick: string | null = 'b1') {
  const index = projectIndex('p1', 'First')
  standInBackend({ p1: { index: { ...index, settings: { ...index.settings, outlineLevels: levels as never } }, outline } }, path => (path.startsWith('/projects/p1/analytics') ? { perChapter: [], perBook: [], nodeWordCounts: { b1: 4200, c1: 1800, c2: 2400, s1: 2400, m1: 2400, l1: 310 } } : undefined))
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

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests(); split.mockClear() })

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
