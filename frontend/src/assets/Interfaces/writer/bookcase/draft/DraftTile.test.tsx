import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { DraftMark } from '../../../../../api/marksApi'
import type { OutlineNode } from '../../../../../api/types'
import { __resetSettingsForTests, setKv } from '../../../../../settings/settingsStore'
import { draftBackend } from '../../../../../test/draftBackend'
import { outlineNode, placing, plotNode, projectIndex, standInBackend } from '../../../../../test/workspaceBackend'
import { useWriterWorkspace, type WriterWorkspace } from '../../useWriterWorkspace'
import { NO_BARS } from '../shelfBars'
import OpenShelf from '../OpenShelf'
import { setSpellerForTests } from './spell/speller'

// The Draft tile in the open shelf, on the real workspace, with a stand-in for the server.

const on = (node: OutlineNode, over: Partial<OutlineNode>): OutlineNode => ({ ...node, ...over })
const free = (id: string, parentId: string | null) => on(outlineNode(id, 'moment', parentId, '', -1), { freeDraft: true })
const OUTLINE = [
  on(outlineNode('b1', 'book', null, 'Low Water'), { plotlineIds: ['heist'], wordCountGoal: 100, chapterCountTarget: 2 }),
  outlineNode('c1', 'chapter', 'b1', 'The ferry'), free('t1', 'c1'),
  outlineNode('c2', 'chapter', 'b1', 'The vault', 1), outlineNode('s1', 'scene', 'c2', 'The door'), outlineNode('s2', 'scene', 'c2', 'The way down', 1), free('f1', 's1'), free('f2', 's2'),
  outlineNode('c3', 'chapter', 'b1', 'After', 2),
]
const FERRY = 'The ferry came in. Nobody looked up.\n\n***\n\nMara counted the chimneys. One had no smoke.\n\n# The landing\n\nShe went ashore.'
const TEXTS = { c1: { t1: FERRY }, c2: { f1: 'The door was brass. It was cold.', f2: 'They went down.' } }
const PLOT = [
  plotNode('main', 'category', null, 'Main plots'), plotNode('heist', 'plotline', 'main', 'The Zorvath job', { customFieldDefs: [{ id: 'f', name: 'Beats' }] }),
  plotNode('p1', 'plotpoint', 'heist', 'She counts', { fieldId: 'f', placements: [placing('c1')] }), plotNode('p2', 'plotpoint', 'heist', 'The cold door', { fieldId: 'f', placements: [placing('s1', 'front')] }),
]
const pin = (over: Partial<DraftMark>): DraftMark => ({ id: 'k1', kind: 'pin', chapterId: 'c1', momentId: 't1', start: FERRY.indexOf('Mara'), end: FERRY.indexOf(' One'), snippet: 'Mara counted the chimneys.', stale: false, text: '', value: 0, plotpointId: 'p1', published: false, createdAt: '', resolvedAt: null, ...over })

let w: WriterWorkspace
function Harness() {
  w = useWriterWorkspace()
  return w.hasOpenProject ? <OpenShelf w={w} width={1300} height={800} pen="" bars={NO_BARS} onClose={() => {}} onQuiet={() => {}} /> : null
}
async function open(picked: string | null, { outline = OUTLINE, texts = TEXTS as Record<string, Record<string, string>>, marks = [] as DraftMark[], settings = {} } = {}) {
  const index = projectIndex('p1', 'Harbor'), draft = draftBackend(texts, marks)
  const back = standInBackend({ p1: { index: { ...index, settings: { ...index.settings, outlineLevels: ['scene'] as never, ...settings } }, outline, plot: PLOT } }, draft.answer)
  render(<Harness />)
  await waitFor(() => expect(w.projects).toHaveLength(1))
  await act(async () => { await w.openProject('p1') })
  act(() => w.pickOutline(picked))
  await waitFor(() => expect(document.querySelector('.bkDraft')).toBeTruthy())
  return { back, server: draft.server, user: userEvent.setup() }
}
const draft = () => within(document.querySelector<HTMLElement>('.bkDraft')!)
const text = (name: RegExp) => draft().findByRole('textbox', { name })
const rows = () => [...document.querySelectorAll<HTMLElement>('.bkDRow')].map(r => `${r.dataset.row ?? 'project'}${r.dataset.text ? '=' : ''}${r.classList.contains('bkDRow--loose') ? '?' : ''}`)
// Words put in at the caret, as pasting does (jsdom has no typing for an editable page).
const put = (el: HTMLElement, words: string) => { const e = createEvent.paste(el); Object.assign(e, { clipboardData: { getData: (t: string) => (t === 'text/plain' ? words : ''), files: [] } }); fireEvent(el, e) }
const save = async (user: ReturnType<typeof userEvent.setup>) => { await user.click(screen.getByRole('button', { name: 'Save' })) }

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests() })
afterEach(() => setSpellerForTests(null))

describe('the page', () => {
  it('is the book chosen, each chapter a heading, the words in the lowest level', async () => {
    await open('b1')
    expect((await text(/^Chapter 1: The ferry/)).textContent).toContain('The ferry came in.')
    expect((await text(/^Scene 2: The way down/)).textContent).toBe('They went down.')
    expect(rows()).toEqual(['c1=', 'c2', 's1=', 's2=', 'c3='])
    expect(document.querySelector('.bkDFoot')!.textContent).toContain('30 of 100 words')
    // The plot beside it: what matters in each chapter, and what is assigned to a row.
    expect(draft().getAllByRole('button', { name: 'The Zorvath job' })).toHaveLength(3)
    expect(draft().getByRole('button', { name: 'The cold door' })).toBeTruthy()
  })

  it('is one chapter when one is chosen, and the project\u2019s own text before there is a book', async () => {
    await open('s2')
    expect(await text(/^Scene 1/)).toBeTruthy()
    expect(rows()).toEqual(['c2', 's1=', 's2='])
    act(() => w.pickOutline(null))
    expect(draft().getByText('Choose a book or a chapter in the Outline, or a book here.')).toBeTruthy()
  })

  it('keeps what is typed where there was no text yet, with Save', async () => {
    const { user, server } = await open('c3')
    const page = await text(/^Chapter 3: After/)
    page.focus()
    put(page, 'It was over.')
    const made = w.outlineNodes.find(n => n.freeDraft && n.parentId === 'c3')!
    expect(made).toBeTruthy()
    expect(document.querySelector('.bkDFoot')!.textContent).toContain('+3 this sitting')
    await save(user)
    await waitFor(() => expect(server.texts.c3).toEqual({ [made.id]: 'It was over.' }))
    // Undo is of the text while it is the one worked in.
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect((await text(/^Chapter 3/)).textContent).toBe('')
  })

  it('saves what is typed when the project is closed at once, and counts its shelf again after', async () => {
    const { back, server } = await open('s2')
    const page = await text(/^Scene 2/)
    page.focus()
    put(page, 'It was dark. ')
    act(() => w.backToShelves())
    await waitFor(() => expect(server.texts.c2.f2).toContain('It was dark.'))
    const kept = back.calls.findIndex(c => c.startsWith('PUT ') && c.includes('f2'))
    expect(kept).toBeGreaterThan(-1)
    await waitFor(() => expect(back.calls.slice(kept).some(c => c.startsWith('GET ') && c.endsWith('/projects/p1/shelf'))).toBe(true))
  })

  it('goes to the next row with Tab, and back', async () => {
    await open('c2')
    const one = await text(/^Scene 1/), two = await text(/^Scene 2/)
    one.focus()
    fireEvent.keyDown(one, { key: 'Tab' })
    expect(document.activeElement).toBe(two)
    fireEvent.keyDown(two, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(one)
  })
})

describe('the plot beside it', () => {
  it('pins a plotpoint to the sentence the caret is in, and takes the pin off', async () => {
    const { user, server } = await open('c2')
    const one = await text(/^Scene 1/)
    one.focus()
    await user.click(draft().getByRole('button', { name: 'Pin The cold door to the sentence you are in' }))
    await waitFor(() => expect(server.marks).toHaveLength(1))
    expect(server.marks[0]).toMatchObject({ kind: 'pin', plotpointId: 'p2', chapterId: 'c2', momentId: 'f1', start: 0, end: 19 })
    await user.click(await draft().findByRole('button', { name: 'Take the pin of The cold door off' }))
    await waitFor(() => expect(server.marks).toHaveLength(0))
    expect(draft().getByText('Not pinned')).toBeTruthy()
  })
})

describe('find and replace', () => {
  it('finds in every text of the page, and replaces them all, which can be taken back', async () => {
    const { user } = await open('b1')
    await text(/^Scene 1/)
    await user.click(draft().getByRole('button', { name: 'Find and replace' }))
    await user.type(draft().getByRole('textbox', { name: 'Find' }), 'WENT')
    expect(draft().getByText('1 of 2')).toBeTruthy()
    await user.type(draft().getByRole('textbox', { name: 'Find' }), '{Enter}')
    expect(draft().getByText('2 of 2')).toBeTruthy()
    await user.type(draft().getByRole('textbox', { name: 'Replace with' }), 'climbed')
    await user.click(draft().getByRole('button', { name: 'Replace all' }))
    expect((await text(/^Scene 2/)).textContent).toBe('They climbed down.')
    expect((await text(/^Chapter 1/)).textContent).toContain('She climbed ashore.')
    await user.click(draft().getByRole('button', { name: 'Put them back' }))
    expect((await text(/^Scene 2/)).textContent).toBe('They went down.')
    await user.click(draft().getByRole('button', { name: 'Capitals as typed' }))
    expect(draft().getByText('None')).toBeTruthy()
  })
})

describe('cutting a text into rows', () => {
  it('suggests its headings and scene breaks, and every word and pin goes along', async () => {
    const { user, server } = await open('c1', { marks: [pin({})] })
    await text(/^Chapter 1/)
    await user.click(draft().getByRole('button', { name: 'Cut this text into rows' }))
    expect(draft().getAllByRole('button', { pressed: true }).map(b => b.textContent)).toEqual(['Scene 2', 'Scene 3: The landing'])
    await user.click(draft().getByRole('button', { name: 'Cut into 3 scenes' }))
    await waitFor(() => expect(rows()).toHaveLength(4))
    const scenes = w.outlineNodes.filter(n => n.kind === 'scene' && n.parentId === 'c1').sort((a, b) => a.order - b.order)
    expect(scenes.map(s => s.title)).toEqual(['', '', 'The landing'])
    const texts = scenes.map(s => server.texts.c1[w.outlineNodes.find(n => n.freeDraft && n.parentId === s.id)!.id])
    expect(texts).toEqual(['The ferry came in. Nobody looked up.', 'Mara counted the chimneys. One had no smoke.', 'She went ashore.'])
    expect(w.outlineNodes.some(n => n.id === 't1')).toBe(false)
    // The plotpoint is on the scene its sentence went to.
    await waitFor(() => expect(w.plotNodeById.get('p1')!.placements!.map(p => p.targetId)).toEqual([scenes[1].id]))
    // And back, with the heading and the break.
    await user.click(draft().getByRole('button', { name: 'Put it back' }))
    await waitFor(() => expect(server.texts.c1).toEqual({ t1: FERRY }))
    expect(w.outlineNodes.filter(n => n.parentId === 'c1').map(n => n.id)).toEqual(['t1'])
  })

  it('is asked for when a first level goes under a text: the project\u2019s becomes a book', async () => {
    const { user, server } = await open(null, { outline: [free('p', null)], texts: { p: { p: 'One.\n\nTwo.\n\nThree.' } } })
    await text(/^Project draft/)
    await user.click(screen.getByRole('button', { name: 'Book' }))
    expect(w.outlineNodes).toHaveLength(1)
    // Not now: nothing has changed.
    await user.click(await draft().findByRole('button', { name: 'Not now' }))
    expect((await text(/^Project draft/)).textContent).toBe('One.Two.Three.')
    await user.click(screen.getByRole('button', { name: 'Book' }))
    await user.click(await draft().findByRole('button', { name: 'Cut here, before "Three."' }))
    await user.click(draft().getByRole('button', { name: 'Cut into 2 chapters' }))
    await waitFor(() => expect(w.outlineNodes.filter(n => n.kind === 'chapter')).toHaveLength(2))
    const book = w.outlineNodes.find(n => n.kind === 'book')!
    expect([book.title, w.pickedId]).toEqual(['Harbor', book.id])
    expect(Object.values(server.texts).flatMap(t => Object.values(t))).toEqual(['One.\n\nTwo.', 'Three.'])
  })

  it('puts a loose text at the end of a row', async () => {
    const { user, server } = await open('c2', { outline: [...OUTLINE, free('old', 'c2')], texts: { ...TEXTS, c2: { ...TEXTS.c2, old: 'Left over.' } } })
    await text(/^Scene 1/)
    expect(rows()).toEqual(['c2', 'c2=?', 's1=', 's2='])
    await user.selectOptions(draft().getByRole('combobox', { name: 'Put it at the end of' }), 's2')
    await waitFor(() => expect(server.texts.c2).toEqual({ f1: TEXTS.c2.f1, f2: 'They went down.\n\nLeft over.' }))
    expect(rows()).toEqual(['c2', 's1=', 's2='])
  })
})

describe('spelling', () => {
  it('marks what no dictionary has, but not the plotlines\u2019 names, nor a word the writer adds', async () => {
    const known = new Set(['The', 'door', 'was', 'brass', 'They', 'went', 'down'])
    setSpellerForTests({ wrong: async words => new Set(words.filter(x => !known.has(x))), suggest: async () => ['colour', 'cold'] })
    await open('c2', { texts: { c2: { f1: 'The door was colld. Zorvath\u2019s door.', f2: 'They went down.' } } })
    await text(/^Scene 1/)
    const marked = () => [...document.querySelectorAll('.bkMisspelled')].map(e => e.textContent)
    await waitFor(() => expect(marked()).toEqual(['colld']))
    // A word the writer adds is right from then on, everywhere.
    act(() => setKv('scriblr.writer.dictionary', ['Colld']))
    await waitFor(() => expect(marked()).toEqual([]))
  })
})

describe('only the page', () => {
  it('hides the plot beside it, and Escape brings it back', async () => {
    const { user } = await open('b1')
    await text(/^Scene 1/)
    await user.click(draft().getByRole('button', { name: 'Only the page' }))
    expect(draft().queryByRole('button', { name: 'The cold door' })).toBeNull()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(await draft().findByRole('button', { name: 'The cold door' })).toBeTruthy()
  })
})
