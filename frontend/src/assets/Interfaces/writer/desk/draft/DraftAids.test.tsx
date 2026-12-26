import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
import { secondsLeft, type Sitting } from './Sitting'

// The drafting aids of the desk's Draft (D5) in the open shelf, on the real workspace, with a stand-in for the server: the menu on the words, a placeholder,
// the names of the plot found in the text, a timed sitting, draft only, the counts, and the status line.

const on = (node: OutlineNode, over: Partial<OutlineNode>): OutlineNode => ({ ...node, ...over })
const free = (id: string, parentId: string | null) => on(outlineNode(id, 'moment', parentId, '', -1), { freeDraft: true })
// Chapter 1 has Mara assigned to it, chapter 2 has not.
const OUTLINE = [
  outlineNode('b1', 'book', null, 'Low Water'),
  on(outlineNode('c1', 'chapter', 'b1', 'The ferry'), { plotlineIds: ['mara'] }), free('t1', 'c1'),
  outlineNode('c2', 'chapter', 'b1', 'The vault', 1), outlineNode('s1', 'scene', 'c2', 'The door'), outlineNode('s2', 'scene', 'c2', 'The way down', 1), free('f1', 's1'), free('f2', 's2'),
]
const TEXTS = { c1: { t1: 'Mara took the ferry.' }, c2: { f1: 'The door was brass. Mara knocked.', f2: 'They went down.' } }
const PLOT = [
  plotNode('cast', 'category', null, 'Cast'), plotNode('mara', 'plotline', 'cast', 'Mara', { customFieldDefs: [{ id: 'f', name: 'Beats' }] }),
  plotNode('p1', 'plotpoint', 'mara', 'She knocks', { fieldId: 'f', placements: [placing('s1')] }), plotNode('p2', 'plotpoint', 'mara', 'The vault is empty.', { fieldId: 'f' }),
]

type Asked = NonNullable<Parameters<typeof OpenShelf>[0]['sitAsk']>
let w: WriterWorkspace
const quiet = vi.fn(), taken = vi.fn(), sat = vi.fn()
function Harness({ sitAsk = null }: { sitAsk?: Asked | null }) {
  w = useWriterWorkspace()
  return w.hasOpenProject ? <OpenShelf w={w} width={1400} height={800} pen="" bars={NO_BARS} onClose={() => {}} onQuiet={quiet} sitAsk={sitAsk} onSitTaken={taken} onSat={sat} /> : null
}
async function open(picked: string, sitAsk: Asked | null = null, marks: DraftMark[] = []) {
  const index = projectIndex('p1', 'Harbor'), draft = draftBackend(TEXTS, marks), desk: Array<Record<string, unknown>> = []
  standInBackend({ p1: { index: { ...index, settings: { ...index.settings, outlineLevels: ['scene'] as never } }, outline: OUTLINE, plot: PLOT } }, (path, method, init) => {
    if (path.endsWith('/desk')) { if (method !== 'GET') desk.push(JSON.parse(String(init?.body ?? '{}'))); return { stoppedAt: null, next: 'the vault is empty' } }
    if (path.endsWith('/notes')) return []
    return draft.answer(path, method, init)
  })
  const view = render(<Harness sitAsk={sitAsk} />)
  await waitFor(() => expect(w.projects).toHaveLength(1))
  await act(async () => { await w.openProject('p1') })
  act(() => w.pickOutline(picked))
  await waitFor(() => expect(document.querySelector('.bkDraft .dkc')).toBeTruthy())
  return { server: draft.server, desk, user: userEvent.setup(), view }
}
const page = () => within(document.querySelector<HTMLElement>('.bkDraft')!)
const text = (name: RegExp) => page().findByRole('textbox', { name: said1 => name.test(said1) && said1.endsWith(', draft') })
const put = (el: HTMLElement, words: string) => { const e = createEvent.paste(el); Object.assign(e, { clipboardData: { getData: (t: string) => (t === 'text/plain' ? words : ''), files: [] } }); fireEvent(el, e) }
const said = () => document.querySelector('.bkDSaid')?.textContent ?? ''
const foot = () => within(document.querySelector<HTMLElement>('.dkFoot')!)
const marked = (cls: string) => [...document.querySelectorAll(`.bkDraft .${cls}`)].map(el => el.textContent)
const menu = async () => within(await screen.findByRole('menu', { name: 'These words' }))
// The caret put inside some words of a text (as a press there does), and what is marked on the words at the caret opened (Ctrl+.).
function caretIn(el: HTMLElement, words: string) {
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
    return
  }
  throw new Error(`no "${words}" in the text`)
}
// Some words of a text highlighted.
function selectIn(el: HTMLElement, words: string) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const at = n.textContent?.indexOf(words) ?? -1
    if (at < 0) continue
    const range = document.createRange()
    range.setStart(n, at)
    range.setEnd(n, at + words.length)
    const sel = window.getSelection()!
    sel.removeAllRanges()
    sel.addRange(range)
    act(() => { document.dispatchEvent(new Event('selectionchange')) })
    return
  }
  throw new Error(`no "${words}" in the text`)
}
const openMark = (el: HTMLElement, words: string) => { el.focus(); caretIn(el, words); fireEvent.keyDown(el, { key: '.', ctrlKey: true }) }

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests(); quiet.mockClear(); taken.mockClear(); sat.mockClear() })

describe('the menu on the words', () => {
  it('marks the sentence the caret is in as a set-up, and takes the mark off again', async () => {
    const { server, user } = await open('c2')
    const one = await text(/^Scene 1/)
    one.focus()
    await user.click(page().getByRole('button', { name: 'The menu for these words' }))
    await user.click((await menu()).getByRole('menuitemcheckbox', { name: 'Set-up' }))
    await waitFor(() => expect(server.marks.map(m => [m.kind, m.momentId, m.start, m.end])).toEqual([['setup', 'f1', 0, 19]]))
    await waitFor(() => expect(marked('bkSetup')).toEqual(['The door was brass.']))
    // A choice closes the menu. Asked for again on the same words, the line is ticked, and a press takes the mark off.
    expect(screen.queryByRole('menu', { name: 'These words' })).toBeNull()
    one.focus()
    await user.click(page().getByRole('button', { name: 'The menu for these words' }))
    const again = (await menu()).getByRole('menuitemcheckbox', { name: 'Set-up' })
    expect(again.getAttribute('aria-checked')).toBe('true')
    await user.click(again)
    await waitFor(() => expect(server.marks).toEqual([]))
    await waitFor(() => expect(marked('bkSetup')).toEqual([]))
  })

  it('opens on a right-click and with the Menu key, with the plotpoints of the scene to pin', async () => {
    const { server, user } = await open('c2')
    const one = await text(/^Scene 1/)
    one.focus()
    fireEvent.contextMenu(one.querySelector('p')!)
    const first = await menu()
    expect(first.getByRole('menuitemcheckbox', { name: /^Bold/ })).toBeTruthy()
    expect(first.getByRole('menuitem', { name: /^Note/ })).toBeTruthy()
    // The reactions are four, side by side.
    expect(['Like', 'Love', 'Dislike', 'Hate'].map(name => first.getByRole('menuitemcheckbox', { name }).getAttribute('aria-checked'))).toEqual(['false', 'false', 'false', 'false'])
    await user.click(first.getByRole('menuitemcheckbox', { name: 'She knocks' }))
    await waitFor(() => expect(server.marks.map(m => [m.kind, m.plotpointId, m.momentId])).toEqual([['pin', 'p1', 'f1']]))
    one.focus()
    fireEvent.keyDown(one, { key: 'ContextMenu' })
    await user.click((await menu()).getByRole('menuitemcheckbox', { name: 'Love' }))
    await waitFor(() => expect(server.marks.filter(m => m.kind === 'reaction').map(m => [m.value, m.start, m.end])).toEqual([[2, 0, 19]]))
  })

  it('has the note popup behind Note, and its footnote behind Footnote', async () => {
    const { user } = await open('c2')
    const one = await text(/^Scene 1/)
    one.focus()
    await user.click(page().getByRole('button', { name: 'The menu for these words' }))
    await user.click((await menu()).getByRole('menuitem', { name: /^Footnote/ }))
    const pop = within(await screen.findByRole('dialog', { name: 'Notes on these words' }))
    expect(pop.getByRole('button', { name: /Add footnote/ })).toBeTruthy()
  })

  it('makes a note of a flag type with a message or none: Review is the plain one', async () => {
    const { server, user } = await open('c2')
    const one = await text(/^Scene 1/)
    one.focus()
    await user.click(page().getByRole('button', { name: 'The menu for these words' }))
    await user.click((await menu()).getByRole('menuitem', { name: /^Note/ }))
    const pop = within(await screen.findByRole('dialog', { name: 'Notes on these words' }))
    // The seven flag types, then a footnote, which is not a note but text for the reader. What is pinned and how the words are liked are the menu's.
    const kinds = within(pop.getByRole('group', { name: 'The flag type of the note, or a footnote' })).getAllByRole('button')
    expect(kinds.map(b => `${b.textContent}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`)).toEqual(['Review*', 'Add', 'Remove', 'Merge', 'Change', 'Simplify', 'Expand', 'Footnote'])
    expect(pop.queryByRole('group', { name: 'How these words are' })).toBeNull()
    expect(pop.queryByText('Pinned here')).toBeNull()
    await user.click(pop.getByRole('button', { name: 'Change' }))
    // No message is asked for.
    await user.click(pop.getByRole('button', { name: /Add note/ }))
    await waitFor(() => expect(server.flags.map(f => [f.scope, f.type, f.note, f.momentId, f.snippet])).toEqual([['passage', 'change', '', 'f1', 'The door was brass.']]))
    expect(said()).toBe('Added. It is in Notes.')
    await waitFor(() => expect(marked('bkFlagged')).toEqual(['The door was brass.']))
  })
})

describe('an entry of the plot made from the words', () => {
  it('is named by them, filed at the first open spot, assigned to their chapter, and found in the text from then on', async () => {
    const { user } = await open('c2')
    const two = await text(/^Scene 2/)
    two.focus()
    // With nothing highlighted there is nothing to make one from.
    await user.click(page().getByRole('button', { name: 'The menu for these words' }))
    expect((await menu()).queryByText('Make from these words')).toBeNull()
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    two.focus()
    selectIn(two, 'went down')
    await user.click(page().getByRole('button', { name: 'The menu for these words' }))
    const m = await menu()
    expect(['Character', 'Place', 'Item', 'Plotline'].map(name => !!m.getByRole('menuitem', { name }))).toEqual([true, true, true, true])
    await user.click(m.getByRole('menuitem', { name: 'Plotline' }))
    await waitFor(() => expect(w.plotNodes.find(n => n.title === 'went down')).toMatchObject({ kind: 'plotline', parentId: 'cast' }))
    const made = w.plotNodes.find(n => n.title === 'went down')!
    expect(w.outlineNodes.find(n => n.id === 'c2')?.plotlineIds).toContain(made.id)
    await waitFor(() => expect(said()).toBe('went down is a plotline now, assigned to chapter 2. It is in the Plot.'))
    expect(w.focusedPlotNodeId).toBe(made.id)
    await waitFor(() => expect(marked('bkKnown')).toContain('went down'))
  })
})

describe('a placeholder', () => {
  it('Ctrl+K puts TK at the caret and marks it, and the status line counts what is to fill', async () => {
    const { server, user } = await open('c2')
    const one = await text(/^Scene 1/)
    one.focus()
    expect(foot().queryByRole('button', { name: /to fill/ })).toBeNull()
    fireEvent.keyDown(one, { key: 'k', ctrlKey: true })
    await waitFor(() => expect(server.marks.map(m => [m.kind, m.momentId, m.start, m.end, m.snippet])).toEqual([['placeholder', 'f1', 0, 2, 'TK']]))
    expect(server.texts.c2.f1).toBe('TKThe door was brass. Mara knocked.')
    await waitFor(() => expect(marked('bkPlaceholder')).toEqual(['TK']))
    // The speller knows TK; the status line says one is to fill, and goes to it.
    expect(marked('bkMisspelled')).not.toContain('TK')
    await user.click(await foot().findByRole('button', { name: '1 to fill' }))
    // Pressed, the placeholder opens the menu on its words: there it is said to be filled.
    openMark(one, 'TK')
    await user.click((await menu()).getByRole('menuitemcheckbox', { name: /A placeholder: it is filled/ }))
    await waitFor(() => expect(server.marks).toEqual([]))
    await waitFor(() => expect(foot().queryByRole('button', { name: /to fill/ })).toBeNull())
  })
})

describe('what was marked before', () => {
  it('is drawn on a chapter whose text is read after the marks were', async () => {
    const mark: DraftMark = { id: 'm1', kind: 'payoff', chapterId: 'c2', momentId: 'f1', start: 4, end: 8, snippet: 'door', stale: false, text: '', value: 0, plotpointId: null, published: false, createdAt: '', resolvedAt: null }
    await open('c1', null, [mark])
    await text(/^Chapter 1/)
    await waitFor(() => expect(marked('bkKnown')).toEqual(['Mara']))
    act(() => w.pickOutline('c2'))
    await text(/^Scene 1/)
    await waitFor(() => expect(marked('bkPayoff')).toEqual(['door']))
  })
})

describe('the names of the plot in the text', () => {
  it('underlines one where its plotline is assigned, and offers to assign it where it is not', async () => {
    const { user } = await open('c1')
    await text(/^Chapter 1/)
    await waitFor(() => expect(marked('bkKnown')).toEqual(['Mara']))
    expect(marked('bkUnassigned')).toEqual([])
    act(() => w.pickOutline('c2'))
    const one = await text(/^Scene 1/)
    await waitFor(() => expect(marked('bkUnassigned')).toEqual(['Mara']))
    openMark(one, 'Mara')
    const offer = within(await screen.findByRole('dialog', { name: 'Mara is not assigned here' }))
    expect(offer.getByText(/not assigned to Chapter 2/)).toBeTruthy()
    await user.click(offer.getByRole('button', { name: /Assign it here/ }))
    expect(w.outlineNodes.find(n => n.id === 'c2')?.plotlineIds).toEqual(['mara'])
    await waitFor(() => expect(marked('bkKnown')).toEqual(['Mara']))
    expect(marked('bkUnassigned')).toEqual([])
    // Known here now: pressed, its entry is the one chosen in the Plot.
    openMark(one, 'Mara')
    await waitFor(() => expect(w.focusedPlotNodeId).toBe('mara'))
  })

  it('leaves a name alone once it is said not to be that here', async () => {
    const { user } = await open('c2')
    const one = await text(/^Scene 1/)
    await waitFor(() => expect(marked('bkUnassigned')).toEqual(['Mara']))
    openMark(one, 'Mara')
    await user.click(within(await screen.findByRole('dialog', { name: 'Mara is not assigned here' })).getByRole('button', { name: 'Not here' }))
    await waitFor(() => expect(marked('bkUnassigned')).toEqual([]))
    expect(w.outlineNodes.find(n => n.id === 'c2')?.plotlineIds ?? []).toEqual([])
  })
})

describe('a timed sitting', () => {
  it('starts from the bar with the shell stepped back, and says what was written when it is stopped', async () => {
    const { user } = await open('c2')
    const one = await text(/^Scene 1/)
    await user.click(page().getByRole('button', { name: 'A timed sitting' }))
    await user.click(await screen.findByRole('menuitem', { name: '10 minutes' }))
    expect(quiet).toHaveBeenLastCalledWith(true)
    expect(page().getByRole('timer').textContent).toMatch(/^(10:00|9:5\d) left$/)
    // The counts are hidden until it ends (the choice is kept), in the status line and in the heads.
    expect(foot().getByText('Counts hidden until the sitting ends')).toBeTruthy()
    expect(document.querySelector('.bkDraft')!.classList.contains('bkDraft--nocounts')).toBe(true)
    // While the typing goes on the tools dim; the pointer brings them back.
    one.focus()
    put(one, 'Rain and')
    expect(document.querySelector('.bkDraft')!.classList.contains('bkDraft--typing')).toBe(true)
    fireEvent.pointerMove(document.querySelector('.bkDraft')!)
    expect(document.querySelector('.bkDraft')!.classList.contains('bkDraft--typing')).toBe(false)
    // Paused, the clock waits. Stopped, what was written is said, and the page is the desk again.
    await user.click(page().getByRole('button', { name: 'The sitting' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Pause' }))
    expect(page().getByRole('timer').textContent).toMatch(/paused$/)
    await user.click(page().getByRole('button', { name: 'The sitting' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Stop now' }))
    expect(page().queryByRole('timer')).toBeNull()
    expect(said()).toContain('The sitting is over: 1 word in 1 minute.')
    expect(quiet).toHaveBeenLastCalledWith(false)
    expect(foot().queryByText(/Counts hidden/)).toBeNull()
    // The line for next time is offered.
    await user.click(screen.getByRole('button', { name: 'Leave a line for next time' }))
    expect(document.activeElement).toBe(foot().getByRole('textbox', { name: 'Next: a line for when you are back' }))
  })

  it('with a prompt is written in a loose scene of its own, the prompt its summary', async () => {
    const { user } = await open('c2')
    await text(/^Scene 1/)
    await user.click(page().getByRole('button', { name: 'A timed sitting' }))
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'With a prompt, in a loose scene' }))
    await user.click(screen.getByRole('menuitem', { name: '15 minutes' }))
    const loose = w.outlineNodes.filter(n => n.loose)
    expect(loose).toHaveLength(1)
    expect(loose[0]).toMatchObject({ kind: 'scene', parentId: 'b1' })
    expect(loose[0].synopsis).toBe('Write the moment when: The vault is empty')
    await waitFor(() => expect(w.pickedId).toBe(loose[0].id))
    expect(page().getByRole('timer').textContent).toMatch(/left$/)
  })

  it('one asked for by the Schedule starts by itself, and is told of when it ends', async () => {
    const item = { itemId: 'ex1', mark: { projectId: 'p1', due: '2026-12-26' } }
    const { user } = await open('c2', { prompt: 'The ferry is late.', minutes: 25, item, n: 1 })
    await waitFor(() => expect(taken).toHaveBeenCalledTimes(1))
    expect(page().getByRole('timer').textContent).toMatch(/^2[45]:\d\d left$/)
    expect(w.outlineNodes.find(n => n.loose)?.synopsis).toBe('The ferry is late.')
    await user.click(page().getByRole('button', { name: 'The sitting' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Stop now' }))
    // Nothing was written: it is not kept as done.
    expect(sat).toHaveBeenCalledWith(item, false)
  })

  it('counts its time by the clock', () => {
    const sit: Sitting = { minutes: 10, until: 1_600_000, left: null, from: 0, alone: false, prompt: null, hide: false }
    expect(secondsLeft(sit, 1_000_000)).toBe(600)
    expect(secondsLeft(sit, 1_700_000)).toBe(0)
    expect(secondsLeft({ ...sit, left: 42 }, 1_000_000)).toBe(42)
  })
})

describe('what the page shows while writing', () => {
  it('Draft only takes what is marked on the words away, and Hide the counts the numbers', async () => {
    const { user } = await open('c2')
    await text(/^Scene 1/)
    await waitFor(() => expect(marked('bkUnassigned')).toEqual(['Mara']))
    await user.click(page().getByRole('button', { name: 'View' }))
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Draft only: nothing marked on the words' }))
    expect(document.querySelector('.bkDraft')!.classList.contains('bkDraft--plain')).toBe(true)
    await waitFor(() => expect(marked('bkUnassigned')).toEqual([]))
    expect(page().getByText('Draft only')).toBeTruthy()
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Hide the counts' }))
    expect(foot().getByText('Counts hidden')).toBeTruthy()
    expect(document.querySelector('.bkDraft')!.classList.contains('bkDraft--nocounts')).toBe(true)
    // Both are kept for the next time.
    expect(JSON.parse(window.localStorage.getItem('scriblr.writer.desk.draft.view') ?? '{}')).toMatchObject({ plain: true, counts: false })
  })
})

describe('the status line', () => {
  it('says where the caret is and its words, and keeps the line for next time with the project', async () => {
    const { desk } = await open('c2')
    // Before the caret is anywhere: the page.
    expect(foot().getByText('Chapter 2: The vault')).toBeTruthy()
    const two = await text(/^Scene 2/)
    two.focus()
    await waitFor(() => expect(foot().getByText('Chapter 2, scene 2')).toBeTruthy())
    expect(foot().getByText('3 words')).toBeTruthy()
    expect(foot().getByText('+0 this sitting')).toBeTruthy()
    // The line left last time is there, and a new one is kept.
    const next = foot().getByRole<HTMLInputElement>('textbox', { name: 'Next: a line for when you are back' })
    await waitFor(() => expect(next.value).toBe('the vault is empty'))
    fireEvent.change(next, { target: { value: 'they find the ledger' } })
    await waitFor(() => expect(desk.some(d => d.next === 'they find the ledger')).toBe(true), { timeout: 3000 })
  })

  it('Ctrl+J keeps a note to self, and goes back to the text', async () => {
    const { server, user } = await open('c2')
    const one = await text(/^Scene 1/)
    one.focus()
    fireEvent.keyDown(one, { key: 'j', ctrlKey: true })
    const jot = within(await screen.findByRole('dialog', { name: 'A note to self' }))
    await user.type(jot.getByRole('textbox', { name: 'A note to self' }), 'check the lock{Enter}')
    expect(said()).toBe('Kept. It is in Notes.')
    // It is a note on the project: a Review, to be made into something else later.
    await waitFor(() => expect(server.flags.map(f => [f.scope, f.type, f.note])).toEqual([['project', 'review', 'check the lock']]))
    expect(screen.queryByRole('dialog', { name: 'A note to self' })).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(one))
  })
})
