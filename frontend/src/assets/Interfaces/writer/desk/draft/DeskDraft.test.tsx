import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../../../deskSwitch', () => ({ DESK: true }))
// (The other tabs of the desk are not what is looked at here.)
vi.mock('../../bookcase/plot/PlotTile', () => ({ default: () => null }))
vi.mock('../plot/PlotTab', () => ({ default: () => null }))
vi.mock('../../bookcase/settings/SettingsTile', () => ({ default: () => null }))
vi.mock('../../bookcase/scratch/ScratchTile', () => ({ default: () => null }))

import type { OutlineNode } from '../../../../../api/types'
import { __resetSettingsForTests } from '../../../../../settings/settingsStore'
import { draftBackend } from '../../../../../test/draftBackend'
import { outlineNode, placing, plotNode, projectIndex, standInBackend } from '../../../../../test/workspaceBackend'
import OpenShelf from '../../bookcase/OpenShelf'
import { NO_BARS } from '../../bookcase/shelfBars'
import { useWriterWorkspace, type WriterWorkspace } from '../../useWriterWorkspace'

// The desk's Draft (D4) in the open shelf, on the real workspace, with a stand-in for the server: a chapter as nested containers, the keys on them, and
// the chapter's cards in the Outline.

const on = (node: OutlineNode, over: Partial<OutlineNode>): OutlineNode => ({ ...node, ...over })
const free = (id: string, parentId: string | null) => on(outlineNode(id, 'moment', parentId, '', -1), { freeDraft: true })
const OUTLINE = [
  outlineNode('b1', 'book', null, 'Low Water'),
  outlineNode('c1', 'chapter', 'b1', 'The ferry'), free('t1', 'c1'),
  outlineNode('c2', 'chapter', 'b1', 'The vault', 1), on(outlineNode('s1', 'scene', 'c2', 'The door'), { synopsis: 'Mara finds it shut.' }), outlineNode('s2', 'scene', 'c2', 'The way down', 1), free('f1', 's1'), free('f2', 's2'),
]
const TEXTS = { c1: { t1: 'The ferry came in.' }, c2: { f1: 'The door was brass. Mara knocked.', f2: 'They went down.' } }
const PLOT = [
  plotNode('cast', 'category', null, 'Cast'), plotNode('mara', 'plotline', 'cast', 'Mara', { customFieldDefs: [{ id: 'f', name: 'Beats' }] }),
  plotNode('p1', 'plotpoint', 'mara', 'She knocks', { fieldId: 'f', placements: [placing('s1')] }),
]

let w: WriterWorkspace
function Harness() {
  w = useWriterWorkspace()
  return w.hasOpenProject ? <OpenShelf w={w} width={1400} height={800} pen="" bars={NO_BARS} onClose={() => {}} onQuiet={() => {}} /> : null
}
async function open(picked: string, outline = OUTLINE, texts: Record<string, Record<string, string>> = TEXTS) {
  const index = projectIndex('p1', 'Harbor'), draft = draftBackend(texts)
  standInBackend({ p1: { index: { ...index, settings: { ...index.settings, outlineLevels: ['scene'] as never } }, outline, plot: PLOT } }, (path, method, init) => (path.endsWith('/desk') ? { stoppedAt: null, next: '' } : draft.answer(path, method, init)))
  render(<Harness />)
  await waitFor(() => expect(w.projects).toHaveLength(1))
  await act(async () => { await w.openProject('p1') })
  act(() => w.pickOutline(picked))
  await waitFor(() => expect(document.querySelector('.bkDraft .dkc')).toBeTruthy())
  return { server: draft.server, user: userEvent.setup() }
}
const page = () => within(document.querySelector<HTMLElement>('.bkDraft')!)
// A text of the page (not a head's title or summary).
const text = (name: RegExp) => page().findByRole('textbox', { name: said1 => name.test(said1) && said1.endsWith(', draft') })
// The containers of the page, down it: each its node and, where it has the text, its words.
const boxes = () => [...document.querySelectorAll<HTMLElement>('.bkDraft .dkc')].map(el => `${el.dataset.row}${el.classList.contains('dkc--leaf') ? `=${el.querySelector('.ProseMirror')?.textContent ?? ''}` : ''}`)
const under = (id: string) => w.outlineNodes.filter(n => n.parentId === id && !n.freeDraft).sort((a, b) => a.order - b.order).map(n => `${n.kind}:${n.id}`)
const put = (el: HTMLElement, words: string) => { const e = createEvent.paste(el); Object.assign(e, { clipboardData: { getData: (t: string) => (t === 'text/plain' ? words : ''), files: [] } }); fireEvent(el, e) }
const press = (el: HTMLElement, key: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(el, { key, ...init })
const said = () => document.querySelector('.bkDSaid')?.textContent ?? ''

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests() })

describe('the Draft as containers', () => {
  it('shows a chapter as its scenes, each with its head and its text inside', async () => {
    await open('c2')
    expect((await text(/^Scene 1: The door/)).textContent).toBe('The door was brass. Mara knocked.')
    expect(boxes()).toEqual(['c2', 's1=The door was brass. Mara knocked.', 's2=They went down.'])
    const scene = within(page().getByRole('group', { name: 'Scene 1: The door' }))
    expect(scene.getByRole<HTMLInputElement>('textbox', { name: 'Scene 1: title' }).value).toBe('The door')
    expect(scene.getByRole<HTMLInputElement>('textbox', { name: 'Scene 1: summary' }).value).toBe('Mara finds it shut.')
    // Its status is read from the work, its words counted, its plotpoints and who is named in it shown.
    expect(scene.getByRole('button', { name: /Scene 1 is drafted/ })).toBeTruthy()
    expect(scene.getByTitle('6 words')).toBeTruthy()
    expect(scene.getByRole('button', { name: 'She knocks' })).toBeTruthy()
    expect(scene.getByRole('button', { name: 'Mara' })).toBeTruthy()
    // The chapter is the page: its words are those of its scenes.
    expect(within(page().getByRole('group', { name: 'Chapter 2: The vault' })).getAllByTitle('9 words')[0]).toBeTruthy()
  })

  it('types a title and a summary into a head, and says a status by hand', async () => {
    const { user } = await open('c2')
    const scene = within(page().getByRole('group', { name: 'Scene 2: The way down' }))
    fireEvent.change(scene.getByRole('textbox', { name: 'Scene 2: title' }), { target: { value: 'The stair' } })
    fireEvent.change(page().getByRole('textbox', { name: 'Scene 2: summary' }), { target: { value: 'Down, in the dark.' } })
    expect(w.outlineNodes.find(n => n.id === 's2')).toMatchObject({ title: 'The stair', synopsis: 'Down, in the dark.' })
    await user.click(page().getByRole('button', { name: /Scene 2 is drafted/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Done/ }))
    expect(w.outlineNodes.find(n => n.id === 's2')?.status).toBe('done')
    expect(page().getByRole('button', { name: /Scene 2 is done, set by you/ })).toBeTruthy()
  })

  it('shows the parts of a head, and the text, as the View menu says', async () => {
    const { user } = await open('c2')
    await text(/^Scene 1/)
    await user.click(page().getByRole('button', { name: 'View' }))
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Summary' }))
    expect(page().queryByRole('textbox', { name: 'Scene 1: summary' })).toBeNull()
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'The text' }))
    expect(page().queryByRole('textbox', { name: /^Scene 1: The door, draft/ })).toBeNull()
    expect(boxes()).toEqual(['c2', 's1=', 's2='])
    // Folded, a container is only its head line.
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Fold every container' }))
    expect(page().queryByRole('button', { name: 'She knocks' })).toBeNull()
    expect(page().getByRole('button', { name: 'Unfold Scene 1: The door' })).toBeTruthy()
  })
})

describe('the keys in the containers', () => {
  it('Shift+Enter adds a scene after this one, and what follows the caret goes into it', async () => {
    const { server } = await open('c2')
    const one = await text(/^Scene 1/)
    one.focus()
    put(one, 'Before.')
    press(one, 'Enter', { shiftKey: true })
    await waitFor(() => expect(under('c2')).toHaveLength(3))
    await waitFor(() => expect(boxes().map(b => b.replace(/^[^=]*/, ''))).toEqual(['', '=Before.', '=The door was brass. Mara knocked.', '=They went down.']))
    expect(server.asked).toContain('POST /drafts/arrange')
    expect(Object.values(server.texts.c2).sort()).toEqual(['Before.', 'The door was brass. Mara knocked.', 'They went down.'])
    // The caret is in the new scene, and what happened can be put back.
    const made = under('c2')[1].split(':')[1]
    await waitFor(() => expect(document.activeElement?.closest<HTMLElement>('[data-text]')?.dataset.text).toBe(made))
    expect(said()).toContain('What followed is in a new scene.')
    fireEvent.click(screen.getByRole('button', { name: 'Put it back' }))
    await waitFor(() => expect(under('c2')).toEqual(['scene:s1', 'scene:s2']))
    // (Joined again, the two are paragraphs of the one text.)
    await waitFor(() => expect(boxes()[1]).toBe('s1=Before.The door was brass. Mara knocked.'))
  })

  it('Backspace at the very start joins a scene to the one above, with its plotpoints', async () => {
    const { server } = await open('c2')
    const two = await text(/^Scene 2/)
    two.focus()
    press(two, 'Backspace')
    await waitFor(() => expect(under('c2')).toEqual(['scene:s1']))
    await waitFor(() => expect(server.texts.c2).toEqual({ f1: 'The door was brass. Mara knocked.\n\nThey went down.' }))
    expect(said()).toContain('Its words are at the end of the scene above.')
    // Put back: the scene is there again with its title and its words.
    fireEvent.click(screen.getByRole('button', { name: 'Put it back' }))
    await waitFor(() => expect(under('c2')).toEqual(['scene:s1', 'scene:s2']))
    expect(w.outlineNodes.find(n => n.id === 's2')?.title).toBe('The way down')
    await waitFor(() => expect(Object.values(server.texts.c2).sort()).toEqual(['The door was brass. Mara knocked.', 'They went down.']))
  })

  it('Ctrl+Shift+Enter breaks a scene down into moments, and a chapter written in itself into scenes', async () => {
    const { server } = await open('c2')
    const one = await text(/^Scene 1/)
    one.focus()
    put(one, 'Before.')
    press(one, 'Enter', { ctrlKey: true, shiftKey: true })
    await waitFor(() => expect(under('s1')).toHaveLength(2))
    expect(under('s1').every(x => x.startsWith('moment:'))).toBe(true)
    await waitFor(() => expect(boxes().slice(1, 4).map(b => b.replace(/^[^=]*/, ''))).toEqual(['', '=Before.', '=The door was brass. Mara knocked.']))
    // The plotpoint that was on the scene is on a moment of it now, and the scene's own hidden text is gone.
    expect(w.outlineNodes.some(n => n.id === 'f1')).toBe(false)
    expect(server.texts.c2.f1).toBeUndefined()
    // A chapter with its text in itself: Shift+Enter there makes its first scenes.
    act(() => w.pickOutline('c1'))
    const ferry = await text(/^Chapter 1/)
    ferry.focus()
    put(ferry, 'First.')
    press(ferry, 'Enter', { shiftKey: true })
    await waitFor(() => expect(under('c1')).toHaveLength(2))
    await waitFor(() => expect(Object.values(server.texts.c1).sort()).toEqual(['First.', 'The ferry came in.']))
  })

  it('Alt and the arrows move a scene, and in and out a level', async () => {
    const { server } = await open('c2')
    const two = await text(/^Scene 2/)
    two.focus()
    press(two, 'ArrowUp', { altKey: true })
    await waitFor(() => expect(under('c2')).toEqual(['scene:s2', 'scene:s1']))
    // In a level: the scene after it becomes a moment of it, and its own words go into a first moment.
    const door = await text(/: The door, draft$/)
    door.focus()
    press(door, 'ArrowRight', { altKey: true })
    await waitFor(() => expect(under('s2').map(x => x.split(':')[0])).toEqual(['moment', 'moment']))
    expect(under('s2')[1]).toBe('moment:s1')
    await waitFor(() => expect(server.texts.c2.s1).toBe('The door was brass. Mara knocked.'))
    expect(Object.values(server.texts.c2).sort()).toEqual(['The door was brass. Mara knocked.', 'They went down.'])
    // Out again: it is a scene after the one it was in.
    const moment = await text(/^Moment 2: The door/)
    moment.focus()
    press(moment, 'ArrowLeft', { altKey: true })
    await waitFor(() => expect(under('c2')).toEqual(['scene:s2', 'scene:s1']))
    await waitFor(() => expect(server.texts.c2.s1).toBeUndefined())
    expect(Object.values(server.texts.c2).sort()).toEqual(['The door was brass. Mara knocked.', 'They went down.'])
    // At the top of the chapter there is no further out.
    press(await text(/^Scene 2: The door/), 'ArrowLeft', { altKey: true })
    await waitFor(() => expect(said()).toBe('It is at the top of its chapter already.'))
  })

  it('adds a scene from a head\u2019s plus, and Enter in a blank one takes it away again', async () => {
    const { user } = await open('c2')
    await text(/^Scene 1/)
    await user.click(page().getByRole('button', { name: 'Add a scene after Scene 1: The door' }))
    await waitFor(() => expect(under('c2')).toHaveLength(3))
    const blank = await text(/^Scene 2, draft$/)
    await waitFor(() => expect(document.activeElement).toBe(blank))
    press(blank, 'Enter')
    await waitFor(() => expect(under('c2')).toEqual(['scene:s1', 'scene:s2']))
    // Tab goes to the next text down the page; F2 to the head of the one the caret is in.
    const one = await text(/^Scene 1/)
    one.focus()
    press(one, 'Tab')
    await waitFor(async () => expect(document.activeElement).toBe(await text(/^Scene 2/)))
    press(document.activeElement as HTMLElement, 'F2')
    await waitFor(() => expect(document.activeElement).toBe(page().getByRole('textbox', { name: 'Scene 2: title' })))
  })

  it('has Bold and Italic for the words chosen', async () => {
    const { user } = await open('c2')
    const one = await text(/^Scene 1/)
    one.focus()
    const bold = page().getByRole('button', { name: 'Bold' })
    expect(bold.getAttribute('aria-pressed')).toBe('false')
    await user.click(bold)
    expect(bold.getAttribute('aria-pressed')).toBe('true')
    expect(page().getByRole('button', { name: 'Italic' }).getAttribute('aria-pressed')).toBe('false')
  })
})

describe('a chapter\u2019s cards, in the Outline', () => {
  it('shows its scenes as cards with no text, and adds to them', async () => {
    const { user } = await open('c2')
    await text(/^Scene 1/)
    await user.click(screen.getByRole('button', { name: 'The cards of Chapter 2' }))
    const cards = within(await screen.findByRole('region', { name: 'Chapter 2: cards' }))
    expect(cards.getByRole('group', { name: 'Scene 1: The door' })).toBeTruthy()
    expect(cards.getByRole<HTMLInputElement>('textbox', { name: 'Scene 1: summary' }).value).toBe('Mara finds it shut.')
    expect(cards.queryByRole('textbox', { name: /draft$/ })).toBeNull()
    await user.click(cards.getByRole('button', { name: 'Scene' }))
    await waitFor(() => expect(under('c2')).toHaveLength(3))
    await waitFor(() => expect(cards.getByRole('group', { name: 'Scene 3' })).toBeTruthy())
    // A title typed on a card is the scene's, in the Draft too.
    fireEvent.change(cards.getByRole('textbox', { name: 'Scene 3: title' }), { target: { value: 'The vault itself' } })
    expect(page().getByRole('group', { name: 'Scene 3: The vault itself' })).toBeTruthy()
    await user.click(cards.getByRole('button', { name: 'Close the cards' }))
    expect(screen.queryByRole('region', { name: 'Chapter 2: cards' })).toBeNull()
  })
})
