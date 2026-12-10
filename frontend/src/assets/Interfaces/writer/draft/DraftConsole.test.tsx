import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef, useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutlineNode, PlotNode } from '../../../../api/types'
import { __resetSettingsForTests } from '../../../../settings/settingsStore'
import { descendantsOf, buildChildIndex } from '../outlineTree'
import { outlineNode, placing, plotNode } from '../plotTestWorkspace'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { DraftConsole } from './DraftConsole'
import { DraftSettings } from './DraftSettings'
import { OpenChapterProvider, openChapterProps } from './openChapter'
import { ReviewConsole } from '../levels/projectConsoles'
import { mockFetch } from '../../../../test/mockFetch'
import { makeWorkspace } from '../../../../test/makeWorkspace'

// The Draft console (the four consoles, R5): the outline pane, the page and the plot pane; the free drafts; the Settings column's Draft section;
// and, until R6 rebuilds it, the Review console's formatted copy, which shares the open chapter's draft.

// The chapter's draft is stood in for by state in the hook's place (the real one talks to the backend). `INITIAL.bodies` is every draft's start.
const INITIAL = vi.hoisted(() => ({ bodies: {} as Record<string, string> }))
vi.mock('../useChapterDraft', async () => {
  const { useState: state } = await import('react')
  return {
    useChapterDraft: () => {
      const [bodies, setBodies] = state<Record<string, string>>(INITIAL.bodies)
      return {
        bodies, status: 'idle', setBody: (id: string, body: string) => setBodies(prev => ({ ...prev, [id]: body })), restore: async () => {},
        error: undefined, saving: false, dirty: false, saveError: undefined, lastSavedAt: null, editedAt: null, flush: async () => {}, saveNow: async () => {},
        undo: () => {}, redo: () => {}, canUndo: false, canRedo: false, nextSaveAt: null, wait: null,
      }
    },
  }
})
vi.mock('../usePublications', () => ({ usePublications: () => ({ publications: [], publishing: false, error: undefined, publish: async () => {} }) }))
const PUT = vi.hoisted(() => ({ calls: [] as unknown[][] }))
vi.mock('../../../../api/draftFetch', async importOriginal => ({
  ...(await importOriginal<object>()),
  putMomentDraft: async (...args: unknown[]) => { PUT.calls.push(args); return {} },
}))

beforeEach(() => {
  window.localStorage.clear()
  __resetSettingsForTests()
  INITIAL.bodies = {}
  PUT.calls = []
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  mockFetch()
})

const OUTLINE: OutlineNode[] = [
  outlineNode('s', 'series', null, { title: 'The Saga' }),
  outlineNode('b', 'book', 's', { title: 'Cold Harbor' }),
  outlineNode('a1', 'arc', 'b', { title: 'Thaw' }),
  outlineNode('c1', 'chapter', 'a1', { title: 'Ice Out', synopsis: 'The pier freezes.', plotlineIds: ['line'] }),
  outlineNode('c2', 'chapter', 'a1', { title: 'Signal Fire', order: 1 }),
  outlineNode('a2', 'arc', 'b', { title: 'Freeze', order: 1 }),
  outlineNode('c3', 'chapter', 'a2', { title: 'Frostbite' }),
  outlineNode('act', 'act', 'c1', { title: 'The Thaw Begins' }),
  outlineNode('sc1', 'scene', 'act', { location: 'The pier', action: 'Ice cracks' }),
  outlineNode('sc2', 'scene', 'act', { order: 1 }),
  outlineNode('m1', 'moment', 'sc1', { synopsis: 'First crack' }),
  outlineNode('m2', 'moment', 'sc2', { synopsis: 'Second crack' }),
]
const PLOT: PlotNode[] = [
  plotNode('cat', 'category', null, { title: 'Romance', hue: 200 }),
  plotNode('line', 'plotline', 'cat', { title: 'The Smuggler' }),
  plotNode('onScene', 'plotpoint', 'line', { title: 'They meet', placements: [placing('sc1')] }),
  plotNode('elsewhere', 'plotpoint', 'line', { title: 'A letter', order: 1, placements: [placing('c3')] }),
  plotNode('loose', 'plotpoint', 'line', { title: 'Not placed yet', order: 2 }),
]

type Spies = Record<'addOutlineNode' | 'selectChapter' | 'showPreview' | 'setPlotDragId' | 'placePlotpoint' | 'pinPlotpointSentence' | 'addBookOfChapters' | 'deleteOutlineNode' | 'openChapter', ReturnType<typeof vi.fn>>

// `view`: the Draft console, the Review console, both sharing one draft, or the Draft with the Settings column's Draft section.
function Harness({ chapterId = 'c1', outline = OUTLINE, view = 'draft', spies, dragId = null }: {
  chapterId?: string | null; outline?: OutlineNode[]; view?: 'draft' | 'review' | 'both' | 'settings'; spies: Spies; dragId?: string | null
}) {
  const [outlineNodes, setOutline] = useState<OutlineNode[]>(outline)
  const ref = useRef(outlineNodes)
  ref.current = outlineNodes
  const byId = new Map(outlineNodes.map(n => [n.id, n]))
  const chapter = chapterId ? byId.get(chapterId) : undefined
  const w = makeWorkspace({
    activeProjectId: 'p1', activeProject: { title: 'Harbor', createdAt: '2026-01-01T00:00:00Z', settings: { timeSystems: [], chapterWordCountTarget: 100 } },
    outlineNodes, outlineStatus: 'idle', plotNodes: PLOT, plotNodeById: new Map(PLOT.map(n => [n.id, n])), plotSelection: [], focusedPlotNodeId: null, projectHue: 200,
    plotChildrenByParentId: PLOT.reduce((m, n) => m.set(n.parentId, [...(m.get(n.parentId) ?? []), n]), new Map<string | null, PlotNode[]>()),
    activeBook: chapter ? byId.get('b') : undefined, activeChapter: chapter, activeChapterId: chapter?.id ?? null, activeConsole: 'shelf',
    activeBookChapters: descendantsOf(buildChildIndex(outlineNodes), 'b').filter(n => n.kind === 'chapter'),
    levelHueOf: () => 200, levelTintOf: () => 'hsl(200, 30%, 50%)', levelFillOf: () => 'hsl(200, 60%, 40%)', hueCentreOf: () => null, hueSliderOf: () => ({ hue: 200, centre: null, range: 360, onChange: vi.fn() }), highlightedPointId: null,
    saveStatus: { dirty: false, saving: false, error: undefined, lastSavedAt: null }, saveNow: async () => {}, saveCountdown: { nextSaveAt: null, wait: null }, history: { canUndo: () => false, canRedo: () => false, undo: () => {}, redo: () => {} }, flushAll: () => {},
    updateOutlineNode: (id: string, patch: Partial<OutlineNode>) => setOutline(prev => prev.map(n => (n.id === id ? { ...n, ...patch } : n))),
    addOutlineNode: ((parentId: string | null, kind: OutlineNode['kind'], patch?: Partial<OutlineNode>) => {
      spies.addOutlineNode(parentId, kind, patch)
      const id = patch?.id ?? `new${ref.current.length}`
      setOutline(prev => [...prev, outlineNode(id, kind, parentId, patch ?? {})])
      return id
    }) as WriterWorkspace['addOutlineNode'],
    selectChapter: spies.selectChapter, showPreview: spies.showPreview, cyclePlotAwareness: vi.fn(),
    plotDragId: dragId, plotDragPlacementId: null, setPlotDragId: spies.setPlotDragId, placePlotpoint: spies.placePlotpoint, movePlotpointPlacement: vi.fn(),
    unplacePlotpoint: vi.fn(), pinPlotpointParagraph: vi.fn(), pinPlotpointSentence: spies.pinPlotpointSentence,
    addBookOfChapters: spies.addBookOfChapters as WriterWorkspace['addBookOfChapters'], deleteOutlineNode: spies.deleteOutlineNode, openChapter: spies.openChapter,
  })
  const review = <ReviewConsole w={w} pagesComponent="reaction" onPagesComponent={() => {}} />
  if (view === 'review') return review
  const shared = (children: React.ReactNode) => <OpenChapterProvider {...openChapterProps(w)}>{children}</OpenChapterProvider>
  if (view === 'both') return shared(<><DraftConsole w={w} />{review}</>)
  if (view === 'settings') return shared(<><DraftConsole w={w} /><DraftSettings w={w} /></>)
  return <DraftConsole w={w} />
}

function setup(props: { chapterId?: string | null; outline?: OutlineNode[]; view?: 'draft' | 'review' | 'both' | 'settings'; dragId?: string | null } = {}) {
  const spies: Spies = {
    addOutlineNode: vi.fn(), selectChapter: vi.fn(), showPreview: vi.fn(), setPlotDragId: vi.fn(), placePlotpoint: vi.fn(), pinPlotpointSentence: vi.fn(),
    addBookOfChapters: vi.fn(() => ({ bookId: 'nb', chapterIds: ['nc1', 'nc2'] })), deleteOutlineNode: vi.fn(), openChapter: vi.fn(),
  }
  const view = render(<Harness {...props} spies={spies} />)
  return { spies, user: userEvent.setup(), ...view }
}

const nav = () => screen.getByRole('navigation', { name: 'Outline: what to draft' })
const page = () => document.querySelector<HTMLElement>('.wrDraftSheetScroll')!
const pane = () => document.querySelector<HTMLElement>('.wrPlotPane')

describe('Draft console: the outline pane', () => {
  it('lists the series, books, arcs and chapters, the chapters numbered in their book, and marks the open chapter', () => {
    setup()
    const rows = Array.from(nav().querySelectorAll('.wrDraftNavRow')).map(r => r.textContent)
    expect(rows).toEqual(['The Saga', 'Cold Harbor3 ch', 'Thawarc', '1 · Ice Out', '2 · Signal Fire', 'Freezearc', '3 · Frostbite'])
    expect(within(nav()).getByRole('button', { name: /Ice Out/ })).toHaveAttribute('aria-current', 'true')
    // Series and arcs are not picked: only books and chapters are buttons.
    expect(within(nav()).getAllByRole('button')).toHaveLength(4)
  })

  it('opens a chapter from its row', () => {
    const { spies } = setup()
    fireEvent.click(within(nav()).getByRole('button', { name: /Frostbite/ }))
    expect(spies.selectChapter).toHaveBeenCalledWith('c3')
  })

  it("opens a book's free draft from its row, made under the book with the first text typed", async () => {
    const { user, spies } = setup()
    await user.click(within(nav()).getByRole('button', { name: /Cold Harbor/ }))
    expect(within(nav()).getByRole('button', { name: /Cold Harbor/ })).toHaveAttribute('aria-current', 'true')
    expect(within(page()).getByText('Cold Harbor · free draft')).toBeTruthy()
    expect(document.querySelector('.wrDraftCards')).toBeNull()
    await user.type(within(page()).getByLabelText('Cold Harbor free draft'), 'ab')
    expect(spies.addOutlineNode).toHaveBeenCalledTimes(1)
    expect(spies.addOutlineNode).toHaveBeenCalledWith('b', 'moment', { freeDraft: true, order: -1 })
    expect(within(page()).getByLabelText('Cold Harbor free draft')).toHaveProperty('value', 'ab')
  })
})

describe('Draft console: the chapter page', () => {
  it('heads the page with the chapter number, title and synopsis', () => {
    setup()
    expect(within(page()).getByText('Chapter 1')).toBeTruthy()
    expect(within(page()).getByRole('heading', { name: 'Ice Out' })).toBeTruthy()
    expect(within(page()).getByText('The pier freezes.')).toBeTruthy()
  })

  it('shows the acts, scenes and moments as read-only boxes around a draft input each', () => {
    setup()
    expect(within(page()).getByText('The Thaw Begins')).toBeTruthy()
    expect(within(page()).queryByPlaceholderText('Act title')).toBeNull()
    expect(within(page()).getByText('First crack')).toBeTruthy()
    expect(within(page()).getAllByRole('textbox')).toHaveLength(3) // two moments and the chapter's free draft after them
  })

  it("shows a scene's own fields as chips, and a later scene's inherited ones faded", () => {
    setup()
    const [first, second] = Array.from(page().querySelectorAll<HTMLElement>('.wrSceneCard'))
    expect(within(first).getByText('The pier').className).not.toContain('--empty')
    expect(within(second).getByText('The pier').className).toContain('wrStripChip--empty')
  })

  it('types into a moment and counts its words', async () => {
    const { user } = setup()
    const first = within(page()).getByLabelText('Moment 1 draft')
    await user.type(first, 'the ice gave way')
    expect(first).toHaveProperty('value', 'the ice gave way')
    expect(within(first.closest('.wrMomentCard') as HTMLElement).getByText('4 words')).toBeTruthy()
  })

  it('folds an act and remembers it', async () => {
    const { user, unmount } = setup()
    await user.click(within(page()).getByRole('button', { name: 'Fold Act 1' }))
    expect(page().querySelector('.wrSceneCard')).toBeNull()
    unmount()
    setup()
    expect(page().querySelector('.wrSceneCard')).toBeNull()
  })

  it('is one free draft for a chapter with no outline, made with the first text typed', async () => {
    const { user, spies } = setup({ chapterId: 'c2' })
    expect(within(page()).getByText(/Nothing outlined yet/)).toBeTruthy()
    await user.type(within(page()).getByPlaceholderText('Draft freely, no outline needed…'), 'a')
    expect(spies.addOutlineNode).toHaveBeenCalledWith('c2', 'moment', { freeDraft: true, order: -1 })
  })

  it('has Review off until there is draft text, then opens the Review console', async () => {
    setup().unmount()
    setup()
    expect(within(page()).getByRole('button', { name: 'Review' })).toBeDisabled()
    document.body.innerHTML = ''
    INITIAL.bodies = { m1: 'The ice gave way beneath the pier.' }
    const { user, spies } = setup()
    await user.click(within(page()).getByRole('button', { name: 'Review' }))
    expect(spies.showPreview).toHaveBeenCalled()
  })

  it('says what to do when nothing is picked', () => {
    setup({ chapterId: null })
    expect(screen.getByText(/Pick a chapter in the outline pane/)).toBeTruthy()
  })
})

describe('Draft console: the plot pane', () => {
  it("holds the chapter's plotlines, each plotpoint saying where it is placed", () => {
    setup()
    const p = pane()!
    expect(within(p).getByRole('button', { name: /The Smuggler/ })).toHaveAttribute('aria-expanded', 'true')
    const where = (title: string) => (within(p).getByText(title).closest('.wrPanePoint') as HTMLElement).querySelector('small')!.textContent
    expect(where('They meet')).toBe('Sc 1')
    expect(where('A letter')).toBe('ch 3')
    expect(where('Not placed yet')).toBe('—')
  })

  it('is not drawn for a chapter with no plotlines', () => {
    setup({ chapterId: 'c3' })
    expect(pane()).toBeNull()
  })

  it('folds a plotline and remembers it', async () => {
    const { user, unmount } = setup()
    await user.click(within(pane()!).getByRole('button', { name: /The Smuggler/ }))
    expect(within(pane()!).queryByText('They meet')).toBeNull()
    unmount()
    setup()
    expect(within(pane()!).queryByText('They meet')).toBeNull()
  })

  it('starts the workspace drag from a plotpoint', () => {
    const { spies } = setup()
    const point = within(pane()!).getByText('Not placed yet').closest('.wrPanePoint') as HTMLElement
    fireEvent.dragStart(point, { dataTransfer: { effectAllowed: '', setData: () => {} } })
    expect(spies.setPlotDragId).toHaveBeenCalledWith('loose')
  })

  it("shows the chapter's items at its foot from the Items button, even with no plotlines", async () => {
    const { user } = setup({ chapterId: 'c3' })
    await user.click(within(page()).getByRole('button', { name: 'Items in this chapter' }))
    expect(within(pane()!).getByRole('region', { name: 'Items in this chapter' })).toBeTruthy()
  })
})

describe('Draft console: dropping plot on the page', () => {
  it("places a plotpoint dropped on a scene's box", () => {
    const { spies } = setup({ dragId: 'loose' })
    const scene = page().querySelectorAll<HTMLElement>('.wrSceneCard')[1]
    fireEvent.dragOver(scene)
    fireEvent.drop(scene)
    expect(spies.placePlotpoint).toHaveBeenCalledWith('loose', 'sc2')
  })

  it('pins a plotpoint dropped on a sentence to that sentence', () => {
    INITIAL.bodies = { m1: 'The ice cracked. The pier groaned.\n\nGulls rose.' }
    const { spies } = setup({ dragId: 'loose' })
    const field = within(page()).getByLabelText('Moment 1 draft').closest('.wrDraftField') as HTMLElement
    expect(field.className).toContain('wrDraftField--pinning')
    const second = field.querySelector<HTMLElement>('[data-s="0:1"]')!
    expect(second.textContent).toBe('The pier groaned.')
    fireEvent.dragOver(second)
    expect(second.className).toContain('wrSentOver')
    fireEvent.drop(second)
    expect(spies.pinPlotpointSentence).toHaveBeenCalledWith('loose', null, 'm1', 0, 1)
  })
})

describe('Draft console: the project free draft', () => {
  const bare: OutlineNode[] = []

  it('is the whole page while there is no outline, with no outline pane', () => {
    setup({ chapterId: null, outline: bare })
    expect(screen.queryByRole('navigation', { name: 'Outline: what to draft' })).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Project free draft' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Make chapters' })).toBeDisabled()
  })

  it('is made at the root with the first text typed, under the id its text is kept by', async () => {
    const { user, spies } = setup({ chapterId: null, outline: bare })
    await user.type(screen.getByRole('textbox', { name: 'Project free draft' }), 'ab')
    expect(spies.addOutlineNode).toHaveBeenCalledTimes(1)
    const [parent, kind, patch] = spies.addOutlineNode.mock.calls[0]
    expect([parent, kind, patch.freeDraft, patch.order]).toEqual([null, 'moment', true, -1])
    expect(patch.id).toMatch(/^free-/)
  })

  it('makes a book with a chapter for each heading, each part its free draft, and opens the first', async () => {
    INITIAL.bodies = {}
    const { user, spies } = setup({ chapterId: null, outline: bare })
    const box = screen.getByRole('textbox', { name: 'Project free draft' })
    fireEvent.change(box, { target: { value: '# The Pier\nIce.\n# The Fire\nSmoke.' } })
    const make = screen.getByRole('button', { name: 'Make chapters' })
    expect(make).toBeEnabled()
    await user.click(make)
    expect(spies.addBookOfChapters).toHaveBeenCalledTimes(1)
    const [title, chapters] = spies.addBookOfChapters.mock.calls[0]
    expect(title).toBe('Harbor')
    expect(chapters.map((c: { title: string }) => c.title)).toEqual(['The Pier', 'The Fire'])
    expect(PUT.calls.map(c => [c[1], c[3]])).toEqual([['nc1', 'Ice.'], ['nc2', 'Smoke.']])
    expect(spies.deleteOutlineNode).toHaveBeenCalledTimes(1)
    expect(spies.openChapter).toHaveBeenCalledWith('nc1')
  })

  it('stays in reach from the outline pane once an outline has grown beside it', async () => {
    const { user } = setup({ outline: [...OUTLINE, outlineNode('pf', 'moment', null, { freeDraft: true, order: -1 })] })
    await user.click(within(nav()).getByRole('button', { name: /Project free draft/ }))
    expect(screen.getByRole('textbox', { name: 'Project free draft' })).toBeTruthy()
    fireEvent.click(within(nav()).getByRole('button', { name: /Ice Out/ }))
    expect(screen.queryByRole('textbox', { name: 'Project free draft' })).toBeNull()
  })
})

describe("Settings' Draft section", () => {
  it('stacks the titles above the open chapter and counts its words live against the chapter goal', async () => {
    const { user } = setup({ view: 'settings' })
    const section = screen.getByRole('region', { name: 'Draft' })
    expect(Array.from(section.querySelectorAll('.wrParentTag')).map(t => t.textContent)).toEqual(['SeriesThe Saga', 'BookCold Harbor', 'ArcThaw'])
    expect(within(section).getByText('Chapter 1 · Ice Out')).toBeTruthy()
    expect(within(section).getByText('0 of 100')).toBeTruthy()
    await user.type(within(page()).getByLabelText('Moment 1 draft'), 'one two three')
    expect(within(section).getByText('3 of 100')).toBeTruthy()
    expect(within(section).getByRole('progressbar', { name: 'Chapter words' }).getAttribute('aria-valuenow')).toBe('3')
    expect(within(section).getByText('1 act')).toBeTruthy()
    expect(within(section).getByText('2 scenes')).toBeTruthy()
    expect(within(section).getByLabelText('Chapter colour')).toBeTruthy()
  })
})

describe("Review console (until R6): the chapter's formatted copy", () => {
  it('shows the formatted copy, with its tools', () => {
    INITIAL.bodies = { m1: 'The ice gave way beneath the pier.' }
    setup({ view: 'review' })
    const copy = document.querySelector<HTMLElement>('.wrPreviewPane')!
    expect(within(copy).getByText('The ice gave way beneath the pier.')).toBeTruthy()
    expect(within(copy).getByRole('button', { name: 'Reaction' })).toBeTruthy()
    expect(within(copy).queryByLabelText('Version')).toBeNull() // published copies come with publishing, in WUI v2
  })

  it('shares one draft with the Draft console: what is typed in one is in the other at once', async () => {
    const { user } = setup({ view: 'both' })
    await user.type(within(page()).getByLabelText('Moment 1 draft'), 'The pier groaned.')
    expect(within(document.querySelector<HTMLElement>('.wrPreviewPane')!).getByText('The pier groaned.')).toBeTruthy()
  })

  it('shows the chapter or Compare, chosen at its top, and keeps the choice (R3)', async () => {
    INITIAL.bodies = { m1: 'The ice gave way beneath the pier.' }
    const { user, unmount } = setup({ view: 'review' })
    const views = screen.getByRole('group', { name: 'What Review shows' })
    expect(within(views).getByRole('button', { name: 'Chapter' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(views).getByRole('button', { name: 'Compare' }))
    expect(screen.getByRole('region', { name: 'Plotlines to compare' })).toBeTruthy()
    expect(document.querySelector('.wrPreviewPane')).toBeNull()
    unmount()
    setup({ view: 'review' })
    expect(within(screen.getByRole('group', { name: 'What Review shows' })).getByRole('button', { name: 'Compare' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('says what to do when no chapter is open', () => {
    setup({ chapterId: null, view: 'review' })
    expect(screen.getByText('Open a chapter from the Outline or the Draft to review it.')).toBeTruthy()
  })

  it("lays the copy out as the book's preview formatting says, and by default as the preview's own look", () => {
    INITIAL.bodies = { m1: 'Some text' }
    const first = setup({ view: 'review' })
    const copy = () => document.querySelector<HTMLElement>('.wrPreviewPane')!
    expect(copy().style.getPropertyValue('--wr-pv-size')).toBe('17px')
    first.unmount()
    const outline = OUTLINE.map(n => (n.id === 'b' ? { ...n, previewFormat: { fontFamily: 'mono', fontSize: 22, fontStyle: 'italic', fontWeight: 'bold', textAlign: 'left', lineSpacing: 2, paragraphIndentSpaces: 3, paragraphSpacing: 0.5 } } as OutlineNode : n))
    setup({ view: 'review', outline })
    expect(copy().style.getPropertyValue('--wr-pv-size')).toBe('22px')
    expect(copy().style.getPropertyValue('--wr-pv-style')).toBe('italic')
    expect(copy().style.getPropertyValue('--wr-pv-indent')).toBe('1.8em')
    expect(copy().style.getPropertyValue('--wr-pv-align')).toBe('left')
  })

  it("shows a sentence's reaction as one heart per level: a single glyph in the bar, never a stack", async () => {
    INITIAL.bodies = { m1: 'The ice gave way beneath the pier.' }
    const { user } = setup({ view: 'review' })
    await user.click(screen.getByText('The ice gave way beneath the pier.'))
    const bar = (kind: 'Like' | 'Dislike') => screen.getByRole('button', { name: new RegExp(`^${kind}, level`) })
    expect(bar('Like').querySelectorAll('svg')).toHaveLength(0) // level 0 is the + / - placeholder
    for (const level of [1, 2, 3]) {
      await user.click(bar('Like'))
      await user.click(bar('Dislike'))
      expect(bar('Like').getAttribute('aria-label')).toContain(`level ${level}`)
      expect(bar('Like').querySelectorAll('svg')).toHaveLength(1)
      expect(bar('Dislike').querySelectorAll('svg')).toHaveLength(1)
    }
    await user.click(bar('Like'))
    expect(bar('Like').querySelectorAll('svg')).toHaveLength(0)
  })

  it('shows only the formatted copy in Review: no draft boxes', () => {
    INITIAL.bodies = { m1: 'Some text' }
    setup({ view: 'review' })
    expect(document.querySelector('.wrDraftCards')).toBeNull()
  })
})
