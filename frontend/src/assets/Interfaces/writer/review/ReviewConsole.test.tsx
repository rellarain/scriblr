import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutlineNode } from '../../../../api/types'
import { __resetSettingsForTests } from '../../../../settings/settingsStore'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { outlineNode } from '../plotTestWorkspace'
import { OpenChapterProvider } from '../draft/openChapter'
import { ReviewConsole } from '../levels/projectConsoles'
import { reviewChapterCopy } from './reviewNav'

// Review's frame (the four consoles, R6): its own pick pane (the project, a book or a chapter), each level's tabs, the jump buttons to what the
// Draft and the Outline have open, and the pick and the tab kept; each level's revisions/notes tabs (R8). What each tab draws has its own tests: here they are stand-ins.
vi.mock('../shelf/ShelfAnalytics', () => ({ default: () => <div>analytics</div> }))
vi.mock('../shelf/TimelineTile', () => ({ default: () => <div>timeline</div> }))
vi.mock('./ComparePane', () => ({ ComparePane: () => <div>compare</div> }))
vi.mock('../history/HistoryTab', () => ({ HistoryTab: ({ bookId, chapterId }: { bookId?: string; chapterId?: string }) => <div>history of {bookId ?? chapterId ?? 'the project'}</div> }))
vi.mock('./ReviewPasses', () => ({ BookPasses: () => <div>passes</div>, ChapterPasses: ({ book }: { book: OutlineNode }) => <div>chapter passes of {book.id}</div> }))
vi.mock('../draft/ExportTool', () => ({ ExportTool: ({ only, book }: { only: string; book: { id: string } | null }) => <div>export of the {only}{book ? ` ${book.id}` : ''}</div> }))
vi.mock('./NotesTab', () => ({ NotesTab: ({ kind, under }: { kind: string; under: { id?: string } }) => <div>notes of {kind} under {under.id ?? 'the project'}</div> }))
vi.mock('../draft/PreviewPane', () => ({ default: ({ chapter }: { chapter: OutlineNode }) => <div>copy of {chapter.title}</div> }))
vi.mock('../useChapterDraft', () => ({
  useChapterDraft: () => ({
    bodies: {}, status: 'idle', setBody: () => {}, undo: () => {}, redo: () => {}, canUndo: false, canRedo: false, nextSaveAt: null, wait: null,
    error: undefined, saving: false, dirty: false, saveError: undefined, lastSavedAt: null, editedAt: null, flush: async () => {}, saveNow: async () => {},
  }),
}))
vi.mock('../usePublications', () => ({ usePublications: () => ({ publications: [], publishing: false, error: undefined, publish: async () => {} }) }))

beforeEach(() => {
  window.localStorage.clear()
  __resetSettingsForTests()
})

const OUTLINE: OutlineNode[] = [
  outlineNode('s', 'series', null, { title: 'The Saga' }),
  outlineNode('b', 'book', 's', { title: 'Cold Harbor' }),
  outlineNode('a1', 'arc', 'b', { title: 'Thaw' }),
  outlineNode('c1', 'chapter', 'a1', { title: 'Ice Out' }),
  outlineNode('c2', 'chapter', 'a1', { title: 'Signal Fire', order: 1 }),
]

function setup({ chapterId = 'c1' as string | null, shared = false } = {}) {
  const byId = new Map(OUTLINE.map(n => [n.id, n]))
  const w = makeWorkspace({
    activeProjectId: 'p1', activeProject: { title: 'Harbor', settings: { timeSystems: [] } }, outlineNodes: OUTLINE, books: [byId.get('b')!],
    activeChapterId: chapterId, activeChapter: chapterId ? byId.get(chapterId) : undefined, activeBook: chapterId ? byId.get('b') : undefined,
    levelHueOf: () => 200, levelTintOf: () => 'hsl(200, 30%, 50%)', levelFillOf: () => 'hsl(200, 60%, 40%)',
  })
  const view = <ReviewConsole w={w} pagesComponent="reaction" onPagesComponent={() => {}} />
  return render(shared ? <OpenChapterProvider projectId="p1" chapterId={chapterId}>{view}</OpenChapterProvider> : view)
}

const pane = () => screen.getByRole('navigation', { name: 'Review: what to review' })
const tabs = () => within(screen.getByRole('tablist')).getAllByRole('tab').map(t => t.textContent)
const shown = () => screen.getByRole('tabpanel')

describe('Review: its pick pane', () => {
  it('lists the project, then its series, books, arcs and chapters; only the project, books and chapters are picked', () => {
    setup()
    expect(Array.from(pane().querySelectorAll('.wrDraftNavRow')).map(r => r.textContent)).toEqual(['Harborproject', 'The Saga', 'Cold Harbor2 ch', 'Thawarc', '1 · Ice Out', '2 · Signal Fire'])
    expect(within(pane()).getAllByRole('button')).toHaveLength(4)
  })

  it('starts on the chapter open in the Draft, on its formatted copy', () => {
    setup()
    expect(within(pane()).getByRole('button', { name: /Ice Out/ })).toHaveAttribute('aria-current', 'true')
    expect(tabs()).toEqual([
      'Chapter revisions/notes', 'Chapter revision history', 'Act revisions/notes', 'Scene revisions/notes', 'Moment revisions/notes', 'Draft revisions/notes', 'Formatted copy',
    ])
    expect(within(shown()).getByText('copy of Ice Out')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Scene revisions/notes' }))
    expect(within(shown()).getByText('notes of scene under c1')).toBeTruthy()
  })

  it("reviews the project when no chapter is open: Analytics, Project export, the project's, the plot's and the series' notes, Timeline and Compare", () => {
    setup({ chapterId: null })
    expect(within(pane()).getByRole('button', { name: /^Harbor/ })).toHaveAttribute('aria-current', 'true')
    expect(tabs()).toEqual(['Analytics', 'Project export', 'Project revisions/notes', 'Plot revisions/notes', 'Series revisions/notes', 'Timeline', 'Compare'])
    expect(within(shown()).getByText('analytics')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Project export' }))
    expect(within(shown()).getByText('export of the project')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Compare' }))
    expect(within(shown()).getByText('compare')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Plot revisions/notes' }))
    expect(within(shown()).getByText('notes of plot under the project')).toBeTruthy()
  })

  it("reviews a book: its own and its arcs' notes, its history with the passes, its chapters' passes, Book export", () => {
    setup()
    fireEvent.click(within(pane()).getByRole('button', { name: /Cold Harbor/ }))
    expect(tabs()).toEqual(['Book revisions/notes', 'Arc revisions/notes', 'Book revision history/passes', 'Chapter revision passes', 'Book export'])
    expect(within(shown()).getByText('notes of book under b')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Book revision history/passes' }))
    expect(within(shown()).getByText('history of b')).toBeTruthy()
    expect(within(shown()).getByText('passes')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Chapter revision passes' }))
    expect(within(shown()).getByText('chapter passes of b')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Book export' }))
    expect(within(shown()).getByText('export of the book b')).toBeTruthy()
  })

  it("reviews another chapter than the Draft's, with its own revision history", () => {
    setup()
    fireEvent.click(within(pane()).getByRole('button', { name: /Signal Fire/ }))
    expect(within(shown()).getByText('copy of Signal Fire')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Chapter revision history' }))
    expect(within(shown()).getByText('history of c2')).toBeTruthy()
  })

  it('keeps its pick and each level\'s tab', () => {
    const first = setup()
    fireEvent.click(within(pane()).getByRole('button', { name: /Cold Harbor/ }))
    fireEvent.click(screen.getByRole('tab', { name: 'Book export' }))
    first.unmount()
    setup()
    expect(within(pane()).getByRole('button', { name: /Cold Harbor/ })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('tab', { name: 'Book export' })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('Review: the jump buttons', () => {
  it("jump to what the Draft and the Outline have open, and are off when Review is there already", () => {
    setup({ shared: true })
    const draft = screen.getByRole('button', { name: 'Review what the Draft has open' })
    expect(draft).toBeDisabled() // the open chapter is already Review's pick
    fireEvent.click(within(pane()).getByRole('button', { name: /^Harbor/ }))
    expect(draft).toBeEnabled()
    fireEvent.click(draft)
    expect(within(pane()).getByRole('button', { name: /Ice Out/ })).toHaveAttribute('aria-current', 'true')
    fireEvent.click(within(pane()).getByRole('button', { name: /Cold Harbor/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Review what the Outline has open' }))
    expect(within(pane()).getByRole('button', { name: /Ice Out/ })).toHaveAttribute('aria-current', 'true')
  })

  it('are off with nothing open', () => {
    setup({ chapterId: null })
    expect(screen.getByRole('button', { name: 'Review what the Draft has open' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Review what the Outline has open' })).toBeDisabled()
  })
})

describe("Review: the Draft's Review button", () => {
  it("moves Review's pick to the chapter, on its formatted copy", () => {
    setup()
    fireEvent.click(within(pane()).getByRole('button', { name: /^Harbor/ }))
    act(() => { reviewChapterCopy('p1', 'c2') })
    expect(within(pane()).getByRole('button', { name: /Signal Fire/ })).toHaveAttribute('aria-current', 'true')
    expect(within(shown()).getByText('copy of Signal Fire')).toBeTruthy()
  })
})
