import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../../../deskSwitch', () => ({ DESK: true }))
// (The other tabs of the desk are not what is looked at here.)
vi.mock('../../bookcase/plot/PlotTile', () => ({ default: () => null }))
vi.mock('../plot/PlotTab', () => ({ default: () => null }))
vi.mock('../../bookcase/settings/SettingsTile', () => ({ default: () => null }))
vi.mock('../../bookcase/scratch/ScratchTile', () => ({ default: () => null }))

import type { DraftMark } from '../../../../../api/marksApi'
import type { OutlineNode } from '../../../../../api/types'
import { __resetSettingsForTests } from '../../../../../settings/settingsStore'
import { draftBackend } from '../../../../../test/draftBackend'
import { outlineNode, placing, plotNode, projectIndex, standInBackend } from '../../../../../test/workspaceBackend'
import OpenShelf from '../../bookcase/OpenShelf'
import { NO_BARS } from '../../bookcase/shelfBars'
import { useWriterWorkspace, type WriterWorkspace } from '../../useWriterWorkspace'

// The plotpoints of a head (D7) in the desk's Draft, on the real workspace with a stand-in for the server: one added from the head, starting with its
// plotline; who knows of one placed there; and a set-up paired with its payoff from the menu on the words.

const on = (node: OutlineNode, over: Partial<OutlineNode>): OutlineNode => ({ ...node, ...over })
const free = (id: string, parentId: string | null) => on(outlineNode(id, 'moment', parentId, '', -1), { freeDraft: true })
// Chapter 2 has Mara and Joss assigned to it; chapter 1 has nothing.
const OUTLINE = [
  outlineNode('b1', 'book', null, 'Low Water'),
  outlineNode('c1', 'chapter', 'b1', 'The ferry'), outlineNode('s0', 'scene', 'c1', 'The crossing'), free('f0', 's0'),
  on(outlineNode('c2', 'chapter', 'b1', 'The vault', 1), { plotlineIds: ['mara', 'joss'] }), outlineNode('s1', 'scene', 'c2', 'The door'), outlineNode('s2', 'scene', 'c2', 'The way down', 1), free('f1', 's1'), free('f2', 's2'),
]
const TEXTS = { c1: { f0: 'The ferry came in.' }, c2: { f1: 'The door was brass. Mara knocked, and Joss waited.', f2: 'They went down. It was empty.' } }
const PLOT = [
  plotNode('el-character', 'element', null, '', { element: 'character' }), plotNode('cast', 'category', null, 'Cast', { element: 'character' }),
  plotNode('mara', 'plotline', 'cast', 'Mara', { customFieldDefs: [{ id: 'f', name: 'Beats' }] }), plotNode('joss', 'plotline', 'cast', 'Joss', { order: 1 }),
  plotNode('p1', 'plotpoint', 'mara', 'She knocks', { fieldId: 'f', placements: [placing('s1')] }), plotNode('p2', 'plotpoint', 'mara', 'The vault is empty', { fieldId: 'f', order: 1 }),
]
const mark = (id: string, kind: DraftMark['kind'], momentId: string, start: number, end: number): DraftMark =>
  ({ id, kind, chapterId: 'c2', momentId, start, end, text: '', value: 0, plotpointId: null, published: false, createdAt: '', resolvedAt: null, stale: false, snippet: TEXTS.c2[momentId as 'f1' | 'f2'].slice(start, end), pairId: null }) as DraftMark

let w: WriterWorkspace
function Harness() {
  w = useWriterWorkspace()
  return w.hasOpenProject ? <OpenShelf w={w} width={1400} height={800} pen="" bars={NO_BARS} onClose={() => {}} onQuiet={() => {}} /> : null
}
async function open(picked: string, marks: DraftMark[] = []) {
  const index = projectIndex('p1', 'Harbor'), draft = draftBackend(TEXTS, marks)
  standInBackend({ p1: { index: { ...index, settings: { ...index.settings, outlineLevels: ['scene'] as never } }, outline: OUTLINE, plot: PLOT } }, (path, method, init) => {
    if (path.endsWith('/desk')) return { stoppedAt: null, next: '' }
    if (path.endsWith('/notes')) return []
    return draft.answer(path, method, init)
  })
  render(<Harness />)
  await waitFor(() => expect(w.projects).toHaveLength(1))
  await act(async () => { await w.openProject('p1') })
  act(() => w.pickOutline(picked))
  await waitFor(() => expect(document.querySelector('.bkDraft .dkc')).toBeTruthy())
  return { server: draft.server, user: userEvent.setup() }
}
const page = () => within(document.querySelector<HTMLElement>('.bkDraft')!)
const text = (name: RegExp) => page().findByRole('textbox', { name: said1 => name.test(said1) && said1.endsWith(', draft') })
const point = (id: string) => w.plotNodes.find(n => n.id === id)!
const placed = (id: string) => (point(id).placements ?? []).map(p => p.targetId)
const menu = async () => within(await screen.findByRole('menu', { name: 'These words' }))
// The caret put inside some words of a text (as a press there does), and what is marked on the words at the caret opened (Ctrl+.).
function openMark(el: HTMLElement, words: string) {
  el.focus()
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const at = n.textContent?.indexOf(words) ?? -1
    if (at < 0) continue
    const range = document.createRange()
    range.setStart(n, at + 1)
    range.collapse(true)
    const sel = window.getSelection()!
    sel.removeAllRanges()
    sel.addRange(range)
    act(() => { document.dispatchEvent(new Event('selectionchange')) })
    fireEvent.keyDown(el, { key: '.', ctrlKey: true })
    return
  }
  throw new Error(`no "${words}" in the text`)
}

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests() })

describe('a plotpoint from a head', () => {
  it('starts with its plotline, one of those assigned to the chapter, and is placed where it is typed', async () => {
    const { user } = await open('c2')
    await text(/^Scene 2/)
    await user.click(page().getByRole('button', { name: 'Add a plotpoint to Scene 2: The way down' }))
    // Each plotline of the chapter: a new plotpoint, and its plotpoints that are nowhere yet.
    const first = await screen.findAllByRole('menuitem')
    expect(first.map(i => i.textContent)).toEqual(['A new plotpoint\u2026', 'The vault is empty', 'A new plotpoint\u2026'])
    await user.click(first[1])
    expect(placed('p2')).toEqual(['s2'])
    expect(await within(page().getByRole('group', { name: 'Scene 2: The way down' })).findByRole('button', { name: 'The vault is empty' })).toBeTruthy()
    // A new one of Joss: worded in the head, added to Joss and placed here.
    await user.click(page().getByRole('button', { name: 'Add a plotpoint to Scene 2: The way down' }))
    await user.click((await screen.findAllByRole('menuitem', { name: /A new plotpoint/ }))[1])
    await user.type(await page().findByRole('textbox', { name: 'A new plotpoint of Joss' }), 'Joss follows{Enter}')
    await waitFor(() => expect(w.plotNodes.find(n => n.title === 'Joss follows')).toMatchObject({ kind: 'plotpoint', parentId: 'joss' }))
    expect(placed(w.plotNodes.find(n => n.title === 'Joss follows')!.id)).toEqual(['s2'])
    expect(page().queryByRole('textbox', { name: 'A new plotpoint of Joss' })).toBeNull()
  })

  it('says so where the chapter has no plotline yet', async () => {
    const { user } = await open('c1')
    await text(/^Scene 1/)
    await user.click(page().getByRole('button', { name: 'Add a plotpoint to Scene 1: The crossing' }))
    expect(await screen.findByText('No plotline is assigned to this chapter yet')).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: /Open the chapter\u2019s editor/ })).toBeTruthy()
  })
})

describe('who knows of a placed plotpoint', () => {
  it('is two switches, and the plotpoint is hollow while the reader does not know', async () => {
    const { user } = await open('c2')
    await text(/^Scene 1/)
    const chip = () => page().getByRole('button', { name: 'She knocks' }).closest('.dkcPoint')!
    expect(chip().classList.contains('dkcPoint--hollow')).toBe(false)
    await user.click(page().getByRole('button', { name: 'Who knows of She knocks' }))
    const reader = await screen.findByRole('menuitemcheckbox', { name: 'The reader knows' })
    expect(reader.getAttribute('aria-checked')).toBe('true')
    await user.click(reader)
    await waitFor(() => expect(point('p1').placements![0]).toMatchObject({ readerKnows: false, charactersKnow: true, awareness: null }))
    expect(chip().classList.contains('dkcPoint--hollow')).toBe(true)
  })

  it('picks which of the characters named in the text know', async () => {
    const { user } = await open('c2')
    await text(/^Scene 1/)
    const ask = async (name: string) => {
      if (!screen.queryByRole('menuitemcheckbox', { name })) await user.click(page().getByRole('button', { name: 'Who knows of She knocks' }))
      return screen.findByRole('menuitemcheckbox', { name })
    }
    // Nobody picked: everyone named there knows.
    expect(await screen.findByRole('button', { name: 'Who knows of She knocks' })).toBeTruthy()
    expect((await ask('Mara')).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('Which characters: everyone named here')).toBeTruthy()
    await user.click(await ask('Joss'))
    await waitFor(() => expect(point('p1').placements![0].knownBy).toEqual(['mara']))
    // All of them ticked again is nobody picked; the last one unticked, and the characters do not know.
    await user.click(await ask('Joss'))
    await waitFor(() => expect(point('p1').placements![0].knownBy).toEqual([]))
    await user.click(await ask('Joss'))
    await waitFor(() => expect(point('p1').placements![0].knownBy).toEqual(['mara']))
    await user.click(await ask('Mara'))
    await waitFor(() => expect(point('p1').placements![0]).toMatchObject({ charactersKnow: false, knownBy: [] }))
  })
})

describe('a set-up and its payoff', () => {
  it('are paired from the menu on the words of either, and taken apart again', async () => {
    const { server, user } = await open('c2', [mark('up', 'setup', 'f1', 0, 19), mark('pay', 'payoff', 'f2', 16, 29)])
    const one = await text(/^Scene 1/)
    await waitFor(() => expect(document.querySelector('.bkDraft .bkSetup')?.textContent).toBe('The door was brass.'))
    openMark(one, 'door was')
    const first = await menu()
    expect(first.getByText('Its payoff: none yet')).toBeTruthy()
    await user.click(first.getByRole('menuitem', { name: /It was empty\./ }))
    await waitFor(() => expect(server.marks.map(m => [m.id, m.pairId])).toEqual([['up', 'pay'], ['pay', 'up']]))
    // From the payoff: its set-up, to go to or to let go.
    const two = await text(/^Scene 2/)
    openMark(two, 'was empty')
    const second = await menu()
    await waitFor(() => expect(second.getByText('Its set-up')).toBeTruthy())
    expect(second.getByRole('menuitem', { name: /^Go to \u201cThe door was brass\.\u201d, Chapter 2, scene 1: The door/ })).toBeTruthy()
    await user.click(second.getByRole('menuitem', { name: 'Take the pair apart' }))
    await waitFor(() => expect(server.marks.map(m => m.pairId)).toEqual([null, null]))
  })
})
