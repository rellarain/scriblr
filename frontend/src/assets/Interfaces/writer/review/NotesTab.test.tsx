import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { mockFetchBy } from '../../../../test/mockFetch'
import { getKv } from '../../../../settings/settingsStore'
import { outlineNode, plotNode } from '../plotTestWorkspace'
import { reviewPickKey, takePendingPassage } from './reviewNav'
import { NotesTab } from './NotesTab'

// A Review "revisions/notes" tab (the four consoles, R8): one kind's flags under the level picked, open first then resolved, each edited, resolved,
// reopened, deleted or opened where it is.

const OUTLINE = [
  outlineNode('b', 'book', null, { title: 'Orchard' }),
  outlineNode('c1', 'chapter', 'b', { title: 'Keeper' }),
  outlineNode('sc', 'scene', 'c1', { title: 'Gate' }),
  outlineNode('m', 'moment', 'sc', { title: 'Runs' }),
]
const PLOT = [plotNode('pl', 'plotline', null, { title: 'Wren' })]
const flag = (id: string, over: Record<string, unknown>) => ({
  id, scope: 'node', type: 'review', note: '', chapterId: null, momentId: null, start: 0, end: 0, snippet: '', stale: false, mergeWith: null,
  createdAt: '2026-12-01T00:00:00Z', resolvedAt: null, outcome: '', tree: 'outline', nodeId: 'sc', ...over,
})

let calls: Array<{ url: string; method: string; body: unknown }> = []
let flags: Array<Record<string, unknown>> = []
beforeEach(() => {
  calls = []
  flags = [
    flag('open', { note: 'Too quiet' }),
    flag('done', { type: 'expand', resolvedAt: '2026-12-03T00:00:00Z', outcome: 'Added the storm' }),
    flag('passage', { scope: 'passage', tree: null, nodeId: null, chapterId: 'c1', momentId: 'm', start: 0, end: 4, snippet: 'Wren' }),
    flag('project', { scope: 'project', tree: null, nodeId: null, note: 'Title?' }),
  ]
  mockFetchBy((url, init) => {
    const method = init?.method ?? 'GET'
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    if (method !== 'GET') calls.push({ url, method, body })
    const id = url.split('/revision-flags/')[1]?.split('/')[0]
    const found = flags.find(f => f.id === id)
    if (url.endsWith('/resolve')) return { ...found, resolvedAt: '2026-12-10T00:00:00Z', outcome: body.outcome }
    if (url.endsWith('/reopen')) return { ...found, resolvedAt: null, outcome: '' }
    if (method === 'PATCH') return { ...found, ...body }
    if (method === 'DELETE') return null
    if (method === 'POST') return flag('new', { ...body, tree: null, nodeId: null })
    return flags
  })
})

function setup(kind: Parameters<typeof NotesTab>[0]['kind'], under: Parameters<typeof NotesTab>[0]['under'], over = {}) {
  const w = makeWorkspace({
    activeProjectId: 'p1', outlineNodes: OUTLINE, plotNodeById: new Map(PLOT.map(n => [n.id, n])), focusPlotNode: vi.fn(), selectChapter: vi.fn(), openBook: vi.fn(), ...over,
  })
  render(<NotesTab w={w} kind={kind} under={under} />)
  return { w, user: userEvent.setup() }
}
const list = (name: string) => screen.getByRole('list', { name })

describe('a revisions/notes tab', () => {
  it('lists the kind’s flags under the level, open first and then the resolved with what was done', async () => {
    setup('scene', { kind: 'chapter', id: 'c1' })
    await waitFor(() => expect(screen.getByText('Open · 1')).toBeTruthy())
    expect(within(list('Open')).getByText('Scene · Gate')).toBeTruthy()
    expect(within(list('Open')).getByText('Orchard › Keeper')).toBeTruthy()
    expect(within(list('Open')).getByRole('textbox', { name: 'Note on Scene · Gate' })).toHaveProperty('value', 'Too quiet')
    expect(screen.getByText('Resolved · 1')).toBeTruthy()
    expect(within(list('Resolved')).getByText('Expand done: Added the storm')).toBeTruthy()
  })

  it('says when there is none', async () => {
    setup('act', { kind: 'chapter', id: 'c1' })
    await waitFor(() => expect(screen.getByText(/No flags on this chapter’s acts yet/)).toBeTruthy())
  })

  it('edits the kind and the note, resolves with what was done, reopens and deletes (asked first)', async () => {
    const { user } = setup('scene', { kind: 'chapter', id: 'c1' })
    await waitFor(() => expect(screen.getByText('Open · 1')).toBeTruthy())
    await user.selectOptions(within(list('Open')).getByRole('combobox', { name: 'Kind of flag on Scene · Gate' }), 'change')
    const note = within(list('Open')).getByRole('textbox', { name: 'Note on Scene · Gate' })
    await user.clear(note)
    await user.type(note, 'Louder')
    await user.tab()
    await user.click(within(list('Open')).getByRole('button', { name: 'Resolve the flag on Scene · Gate' }))
    await user.type(screen.getByRole('textbox', { name: 'What was done' }), 'Thunder{Enter}')
    await user.click(within(list('Resolved')).getAllByRole('button', { name: 'Reopen the flag on Scene · Gate' })[0])
    await user.click(within(screen.getAllByRole('list')[0]).getAllByRole('button', { name: 'Delete the flag on Scene · Gate?' })[0])
    await user.click(screen.getAllByRole('button', { name: 'Delete the flag on Scene · Gate' })[0])
    await waitFor(() => expect(calls.some(c => c.method === 'DELETE')).toBe(true))
    expect(calls.map(c => [c.method, c.url.replace(/.*revision-flags/, ''), c.body])).toEqual([
      ['PATCH', '/open', { type: 'change' }],
      ['PATCH', '/open', { note: 'Louder' }],
      ['POST', '/open/resolve', { outcome: 'Thunder' }],
      ['POST', expect.stringMatching(/reopen$/), undefined],
      ['DELETE', expect.any(String), undefined],
    ])
  })

  it('opens an outline flag in the Outline, and a draft flag in its chapter’s formatted copy', async () => {
    const { w, user } = setup('scene', { kind: 'chapter', id: 'c1' })
    await waitFor(() => expect(screen.getByText('Open · 1')).toBeTruthy())
    await user.click(within(list('Open')).getByRole('button', { name: 'Open Scene · Gate' }))
    expect(w.selectChapter).toHaveBeenCalledWith('c1')
  })

  it('a draft flag opens its passage in the chapter’s formatted copy', async () => {
    const { user } = setup('draft', { kind: 'chapter', id: 'c1' })
    await waitFor(() => expect(screen.getByText('Open · 1')).toBeTruthy())
    await user.click(within(list('Open')).getByRole('button', { name: 'Open “Wren”' }))
    expect(getKv(reviewPickKey('p1'))).toEqual({ kind: 'chapter', id: 'c1' })
    expect(takePendingPassage('c1')).toEqual({ chapterId: 'c1', momentId: 'm', start: 0, end: 4 })
  })

  it('the project’s tab flags the project as a whole, and its flags have nowhere to open', async () => {
    const { user } = setup('project', { kind: 'project' })
    await waitFor(() => expect(screen.getByText('Open · 1')).toBeTruthy())
    expect(within(list('Open')).queryByRole('button', { name: /^Open / })).toBeNull()
    const form = screen.getByRole('group', { name: 'Flag the project' })
    await user.selectOptions(within(form).getByRole('combobox', { name: 'Kind of flag' }), 'add')
    await user.type(within(form).getByRole('textbox', { name: 'Note on the project' }), 'An epilogue')
    await user.click(within(form).getByRole('button', { name: 'Flag the project' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0].body).toEqual({ scope: 'project', type: 'add', note: 'An epilogue' })
  })
})
