import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DraftMark } from '../../../../../api/marksApi'
import type { ProjectNote } from '../../../../../api/notesApi'
import type { OutlineNode } from '../../../../../api/types'
import type { RevisionPass } from '../../../../../lib/revisionPasses'
import { __resetSettingsForTests } from '../../../../../settings/settingsStore'
import { draftBackend } from '../../../../../test/draftBackend'
import { outlineNode, plotNode, projectIndex, standInBackend } from '../../../../../test/workspaceBackend'
import type { RevisionFlag } from '../../schedule/scheduleApi'
import { useWriterWorkspace, type WriterWorkspace } from '../../useWriterWorkspace'
import { DraftsProvider } from '../../bookcase/draft/DraftsProvider'
import { AssignProvider } from '../../bookcase/plot/assignTool'
import NotesTab, { type NoteAt } from './NotesTab'

// The desk's Notes tab (D8) on the real workspace, with a stand-in for the server: every note in one list, the box to jot in, the filter, the passes
// and the placeholders.

const on = (node: OutlineNode, over: Partial<OutlineNode>): OutlineNode => ({ ...node, ...over })
const free = (id: string, parentId: string | null) => on(outlineNode(id, 'moment', parentId, '', -1), { freeDraft: true })
const OUTLINE = [
  outlineNode('b1', 'book', null, 'Low Water'),
  outlineNode('c1', 'chapter', 'b1', 'The ferry'), free('t1', 'c1'),
  on(outlineNode('c2', 'chapter', 'b1', 'The vault', 1), { plotlineIds: ['heist'] }), outlineNode('s1', 'scene', 'c2', 'The door'), outlineNode('s2', 'scene', 'c2', 'The way down', 1), free('f1', 's1'), free('f2', 's2'),
]
const TEXTS = { c1: { t1: 'The ferry came in. TK' }, c2: { f1: 'The door was brass. Mara knocked.', f2: 'They went down.' } }
const PLOT = [plotNode('main', 'category', null, 'Main plots'), plotNode('heist', 'plotline', 'main', 'The vault job'), plotNode('fire', 'plotline', 'main', 'A fire', { order: 1 })]
const flag = (n: number, over: Partial<RevisionFlag>): RevisionFlag =>
  ({ id: `n${n}`, scope: 'project', type: 'review', note: '', chapterId: null, momentId: null, start: 0, end: 0, snippet: '', stale: false, mergeWith: null, createdAt: `2026-01-0${n}T00:00:00Z`, resolvedAt: null, outcome: '', tree: null, nodeId: null, title: '', became: '', ...over })
const FLAGS = [
  flag(1, { scope: 'passage', type: 'expand', chapterId: 'c2', momentId: 'f1', start: 4, end: 8, snippet: 'door', note: 'More of the door.' }),
  flag(2, { scope: 'node', tree: 'plot', nodeId: 'heist', type: 'change', note: 'Too easy for them.' }),
  flag(3, { scope: 'node', tree: 'outline', nodeId: 'c1', type: 'add', note: 'A storm on the crossing.' }),
  flag(4, { note: 'Is the ferry too early?' }),
]
const mark = (id: string, kind: DraftMark['kind'], chapterId: string, momentId: string, start: number, end: number, text = ''): DraftMark =>
  ({ id, kind, chapterId, momentId, start, end, text, value: 0, plotpointId: null, published: false, createdAt: '2026-01-05T00:00:00Z', resolvedAt: null, stale: false, snippet: (TEXTS as Record<string, Record<string, string>>)[chapterId][momentId].slice(start, end), pairId: null }) as DraftMark

let w: WriterWorkspace
const opened = vi.fn((_at: NoteAt) => {}), shown = vi.fn((_id: string) => {})
function Harness({ show }: { show: { tab: 'notes' | 'revisions'; id?: string; n: number } | null }) {
  w = useWriterWorkspace()
  if (!w.hasOpenProject) return null
  return <DraftsProvider w={w}><AssignProvider w={w}><div className="wr"><div className="bk"><NotesTab w={{ ...w, openChapter: shown }} onOpen={opened} show={show} /></div></div></AssignProvider></DraftsProvider>
}
async function open({ flags = FLAGS, marks = [] as DraftMark[], passes = [] as RevisionPass[], jottings = [] as ProjectNote[] } = {}) {
  const draft = draftBackend(TEXTS, marks, flags)
  const kept = { passes, puts: [] as RevisionPass[][] }
  const index = projectIndex('p1', 'Harbor')
  standInBackend({ p1: { index: { ...index, settings: { ...index.settings, outlineLevels: ['scene'] as never } }, outline: OUTLINE, plot: PLOT } }, (path, method, init) => {
    if (path.endsWith('/desk/passes')) { if (method === 'PUT') { kept.passes = (JSON.parse(String(init?.body)) as { passes: RevisionPass[] }).passes; kept.puts.push(kept.passes) } return kept.passes }
    if (path.endsWith('/notes')) return method === 'GET' ? { notes: jottings } : JSON.parse(String(init?.body))
    return draft.answer(path, method, init)
  })
  const view = render(<Harness show={null} />)
  await waitFor(() => expect(w.projects).toHaveLength(1))
  await act(async () => { await w.openProject('p1') })
  await screen.findByRole('textbox', { name: 'A new note' })
  if (flags.length) await waitFor(() => expect(cards().length).toBeGreaterThan(0))
  return { ...view, server: draft.server, kept, user: userEvent.setup() }
}
const cards = () => [...document.querySelectorAll<HTMLElement>('.dkNote')].map(el => el.dataset.note)
const card = (id: string) => within(document.querySelector<HTMLElement>(`.dkNote[data-note="${id}"]`)!)
const said = (id: string) => [...document.querySelectorAll(`.dkNote[data-note="${id}"] .dkNType, .dkNote[data-note="${id}"] .dkNPhase, .dkNote[data-note="${id}"] .bkWhere`)].map(el => el.textContent?.trim())
const item = (name: string | RegExp) => screen.findByRole('menuitemcheckbox', { name })
const flagOf = (server: { flags: RevisionFlag[] }, id: string) => server.flags.find(f => f.id === id)

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests(); opened.mockClear(); shown.mockClear() })

describe('every note, in one list', () => {
  it('has each note\u2019s flag type, its phase and where it is, newest first, and opens it there', async () => {
    const { user } = await open({ marks: [mark('m1', 'note', 'c2', 'f2', 0, 4, 'Who is they?')] })
    expect(cards()).toEqual(['m1', 'n4', 'n3', 'n2', 'n1'])
    expect(said('n4')).toEqual(['Review', 'Project', 'The whole project'])
    expect(said('n3')).toEqual(['Add', 'Outline', 'Chapter 1: The ferry'])
    expect(said('n2')).toEqual(['Change', 'Plot', 'The vault job'])
    expect(said('n1')).toEqual(['Expand', 'Draft', 'Chapter 2, scene 1: The door'])
    // A note of the bookcase on words is a Review on them.
    expect(said('m1')).toEqual(['Review', 'Draft', 'Chapter 2, scene 2: The way down'])
    expect(card('n1').getByText('door')).toBeTruthy()
    expect(card('n1').getByRole<HTMLTextAreaElement>('textbox').value).toBe('More of the door.')
    expect(screen.getByText('Notes').textContent).toBe('Notes 5')
    // Where it is opens it: the words, the plot's node, the outline's.
    await user.click(card('n1').getByRole('button', { name: 'Chapter 2, scene 1: The door' }))
    expect(opened).toHaveBeenLastCalledWith(expect.objectContaining({ phase: 'draft', words: { chapterId: 'c2', momentId: 'f1', start: 4, end: 8 } }))
    await user.click(card('n2').getByRole('button', { name: 'The vault job' }))
    expect(opened).toHaveBeenLastCalledWith(expect.objectContaining({ phase: 'plot', plotId: 'heist' }))
    await user.click(card('n3').getByRole('button', { name: 'Chapter 1: The ferry' }))
    expect(opened).toHaveBeenLastCalledWith(expect.objectContaining({ phase: 'outline', outlineId: 'c1' }))
    // A note on the project is nowhere to go to.
    expect(card('n4').getByRole('button', { name: 'The whole project' })).toBeDisabled()
  })

  it('changes a note\u2019s flag type and its message, resolves it and reopens it', async () => {
    const { server, user } = await open()
    // The message is kept when its box is left.
    const box = card('n1').getByRole('textbox')
    await user.clear(box)
    await user.type(box, 'Say it in a line.')
    expect(flagOf(server, 'n1')?.note).toBe('More of the door.')
    fireEvent.blur(box)
    await waitFor(() => expect(flagOf(server, 'n1')?.note).toBe('Say it in a line.'))
    await user.click(card('n1').getByRole('button', { name: 'Expand: the flag type of this note on Chapter 2, scene 1: The door' }))
    await user.click(await item('Simplify'))
    await waitFor(() => expect(flagOf(server, 'n1')?.type).toBe('simplify'))
    await waitFor(() => expect(said('n1')[0]).toBe('Simplify'))
    // Resolved, it leaves the list; it is under Resolved, to reopen.
    await user.click(card('n1').getByRole('button', { name: 'Resolve: Say it in a line.' }))
    await waitFor(() => expect(cards()).toEqual(['n4', 'n3', 'n2']))
    expect(flagOf(server, 'n1')?.resolvedAt).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Resolved' }))
    expect(cards()).toEqual(['n1'])
    await user.click(card('n1').getByRole('button', { name: 'Reopen: Say it in a line.' }))
    await waitFor(() => expect(cards()).toEqual([]))
    expect(screen.getByText('Nothing is resolved yet.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Resolved' }))
    expect(cards()).toEqual(['n4', 'n3', 'n2', 'n1'])
  })

  it('deletes a note, with a way to put it back', async () => {
    const { server, user } = await open()
    await user.click(card('n3').getByRole('button', { name: 'Delete: A storm on the crossing.' }))
    await waitFor(() => expect(server.flags.map(f => f.id)).toEqual(['n1', 'n2', 'n4']))
    expect(screen.getByRole('status').textContent).toContain('Deleted the note on chapter 1: the ferry.')
    await user.click(screen.getByRole('button', { name: 'Put it back' }))
    await waitFor(() => expect(server.flags).toHaveLength(4))
    expect(server.flags[3]).toMatchObject({ scope: 'node', tree: 'outline', nodeId: 'c1', type: 'add', note: 'A storm on the crossing.' })
  })
})

describe('a note jotted on the project', () => {
  it('is kept at Enter as a Review on the whole project', async () => {
    const { server, user } = await open({ flags: [] })
    expect(screen.getByText(/^No notes yet\./)).toBeTruthy()
    await user.type(screen.getByRole('textbox', { name: 'A new note' }), 'Does the inn need a second door?{Enter}')
    await waitFor(() => expect(server.flags).toHaveLength(1))
    expect(server.flags[0]).toMatchObject({ scope: 'project', type: 'review', note: 'Does the inn need a second door?' })
    await waitFor(() => expect(cards()).toEqual(['flag-1']))
    expect(said('flag-1')).toEqual(['Review', 'Project', 'The whole project'])
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'A new note' }).value).toBe('')
  })

  it('is made into something else, and kept with what it became', async () => {
    const { server, user } = await open()
    await user.click(card('n4').getByRole('button', { name: /^Make this note into something else/ }))
    const form = within(screen.getByRole('form', { name: /^Make Is the ferry too early\? into something else/ }))
    // (Nothing is chosen in the Outline: there is no node to put a note on.)
    expect(form.queryByRole('button', { name: 'Note on a node' })).toBeNull()
    await user.click(form.getByRole('button', { name: 'Outline node' }))
    await user.selectOptions(form.getByRole('combobox', { name: 'Where in the outline' }), 'c2:scene')
    await user.click(form.getByRole('checkbox', { name: 'Keep the note too' }))
    await user.click(form.getByRole('button', { name: 'Make it' }))
    expect(w.outlineNodes.find(n => n.title === 'Is the ferry too early?')).toMatchObject({ kind: 'scene', parentId: 'c2' })
    await waitFor(() => expect(flagOf(server, 'n4')?.became).toBe('Scene of Chapter 2: The vault'))
    await waitFor(() => expect(card('n4').getByText('Became: Scene of Chapter 2: The vault')).toBeTruthy())
  })

  it('shows a jotting of the Scratchpad as a note on the project too', async () => {
    await open({ flags: [], jottings: [{ id: 'j1', title: 'check the tax per bushel', body: '', order: 0, createdAt: '2026-01-01T00:00:00Z', updatedAt: '', became: '' }] })
    await waitFor(() => expect(cards()).toEqual(['j1']))
    expect(said('j1')).toEqual(['Review', 'Project', 'The whole project'])
    expect(card('j1').getByRole<HTMLTextAreaElement>('textbox').value).toBe('check the tax per bushel')
  })
})

describe('which notes show', () => {
  it('is narrowed by phase, by flag type, and by place', async () => {
    const { user } = await open()
    const phase = within(screen.getByRole('group', { name: 'Phase' }))
    await user.click(phase.getByRole('button', { name: 'Draft' }))
    expect(cards()).toEqual(['n1'])
    await user.click(phase.getByRole('button', { name: 'Plot' }))
    expect(cards()).toEqual(['n2', 'n1'])
    expect(screen.getByText('Notes').textContent).toBe('Notes 2 of 4')
    await user.click(phase.getByRole('button', { name: 'All' }))
    expect(cards()).toHaveLength(4)
    // Flag types: several can be ticked.
    await user.click(screen.getByRole('button', { name: 'Flag types' }))
    await user.click(await item('Add'))
    expect(cards()).toEqual(['n3'])
    await user.click(await item('Review'))
    expect(cards()).toEqual(['n4', 'n3'])
    expect(screen.getByRole('button', { name: 'Flag types' }).textContent).toContain('Add and Review')
    await user.click(await item('Every type'))
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(cards()).toHaveLength(4)
    // Where: in what the Outline has chosen, or about a plotline (on it, and where it matters).
    const where = screen.getByRole('combobox', { name: 'Where' })
    expect(within(where).getAllByRole('option').map(o => o.textContent)).toEqual(['Everywhere', 'A fire', 'The vault job'])
    act(() => w.pickOutline('c1'))
    await user.selectOptions(where, 'here')
    expect(within(where).getByRole('option', { name: 'In Chapter 1: The ferry' })).toBeTruthy()
    expect(cards()).toEqual(['n3'])
    await user.selectOptions(where, 'plot:heist')
    expect(cards()).toEqual(['n2', 'n1'])
    await user.selectOptions(where, 'plot:fire')
    expect(cards()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Show every note' }))
    expect(cards()).toHaveLength(4)
  })
})

describe('a pass', () => {
  it('is the filter as it is, with a name, and a done mark for each scene', async () => {
    const { kept, user } = await open()
    await user.click(within(screen.getByRole('group', { name: 'Phase' })).getByRole('button', { name: 'Draft' }))
    await user.click(screen.getByRole('button', { name: 'A new pass' }))
    const form = within(screen.getByRole('form', { name: 'A new pass' }))
    expect(form.getByText(/through Draft \u00b7 every flag type/)).toBeTruthy()
    await user.type(form.getByRole('textbox', { name: 'The pass\u2019s name' }), 'Voice{Enter}')
    await waitFor(() => expect(kept.passes).toHaveLength(1))
    expect(kept.passes[0]).toMatchObject({ name: 'Voice', phases: ['draft'], kinds: [], plotIds: [], doneIds: [], end: null, goals: [] })
    // It is chosen: its scenes are under it, the lowest level in use of each chapter.
    const pass = within(screen.getByRole('region', { name: 'The pass Voice' }))
    expect(screen.getByRole('button', { name: 'Voice: 0 of 3 scenes done' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(pass.getByRole('list', { name: 'Scenes of the pass' })).getAllByRole('listitem').map(li => li.textContent)).toEqual(['Chapter 1: The ferry', 'Chapter 2, scene 1: The door', 'Chapter 2, scene 2: The way down'])
    await user.click(pass.getByRole('checkbox', { name: 'Done in this pass: Chapter 2, scene 1: The door' }))
    await waitFor(() => expect(kept.passes[0].doneIds).toEqual(['s1']))
    expect(screen.getByRole('button', { name: 'Voice: 1 of 3 scenes done' })).toBeTruthy()
    expect(pass.getByText(/Scenes: 1 of 3 done/)).toBeTruthy()
    // A scene's name shows it in the Draft.
    await user.click(pass.getByRole('button', { name: 'Chapter 2, scene 2: The way down' }))
    expect(shown).toHaveBeenLastCalledWith('s2')
    // The filter is the pass's own: narrowed while it is chosen, the pass keeps it. About a plotline, it goes through that plotline's scenes.
    await user.selectOptions(screen.getByRole('combobox', { name: 'Where' }), 'plot:heist')
    await waitFor(() => expect(kept.passes[0]).toMatchObject({ phases: ['draft'], plotIds: ['heist'], doneIds: ['s1'] }))
    expect(screen.getByRole('button', { name: 'Voice: 1 of 2 scenes done' })).toBeTruthy()
    // Renamed in place; put away and chosen again, its filter comes back.
    fireEvent.change(pass.getByRole('textbox', { name: 'The name of this pass' }), { target: { value: 'Mara\u2019s voice' } })
    await waitFor(() => expect(kept.passes[0].name).toBe('Mara\u2019s voice'))
    await user.click(screen.getByRole('button', { name: /^Mara\u2019s voice: 1 of 2/ }))
    expect(screen.queryByRole('region', { name: /^The pass/ })).toBeNull()
    // (The filter stays as it was left; widened now, the pass is not changed by it.)
    await user.click(within(screen.getByRole('group', { name: 'Phase' })).getByRole('button', { name: 'All' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Where' }), '')
    expect(cards()).toHaveLength(4)
    expect(kept.passes[0]).toMatchObject({ phases: ['draft'], plotIds: ['heist'] })
    await user.click(screen.getByRole('button', { name: /^Mara\u2019s voice: 1 of 2/ }))
    expect(cards()).toEqual(['n1'])
  })

  it('is deleted with a way back, its notes staying', async () => {
    const voice: RevisionPass = { id: 'pass_1', name: 'Voice', start: '2026-12-26', end: null, kinds: ['change'], goals: [], phases: [], plotIds: [], doneIds: ['s1'] }
    const { kept, user } = await open({ passes: [voice] })
    await user.click(await screen.findByRole('button', { name: 'Voice: 1 of 3 scenes done' }))
    expect(cards()).toEqual(['n2'])
    await user.click(screen.getByRole('button', { name: 'Delete the pass Voice' }))
    await waitFor(() => expect(kept.passes).toEqual([]))
    expect(cards()).toEqual(['n2'])
    await user.click(screen.getByRole('button', { name: 'Put it back' }))
    await waitFor(() => expect(kept.passes.map(p => p.id)).toEqual(['pass_1']))
  })
})

describe('the placeholders', () => {
  it('are listed with their words and where they are, gone to at a press, and ticked off when filled', async () => {
    const { server, user } = await open({ marks: [mark('tk', 'placeholder', 'c1', 't1', 19, 21), mark('up', 'setup', 'c2', 'f1', 0, 19)] })
    const list = within(await screen.findByRole('list', { name: 'Placeholders to fill' }))
    expect(list.getAllByRole('listitem').map(li => li.textContent)).toEqual(['TKChapter 1: The ferry'])
    await user.click(list.getByRole('button', { name: /^TK/ }))
    expect(opened).toHaveBeenLastCalledWith(expect.objectContaining({ phase: 'draft', words: { chapterId: 'c1', momentId: 't1', start: 19, end: 21 } }))
    await user.click(list.getByRole('button', { name: 'Filled: TK, in Chapter 1: The ferry' }))
    await waitFor(() => expect(server.marks.map(m => m.id)).toEqual(['up']))
    await waitFor(() => expect(screen.getByText(/^No placeholders\./)).toBeTruthy())
    // The heading folds.
    await user.click(screen.getByRole('button', { name: 'To fill' }))
    expect(screen.queryByText(/^No placeholders\./)).toBeNull()
  })
})

describe('a note asked for from elsewhere', () => {
  it('comes into the list with nothing narrowing it', async () => {
    const { rerender, user } = await open()
    await user.click(within(screen.getByRole('group', { name: 'Phase' })).getByRole('button', { name: 'Plot' }))
    expect(cards()).toEqual(['n2'])
    rerender(<Harness show={{ tab: 'revisions', id: 'n3', n: 1 }} />)
    await waitFor(() => expect(cards()).toHaveLength(4))
  })
})
