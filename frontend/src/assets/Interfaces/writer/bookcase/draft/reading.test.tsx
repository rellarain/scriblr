import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DraftMark } from '../../../../../api/marksApi'
import type { OutlineNode } from '../../../../../api/types'
import { __resetSettingsForTests, setKv } from '../../../../../settings/settingsStore'
import { draftBackend } from '../../../../../test/draftBackend'
import { outlineNode, placing, plotNode, projectIndex, standInBackend } from '../../../../../test/workspaceBackend'
import { useWriterWorkspace, type WriterWorkspace } from '../../useWriterWorkspace'
import { planStore } from '../../schedule/planStore'
import { NO_BARS } from '../shelfBars'
import OpenShelf from '../OpenShelf'

vi.mock('../../../../../features', () => ({ V2_FEATURES: false, BOOKCASE: true }))

// Reading the draft, what is noted on it, the Scratchpad and the search, in the open shelf on the real workspace.

const on = (node: OutlineNode, over: Partial<OutlineNode>): OutlineNode => ({ ...node, ...over })
const free = (id: string, parentId: string | null) => on(outlineNode(id, 'moment', parentId, '', -1), { freeDraft: true })
const OUTLINE = [
  outlineNode('b1', 'book', null, 'Low Water'), outlineNode('c1', 'chapter', 'b1', 'The ferry'), free('t1', 'c1'),
  outlineNode('c2', 'chapter', 'b1', 'The vault', 1), outlineNode('s1', 'scene', 'c2', 'The door'), outlineNode('s2', 'scene', 'c2', 'The way down', 1), free('f1', 's1'), free('f2', 's2'),
]
const VAULT = 'The door was brass. It was cold.'
const TEXTS = { c1: { t1: 'The ferry came in. Wenna saw the lantern, the lantern, the lantern.' }, c2: { f1: VAULT, f2: 'They went down.' } }
const PLOT = [
  plotNode('main', 'category', null, 'Main plots'), plotNode('heist', 'plotline', 'main', 'The vault job', { customFieldDefs: [{ id: 'f', name: 'Beats' }] }), plotNode('wenna', 'plotline', 'main', 'Wenna', { order: 1 }),
  plotNode('p1', 'plotpoint', 'heist', 'The cold door', { fieldId: 'f', placements: [placing('s1', 'front')] }),
]
const mark = (over: Partial<DraftMark>): DraftMark => ({ id: 'k1', kind: 'note', chapterId: 'c2', momentId: 'f1', start: 0, end: 19, snippet: 'The door was brass.', stale: false, text: 'Whose door?', value: 0, plotpointId: null, published: true, createdAt: '2026-12-01', resolvedAt: null, ...over })
const MARKS = [mark({}), mark({ id: 'k2', kind: 'footnote', start: 20, end: 32, snippet: 'It was cold.', text: 'Minus ten.' }), mark({ id: 'k3', kind: 'footnote', momentId: 'f2', start: 0, end: 15, text: 'By the rope.' }), mark({ id: 'k4', kind: 'reaction', value: -2, text: '' })]
const NOTES = [{ id: 'n1', title: 'The dog has a name', body: 'Bell.', order: 0, createdAt: '', updatedAt: '', became: '' }]

let w: WriterWorkspace
function Harness() {
  w = useWriterWorkspace()
  return w.hasOpenProject ? <OpenShelf w={w} width={1300} height={800} pen="" bars={NO_BARS} onClose={() => {}} onQuiet={() => {}} /> : null
}
async function open(picked: string | null, { marks = MARKS, scrap = [] as unknown[], texts = TEXTS as Record<string, Record<string, string>> } = {}) {
  const index = projectIndex('p1', 'Harbor'), draft = draftBackend(texts, marks)
  let notes = NOTES
  const flags: unknown[] = []
  standInBackend({ p1: { index: { ...index, settings: { ...index.settings, outlineLevels: ['scene'] as never } }, outline: OUTLINE, plot: PLOT } }, (path, method, init) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    if (path.endsWith('/notes')) { if (method === 'PUT') notes = body.notes; return { notes } }
    if (path.endsWith('/scrap')) return { entries: scrap }
    if (path.includes('/scrap/') && method === 'DELETE') { scrap.length = 0; return null }
    if (path.endsWith('/revision-flags') && method === 'POST') { const made = { id: `flag-${flags.length + 1}`, stale: false, snippet: '', resolvedAt: null, outcome: '', createdAt: '2026-12-02', chapterId: null, momentId: null, start: 0, end: 0, tree: null, nodeId: null, mergeWith: null, ...body }; flags.push(made); return made }
    if (path.includes('/revision-flags')) return flags
    return draft.answer(path, method, init)
  })
  render(<Harness />)
  await waitFor(() => expect(w.projects).toHaveLength(1))
  await act(async () => { await w.openProject('p1') })
  act(() => w.pickOutline(picked))
  await waitFor(() => expect(document.querySelector('.bkDraft')).toBeTruthy())
  return { server: draft.server, flags, notes: () => notes, user: userEvent.setup() }
}
const draft = () => within(document.querySelector<HTMLElement>('.bkDraft')!)
const scratch = () => within(document.querySelector<HTMLElement>('.bkScratch')!)
const reading = async (user: ReturnType<typeof userEvent.setup>, how = 'Book page') => { await user.click(draft().getByRole('button', { name: how })); return draft().findByRole('document') }

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests() })
afterEach(() => { vi.unstubAllGlobals(); planStore.flush() })

describe('reading the draft', () => {
  it('shows the page with its footnotes numbered through the chapter, its notes and its reactions', async () => {
    const { user } = await open('c2')
    const page = await reading(user)
    await waitFor(() => expect(page.textContent).toContain('The door was brass.'))
    expect([...page.querySelectorAll('.bkProse .bkFootMark')].map(e => e.textContent)).toEqual(['1', '2'])
    expect([...page.querySelectorAll('.bkFeet p')].map(e => e.textContent)).toEqual(['1 Minus ten.', '2 By the rope.'])
    expect(page.querySelector('.bkReadNote')!.textContent).toContain('Whose door?')
    expect(within(page).getByRole('img', { name: 'Disliked, 2 of 3' })).toBeTruthy()
    // It is not written in here, and the plot is not beside it.
    expect(draft().queryByRole('textbox', { name: /draft$/ })).toBeNull()
  })

  it('is gone through by the keys, and Enter opens the notes on a sentence', async () => {
    const { user } = await open('c2')
    const page = await reading(user, 'Manuscript')
    await waitFor(() => expect(page.textContent).toContain('It was cold.'))
    page.focus()
    fireEvent.keyDown(page, { key: 'ArrowDown' })
    fireEvent.keyDown(page, { key: 'ArrowDown' })
    expect(page.querySelector('.bkHere')!.textContent).toContain('It was cold.')
    fireEvent.keyDown(page, { key: 'Enter' })
    const pop = within(await screen.findByRole('dialog', { name: 'Notes on these words' }))
    expect(pop.getByText(/Minus ten/)).toBeTruthy()
  })

  it('reads aloud a sentence at a time, from where it was stopped', async () => {
    const said: string[] = []
    let now: { onend?: () => void } | null = null
    vi.stubGlobal('SpeechSynthesisUtterance', class { text: string; rate = 1; lang = ''; onend?: () => void; constructor(text: string) { this.text = text } })
    vi.stubGlobal('speechSynthesis', { cancel: () => { now = null }, speak: (u: { text: string; onend?: () => void }) => { said.push(u.text); now = u } })
    const { user } = await open('c2')
    const page = await reading(user, 'Read aloud')
    await waitFor(() => expect(page.textContent).toContain('The door was brass.'))
    await user.click(draft().getByRole('button', { name: 'Read from the start' }))
    act(() => now!.onend!())
    expect(page.querySelector('.bkSpoken')!.textContent).toContain('It was cold.')
    await user.click(draft().getByRole('button', { name: 'Pause' }))
    await user.click(draft().getByRole('button', { name: 'Go on' }))
    expect(said).toEqual(['The door was brass.', 'It was cold.', 'It was cold.'])
  })
})

describe('the popup on words', () => {
  it('adds a revision and a footnote to the sentence the caret is in, and they show in the Scratchpad', async () => {
    const { user, flags, server } = await open('c2', { marks: [] })
    await user.click(screen.getByRole('button', { name: 'Open Scratchpad' }))
    const one = await draft().findByRole('textbox', { name: /^Scene 1/ })
    one.focus()
    await user.click(draft().getByRole('button', { name: 'Notes on these words' }))
    const pop = () => within(screen.getByRole('dialog', { name: 'Notes on these words' }))
    expect(pop().getByText('The door was brass.')).toBeTruthy()
    await user.click(pop().getByRole('button', { name: 'Simplify' }))
    await user.type(pop().getByRole('textbox', { name: 'Simplify' }), 'Plainer')
    await user.click(pop().getByRole('button', { name: 'Add revision' }))
    await waitFor(() => expect(flags).toHaveLength(1))
    expect(flags[0]).toMatchObject({ scope: 'passage', type: 'simplify', note: 'Plainer', chapterId: 'c2', momentId: 'f1', start: 0, end: 19 })
    await user.click(scratch().getByRole('button', { name: /^Revisions/ }))
    expect(scratch().getByText('Plainer')).toBeTruthy()
    // Pinning from the popup, too.
    one.focus()
    await user.click(draft().getByRole('button', { name: 'Notes on these words' }))
    await user.selectOptions(pop().getByRole('combobox', { name: 'Pin a plotpoint here' }), 'p1')
    await waitFor(() => expect(server.marks.map(m => [m.kind, m.plotpointId])).toEqual([['pin', 'p1']]))
  })
})

describe('the analysis', () => {
  it('counts what is there when asked, marks it on the page, and suggests plotlines', async () => {
    const { user } = await open('c1')
    await draft().findByRole('textbox', { name: /^Chapter 1/ })
    await user.click(draft().getByRole('button', { name: 'Read this text over' }))
    const part = within(draft().getByRole('region', { name: 'Analysis' }))
    await user.click(part.getByRole('button', { name: /^lantern/ }))
    await waitFor(() => expect(document.querySelectorAll('.bkFound')).toHaveLength(3))
    // (Wenna is a plotline: a name, not a repeated word. It may belong here.)
    await user.click(part.getByRole('button', { name: 'Make Wenna relevant here' }))
    expect(w.outlineNodes.find(n => n.id === 'c1')!.plotlineIds).toEqual(['wenna'])
    expect(part.queryByRole('button', { name: 'Make Wenna relevant here' })).toBeNull()
  })
})

describe('the Scratchpad', () => {
  it('keeps notes, and makes one into text of the draft', async () => {
    const { user, server, notes } = await open('c2')
    await user.click(screen.getByRole('button', { name: 'Open Scratchpad' }))
    await scratch().findByDisplayValue('The dog has a name')
    await user.type(scratch().getByRole('textbox', { name: 'New note' }), 'Ask about brass{Enter}')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(notes().map(n => n.title)).toEqual(['Ask about brass', 'The dog has a name']))
    await user.click(scratch().getByRole('button', { name: 'Make The dog has a name into something else' }))
    await user.click(scratch().getByRole('button', { name: 'Draft text' }))
    await user.selectOptions(scratch().getByRole('combobox', { name: 'At the end of which text' }), 's2')
    await user.click(scratch().getByRole('button', { name: 'Make it' }))
    await waitFor(() => expect(scratch().queryByDisplayValue('The dog has a name')).toBeNull())
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(server.texts.c2.f2).toBe('They went down.\n\nThe dog has a name Bell.'))
  })

  it('makes a note into a plotpoint, and keeps it when not all of it fits', async () => {
    const { user } = await open('c2')
    await user.click(screen.getByRole('button', { name: 'Open Scratchpad' }))
    const long = 'Bell. '.repeat(60)
    fireEvent.change(await scratch().findByRole('textbox', { name: 'The dog has a name: its words' }), { target: { value: long } })
    await user.click(scratch().getByRole('button', { name: /^Make The dog/ }))
    await user.click(scratch().getByRole('button', { name: 'Plotpoint' }))
    await user.selectOptions(scratch().getByRole('combobox', { name: 'Which field of the plot' }), 'heist:f')
    expect(scratch().getByRole('checkbox', { name: 'The note stays: not all of it fits there' })).toBeTruthy()
    await user.click(scratch().getByRole('button', { name: 'Make it' }))
    expect(w.plotNodes.find(n => n.title === 'The dog has a name')?.parentId).toBe('heist')
    expect(scratch().getByText(/^Became: A plotpoint/)).toBeTruthy()
  })

  it('opens a revision in its place, and resolves it', async () => {
    const { user } = await open('c1')
    await user.click(screen.getByRole('button', { name: 'Open Scratchpad' }))
    await user.click(await scratch().findByRole('button', { name: /^Revisions 1/ }))
    await user.click(scratch().getByRole('button', { name: /^Chapter 2, scene 1/ }))
    expect(w.pickedId).toBe('s1')
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Scene 1: The door, draft'))
  })

  it('puts a removed text at the end of another', async () => {
    const { user, server } = await open('c2', { texts: { ...TEXTS, c2: { ...TEXTS.c2, gone: 'Cut away.' } }, scrap: [{ momentId: 'gone', title: 'Old scene', orphanedAt: '2026-12-01', lastChapterId: 'c2', lastChapterTitle: 'The vault', lastBookTitle: null }] })
    await user.click(screen.getByRole('button', { name: 'Open Scratchpad' }))
    await user.click(await scratch().findByRole('button', { name: 'Removed 1' }))
    expect(scratch().getByText('Cut away.')).toBeTruthy()
    await user.selectOptions(scratch().getByRole('combobox', { name: 'Put Old scene at the end of' }), 's1')
    await waitFor(() => expect(server.texts.c2).toEqual({ f1: `${VAULT}\n\nCut away.`, f2: 'They went down.' }))
  })

  it('offers the notes of the old Scratchpad', async () => {
    const { user } = await open('c2')
    act(() => setKv('scriblr.writer.scratchpad', [{ id: 'o', title: 'Old one', body: '' }]))
    await user.click(screen.getByRole('button', { name: 'Open Scratchpad' }))
    await user.click(await scratch().findByRole('button', { name: 'Bring them in here' }))
    expect(scratch().getByDisplayValue('Old one')).toBeTruthy()
    expect(scratch().queryByRole('button', { name: 'Bring them in here' })).toBeNull()
  })
})

describe('the search', () => {
  it('looks through the plot, the outline, the draft and the notes, and opens what it found', async () => {
    const { user } = await open('c1')
    await user.click(screen.getByRole('button', { name: 'Search the project' }))
    const box = () => within(screen.getByRole('dialog', { name: 'Search the project' }))
    await user.type(box().getByRole('textbox'), 'door')
    const groups = () => box().getAllByRole('region').map(r => `${r.getAttribute('aria-label')}: ${[...r.querySelectorAll('.bkResult b')].map(b => b.textContent).join(' | ')}`)
    await waitFor(() => expect(groups()).toEqual(['Plot: The cold door', 'Outline: The door', `Draft: ${VAULT}`, 'Notes and revisions: Whose door?']))
    await user.click(box().getByRole('button', { name: /^The door was brass/ }))
    expect(w.pickedId).toBe('s1')
    expect(screen.queryByRole('dialog', { name: 'Search the project' })).toBeNull()
  })
})
