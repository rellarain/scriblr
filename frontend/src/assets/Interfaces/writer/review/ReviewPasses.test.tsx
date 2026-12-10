import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutlineNode } from '../../../../api/types'
import { emptyPlanner } from '../../../../lib/facets'
import { __resetSettingsForTests } from '../../../../settings/settingsStore'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { outlineNode } from '../plotTestWorkspace'
import { ChapterPasses } from './ReviewPasses'

// Each chapter of a book against each revision pass (Review's book, "Chapter revision passes", the four consoles R6): the flags of the pass's
// kinds in the chapter (open now, resolved in the pass) and whether the chapter was read while the pass ran.

const TODAY = '2026-12-10'
const DATA = vi.hoisted(() => ({ passes: [] as unknown[], flags: [] as unknown[], events: [] as unknown[] }))
vi.mock('../schedule/useSchedule', () => ({
  localToday: () => '2026-12-10',
  useSchedule: () => ({ error: null, facets: { daily: {}, events: DATA.events }, planners: { p1: { ...emptyPlanner(), passes: DATA.passes } }, setPlanner: () => {} }),
}))
vi.mock('../useRevisionFlags', () => ({ useRevisionFlags: () => ({ flags: DATA.flags, error: undefined }) }))

const OUTLINE: OutlineNode[] = [
  outlineNode('b', 'book', null, { title: 'Cold Harbor' }),
  outlineNode('c1', 'chapter', 'b', { title: 'Ice Out' }),
  outlineNode('c2', 'chapter', 'b', { title: 'Signal Fire', order: 1 }),
  outlineNode('sc', 'scene', 'c2'),
]
const flag = (id: string, type: string, where: { chapterId?: string; nodeId?: string }, resolvedAt: string | null = null) => ({
  id, scope: where.nodeId ? 'node' : 'passage', type, note: '', chapterId: where.chapterId ?? null, momentId: null, start: 0, end: 0, snippet: '', stale: false,
  mergeWith: null, createdAt: `${TODAY}T08:00:00Z`, resolvedAt, outcome: '', tree: where.nodeId ? 'outline' : null, nodeId: where.nodeId ?? null,
})

beforeEach(() => {
  __resetSettingsForTests()
  DATA.passes = [
    { id: 'p1', name: 'Structure', start: '2026-12-01', end: null, kinds: ['review', 'change'], goals: [] },
    { id: 'p2', name: 'Line edit', start: '2027-01-10', end: null, kinds: ['simplify'], goals: [] },
  ]
  DATA.flags = [
    flag('f1', 'review', { chapterId: 'c1' }),
    flag('f2', 'change', { chapterId: 'c1' }, `${TODAY}T09:00:00Z`),
    flag('f3', 'review', { nodeId: 'sc' }, `${TODAY}T09:00:00Z`),
    flag('f4', 'simplify', { chapterId: 'c1' }),
  ]
  DATA.events = [{ ts: `${TODAY}T10:00:00Z`, date: TODAY, slot: 0, facet: 'revision', action: 'read', nodeId: 'c2', kind: 'chapter', label: null, amount: 1 }]
})

function setup() {
  const w = makeWorkspace({ activeProjectId: 'p1', activeProject: { title: 'Harbor' }, outlineNodes: OUTLINE })
  render(<ChapterPasses w={w} book={OUTLINE[0]} />)
}

describe("a book's chapters through the revision passes", () => {
  it('heads a column per pass and a row per chapter, numbered in the book', () => {
    setup()
    expect(screen.getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Chapter', 'Structure', 'Line edit'])
    expect(screen.getAllByRole('rowheader').map(h => h.textContent)).toEqual(['1 · Ice Out', '2 · Signal Fire'])
  })

  it("counts a chapter's flags of the pass's kinds, open and resolved (an outline node's in the chapter too), and says if it was read", () => {
    setup()
    const [first, second] = screen.getAllByRole('row').slice(1)
    const cells = (row: HTMLElement) => within(row).getAllByRole('cell').map(c => c.textContent)
    expect(cells(first)).toEqual(['1 open · 1 resolvednot read yet', 'not started'])
    expect(cells(second)).toEqual(['0 open · 1 resolvedread', 'not started'])
    expect(within(second).getAllByRole('cell')[0].className).toContain('wrPassCell--done')
  })

  it('says how to start when there is no pass', () => {
    DATA.passes = []
    setup()
    expect(screen.getByText(/No revision passes yet/)).toBeTruthy()
  })
})
