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

// (The reading views, the popup on words, the analysis and the Scratchpad that were tested here went with the bookcase's tiles: the desk's Read is
// in desk/draft/DeskRead.test.tsx, its notes in desk/notes/NotesTab.test.tsx, and the removed texts in desk/project/ProjectTab.test.tsx.)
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
