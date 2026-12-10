import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { outlineNode, plotNode } from '../plotTestWorkspace'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { mockFetchBy } from '../../../../test/mockFetch'
import type { Dictionary } from '../../../../api/dictionaryApi'
import type { PlotNode } from '../../../../api/types'
import type { useChapterDraft } from '../useChapterDraft'
import type { usePublications } from '../usePublications'
import { reviewPassage } from '../review/reviewNav'
import { PreviewPane } from './PreviewPane'

// The formatted copy's flag pane (the four consoles, R8): a click on a sentence opens it; clicks on a word of that sentence choose the word, its
// phrase, its clause, the sentence; it flags the chosen text, the plot linked there or the outline holding it.

const book = outlineNode('b1', 'book', null, { title: 'Orchard' })
const chapter = outlineNode('c1', 'chapter', 'b1', { title: 'Crossing', plotlineIds: ['pl1'] })
const OUTLINE = [
  book, chapter, outlineNode('s1', 'scene', 'c1', { title: 'The gate' }),
  outlineNode('m1', 'moment', 's1', { title: 'She runs' }), outlineNode('m2', 'moment', 's1', { title: 'The road', order: 1 }),
]
const PLOT: PlotNode[] = [
  plotNode('cat', 'category', null, { title: 'People' }),
  plotNode('pl1', 'plotline', 'cat', { title: 'Wren' }),
  plotNode('pp1', 'plotpoint', 'pl1', { title: 'Coins found', placements: [{ id: 'x1', targetId: 'm1', paragraphIndex: 0, sentenceIndex: 0, awareness: null }] }),
  plotNode('pp2', 'plotpoint', 'pl1', { title: 'The letter', order: 1, placements: [{ id: 'x2', targetId: 'm1', paragraphIndex: 0, sentenceIndex: 1, awareness: null }] }),
  plotNode('pp3', 'plotpoint', 'pl1', { title: 'Lantern', order: 2, placements: [{ id: 'x3', targetId: 's1', paragraphIndex: null, awareness: null }] }),
]
const BODIES = { m1: 'She had coins, and a letter. They were enough.', m2: 'The road was long.' }
const DICTIONARY: Dictionary = {
  schemaVersion: 1, updatedAt: null,
  parts: [{ id: 'pronoun', name: 'pronoun' }, { id: 'verb', name: 'verb' }, { id: 'noun', name: 'noun' }, { id: 'article', name: 'article' }, { id: 'conj', name: 'conjunction' }],
  words: { she: ['pronoun'], had: ['verb'], coins: ['noun'], and: ['conj'], a: ['article'], letter: ['noun'] },
  phrases: [{ id: 'np', name: 'Noun phrase', position: 'any', slots: [{ parts: ['article'], repeat: 'optional' }, { parts: ['noun'], repeat: 'one' }] }],
  clauses: { punctuation: [',', ';'], conjunctions: ['and'] },
}

const draft = { bodies: BODIES, status: 'idle', error: undefined } as unknown as ReturnType<typeof useChapterDraft>
const pubs = { publications: [], publishing: false, error: undefined, publish: async () => {} } as unknown as ReturnType<typeof usePublications>

let sent: Array<Record<string, unknown>> = []
let existing: Array<Record<string, unknown>> = []
beforeEach(() => {
  sent = []
  existing = []
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  mockFetchBy((url, init) => {
    if (url.includes('/dictionary')) return DICTIONARY
    if (url.includes('/revision-flags') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>
      sent.push(body)
      const other = body.mergeWith as { momentId: string; start: number; end: number } | undefined
      const mergeWith = other ? { ...other, snippet: BODIES[other.momentId as keyof typeof BODIES].slice(other.start, other.end), stale: false } : null
      return { id: `f${sent.length}`, note: '', snippet: '', stale: false, createdAt: '2026-12-10T00:00:00Z', resolvedAt: null, outcome: '', chapterId: null, momentId: null, start: 0, end: 0, ...body, mergeWith }
    }
    if (url.includes('/revision-flags')) return existing
    return { footnotes: [], flags: [] }
  })
})

function open(onComponent: (key: string) => void = () => {}) {
  const w = makeWorkspace({
    activeProjectId: 'p1', outlineNodes: OUTLINE, activeBookChapters: [chapter], plotNodes: PLOT, plotNodeById: new Map(PLOT.map(n => [n.id, n])),
  })
  render(<PreviewPane w={w} chapter={chapter} draft={draft} pubs={pubs} component="flag" onComponent={onComponent} />)
  return userEvent.setup()
}
const sentence = (key: string) => document.querySelector(`[data-sentence="${key}"]`) as HTMLElement
const chosen = (key: string) => [...sentence(key).querySelectorAll('.wrChosen')].map(e => e.textContent).join('')
const pane = () => screen.getByRole('complementary', { name: 'Flag what is chosen' })
const pressed = () => within(pane()).getByRole('group', { name: 'What a click chooses' }).querySelector('[aria-pressed="true"]')?.textContent

describe('the formatted copy: the flag pane', () => {
  it('opens on a sentence, then a word in it chooses the word, its phrase, its clause and the sentence, round again', async () => {
    const user = open()
    expect(screen.queryByRole('complementary', { name: 'Flag what is chosen' })).toBeNull()
    await user.click(sentence('m1:0:0'))
    expect(pressed()).toBe('Sentence')
    // The pane shows the sentence's words with their parts of speech (the dictionary's first for each).
    await waitFor(() => expect(within(pane()).getByRole('button', { name: /letter\s*noun/ })).toBeTruthy())
    await user.click(within(sentence('m1:0:0')).getByText('letter'))
    expect(pressed()).toBe('Word')
    expect(chosen('m1:0:0')).toBe('letter')
    await user.click(within(sentence('m1:0:0')).getByText('letter'))
    expect(pressed()).toBe('Phrase')
    expect(chosen('m1:0:0')).toBe('a letter')
    expect(within(pane()).getByText('Noun phrase')).toBeTruthy()
    await user.click(within(sentence('m1:0:0')).getByText('letter'))
    expect(pressed()).toBe('Clause')
    expect(chosen('m1:0:0')).toBe('and a letter')
    await user.click(within(sentence('m1:0:0')).getByText('letter'))
    expect(pressed()).toBe('Sentence')
    expect(chosen('m1:0:0')).toBe('She had coins, and a letter.')
    await user.click(within(sentence('m1:0:0')).getByText('letter'))
    expect(pressed()).toBe('Word')
    // The level buttons choose a level for the word last clicked; one with nothing bigger than the level before is not offered.
    await user.click(within(pane()).getByRole('button', { name: 'Clause' }))
    expect(chosen('m1:0:0')).toBe('and a letter')
  })

  it('flags the chosen text as a passage of its moment', async () => {
    const user = open()
    await user.click(sentence('m1:0:0'))
    await waitFor(() => expect(within(pane()).getByRole('button', { name: /letter\s*noun/ })).toBeTruthy())
    await user.click(within(sentence('m1:0:0')).getByText('letter'))
    await user.click(within(sentence('m1:0:0')).getByText('letter'))
    expect(within(pane()).getByRole('radio', { name: 'This phrase (Noun phrase)' })).toHaveProperty('checked', true)
    await user.click(within(pane()).getByRole('button', { name: 'Change' }))
    await user.type(within(pane()).getByRole('textbox', { name: 'Note' }), 'Which letter?')
    await user.click(within(pane()).getByRole('button', { name: 'Flag it' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({ scope: 'passage', type: 'change', note: 'Which letter?', chapterId: 'c1', momentId: 'm1', start: 19, end: 27 })
  })

  it('offers the plot linked there and the outline holding it, and flags one of those nodes', async () => {
    const user = open()
    await user.click(sentence('m1:0:0'))
    const plot = within(pane()).getByRole('group', { name: 'Plot linked here' })
    const names = within(plot).getAllByRole('radio').map(r => r.closest('label')?.textContent)
    // Pinned to this sentence, or placed on its scene; not the point pinned to the next sentence. Then the chapter's plotline.
    expect(names).toEqual(['Plotpoint · Coins found (pinned here)', 'Plotpoint · Lantern (on the scene)', 'Plotline · Wren'])
    const outline = within(pane()).getByRole('group', { name: 'Outline holding it' })
    expect(within(outline).getAllByRole('radio').map(r => r.closest('label')?.textContent)).toEqual(['Moment · She runs', 'Scene · The gate', 'Chapter · Crossing', 'Book · Orchard'])
    await user.click(within(plot).getByRole('radio', { name: 'Plotpoint · Coins found (pinned here)' }))
    await user.click(within(pane()).getByRole('button', { name: 'Flag it' }))
    await user.click(within(outline).getByRole('radio', { name: 'Scene · The gate' }))
    await user.click(within(pane()).getByRole('button', { name: 'Expand' }))
    await user.click(within(pane()).getByRole('button', { name: 'Flag it' }))
    await waitFor(() => expect(sent).toHaveLength(2))
    expect(sent[0]).toEqual({ scope: 'node', type: 'review', note: '', tree: 'plot', nodeId: 'pp1' })
    expect(sent[1]).toEqual({ scope: 'node', type: 'expand', note: '', tree: 'outline', nodeId: 's1' })
    // The flags made are listed at the pane's foot, with those already on this sentence.
    await waitFor(() => expect(within(pane()).getByText('Flags here · 2')).toBeTruthy())
  })

  it('a Merge on the text picks its second sentence on the page', async () => {
    const user = open()
    await user.click(sentence('m1:0:0'))
    await user.click(within(pane()).getByRole('button', { name: 'Merge' }))
    await user.click(within(pane()).getByRole('button', { name: 'Pick it' }))
    await user.click(sentence('m1:0:1'))
    // The click picked it: the first stays chosen, the second is marked to merge with.
    expect(sentence('m1:0:0').className).toContain('wrSentence--picked')
    expect(sentence('m1:0:1').className).toContain('wrSentence--merge')
    expect(within(within(pane()).getByRole('group', { name: 'Merge with' })).getByText('With “They were enough.”')).toBeTruthy()
    await user.click(within(pane()).getByRole('button', { name: 'Flag it' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({ scope: 'passage', type: 'merge', momentId: 'm1', start: 0, end: 28, mergeWith: { momentId: 'm1', start: 29, end: 46 } })
    expect(sentence('m1:0:1').className).not.toContain('wrSentence--merge')
  })

  it('a Merge is only for the text: another target, or another kind, sends no second passage', async () => {
    const user = open()
    await user.click(sentence('m1:0:0'))
    await user.click(within(pane()).getByRole('button', { name: 'Merge' }))
    await user.click(within(pane()).getByRole('button', { name: 'Pick it' }))
    await user.click(sentence('m2:0:0'))
    await user.click(within(pane()).getByRole('button', { name: 'Simplify' }))
    expect(within(pane()).queryByRole('group', { name: 'Merge with' })).toBeNull()
    expect(sentence('m2:0:0').className).not.toContain('wrSentence--merge')
    await user.click(within(pane()).getByRole('button', { name: 'Flag it' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0].type).toBe('simplify')
    expect(sent[0].mergeWith).toBeUndefined()
  })

  it('lists the flags on the sentence and on what holds it, and marks the flagged text on the page', async () => {
    const flag = (over: Record<string, unknown>) => ({
      id: 'x', scope: 'passage', type: 'review', note: '', chapterId: null, momentId: null, start: 0, end: 0, snippet: '', stale: false, mergeWith: null,
      createdAt: '2026-12-01T00:00:00Z', resolvedAt: null, outcome: '', ...over,
    })
    existing = [
      flag({ id: 'a', chapterId: 'c1', momentId: 'm1', start: 4, end: 7, snippet: 'had', note: 'Tense?' }),
      flag({ id: 'b', scope: 'node', tree: 'outline', nodeId: 'c1', type: 'expand', note: 'Longer' }),
      flag({ id: 'c', chapterId: 'c1', momentId: 'm2', start: 0, end: 8, snippet: 'The road' }),
    ]
    const user = open()
    await waitFor(() => expect(sentence('m1:0:0').className).toContain('wrSentence--flagged'))
    await user.click(sentence('m1:0:0'))
    const here = within(pane()).getByText('Flags here · 2').parentElement as HTMLElement
    expect(within(here).getByText('“had”')).toBeTruthy()
    expect(within(here).getByText('Chapter · Crossing')).toBeTruthy()
    expect(within(here).queryByText('“The road”')).toBeNull()
  })

  it('shows a passage sent from Review’s notes: the Flag tool on, its sentence picked and the passage chosen', async () => {
    const onComponent = vi.fn()
    reviewPassage('p1', { chapterId: 'c1', momentId: 'm1', start: 19, end: 27 })
    open(onComponent)
    await waitFor(() => expect(onComponent).toHaveBeenCalledWith('flag'))
    await waitFor(() => expect(chosen('m1:0:0')).toBe('a letter'))
  })

  it('waits for the chapter’s text before it shows a passage sent from Review’s notes', async () => {
    const onComponent = vi.fn()
    reviewPassage('p1', { chapterId: 'c1', momentId: 'm1', start: 19, end: 27 })
    const w = makeWorkspace({
      activeProjectId: 'p1', outlineNodes: OUTLINE, activeBookChapters: [chapter], plotNodes: PLOT, plotNodeById: new Map(PLOT.map(n => [n.id, n])),
    })
    const empty = { bodies: {}, status: 'idle', error: undefined } as unknown as ReturnType<typeof useChapterDraft>
    const view = render(<PreviewPane w={w} chapter={chapter} draft={empty} pubs={pubs} component="flag" onComponent={onComponent} />)
    view.rerender(<PreviewPane w={w} chapter={chapter} draft={{ ...empty, status: 'loading' } as typeof empty} pubs={pubs} component="flag" onComponent={onComponent} />)
    expect(onComponent).not.toHaveBeenCalled()
    view.rerender(<PreviewPane w={w} chapter={chapter} draft={draft} pubs={pubs} component="flag" onComponent={onComponent} />)
    await waitFor(() => expect(chosen('m1:0:0')).toBe('a letter'))
    expect(onComponent).toHaveBeenCalledWith('flag')
  })

  it('closes', async () => {
    const user = open()
    await user.click(sentence('m1:0:0'))
    await user.click(within(pane()).getByRole('button', { name: 'Close the flag pane' }))
    expect(screen.queryByRole('complementary', { name: 'Flag what is chosen' })).toBeNull()
  })
})
