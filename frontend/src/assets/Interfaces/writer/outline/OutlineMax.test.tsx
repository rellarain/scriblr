import { createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef, useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutlineNode, PlotNode } from '../../../../api/types'
import { nodesFromTemplate, type OutlineTemplate } from '../../../../lib/outlineTemplates'
import { __resetSettingsForTests } from '../../../../settings/settingsStore'
import { descendantsOf, buildChildIndex } from '../outlineTree'
import { cycleAwareness, movePlacement, placeValue, unplace } from '../plotPlacement'
import { base, outlineNode, plotNode } from '../plotTestWorkspace'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { PlotTray } from '../levels/PlotpointsTab'
import OutlineMax from './OutlineMax'
import { mockFetch } from '../../../../test/mockFetch'
import { makeWorkspace, type WorkspaceOverrides } from '../../../../test/makeWorkspace'
import { holdTile } from '../../../../test/tileDrag'

// The Outline level (with the Project level's Plotpoints tab beside it, where the tray now is) against a small stand-in workspace: the outline and plot live in state and the
// plotpoint placements are the real pure functions, so what the cards do is what the app does.

vi.mock('../useWordCounts', () => ({
  useWordCounts: () => ({ chapters: { c1: 12 }, books: { b: 12 }, nodes: { b: 12, c1: 12, act: 12, scene: 12, m1: 12 } }),
}))

beforeEach(() => {
  window.localStorage.clear()
  __resetSettingsForTests()
  mockFetch()
})

const OUTLINE: OutlineNode[] = [
  outlineNode('b', 'book', null, { title: 'Cold Harbor', chapterCountTarget: 10, wordCountGoal: 1000 }),
  outlineNode('a1', 'arc', 'b', { title: 'Thaw' }),
  outlineNode('c1', 'chapter', 'a1', { title: 'Ice Out' }),
  outlineNode('c2', 'chapter', 'a1', { title: 'The Harbor Master', order: 1 }),
  outlineNode('act', 'act', 'c1', { title: 'Act title' }),
  outlineNode('scene', 'scene', 'act'),
  outlineNode('m1', 'moment', 'scene', { synopsis: 'The pier freezes' }),
]
const PLOT: PlotNode[] = [
  plotNode('cat', 'category', null, { title: 'Romance', hue: 200 }),
  plotNode('line', 'plotline', 'cat', { title: 'The Smuggler' }),
  plotNode('pp1', 'plotpoint', 'line', { title: 'They meet', order: 0 }),
  plotNode('pp2', 'plotpoint', 'line', { title: 'A secret', order: 1 }),
]

function Harness({ activeChapterId = 'c1', outline = OUTLINE, actions }: {
  activeChapterId?: string | null; outline?: OutlineNode[]; actions: { openChapter: (id: string) => void; selectChapter: (id: string) => void }
}) {
  const [outlineNodes, setOutline] = useState<OutlineNode[]>(outline)
  const [plotNodes, setPlot] = useState<PlotNode[]>(PLOT)
  const [active, setActive] = useState<string | null>(activeChapterId)
  const [plotDrag, setPlotDrag] = useState<{ id: string; placementId: string | null } | null>(null)
  const counter = useRef(0)
  const outlineRef = useRef(outlineNodes)
  outlineRef.current = outlineNodes
  const plotRef = useRef(plotNodes)
  plotRef.current = plotNodes
  const byId = new Map(outlineNodes.map(n => [n.id, n]))

  const book = byId.get('b')!
  const w = makeWorkspace({
    activeBook: book, activeProjectId: 'p1', activeProject: { settings: { timeSystems: [], chapterWordCountTarget: 500 } },
    outlineNodes, plotNodes, plotNodeById: new Map(plotNodes.map(n => [n.id, n])),
    activeBookChapters: descendantsOf(buildChildIndex(outlineNodes), 'b').filter(n => n.kind === 'chapter'),
    activeChapterId: active, selectChapter: (id: string) => { actions.selectChapter(id); setActive(id) }, highlightedPointId: null,
    plotDragId: plotDrag?.id ?? null, plotDragPlacementId: plotDrag?.placementId ?? null,
    setPlotDragId: (id: string | null, placementId: string | null = null) => setPlotDrag(id ? { id, placementId } : null),
    saveStatus: { dirty: false, saving: false, error: undefined, lastSavedAt: null }, saveNow: vi.fn(async () => {}), saveCountdown: { nextSaveAt: null, wait: null }, history: { canUndo: () => false, canRedo: () => false, undo: () => {}, redo: () => {} },
    levelHueOf: () => 200, levelTintOf: () => 'hsl(200, 30%, 50%)', hueCentreOf: () => null, hueSliderOf: () => ({ hue: 200, centre: null, range: 360, onChange: vi.fn() }), setNodeHue: vi.fn(),
    moveOutlineNodeInto: vi.fn(), openChapter: actions.openChapter,
    addOutlineNode: (parentId: string | null, kind: OutlineNode['kind'], patch: Partial<OutlineNode> = {}, afterId?: string) => {
      const id = `new${++counter.current}`
      const after = afterId ? outlineRef.current.find(n => n.id === afterId) : undefined
      const order = after ? after.order + 0.5 : outlineRef.current.filter(n => n.parentId === parentId).length
      const next = [...outlineRef.current, outlineNode(id, kind, parentId, { title: '', order, ...patch })]
      outlineRef.current = next
      setOutline(next)
      return id
    },
    addFromTemplate: (parentId: string | null, template: OutlineTemplate) => {
      const id = `new${++counter.current}`
      const root = outlineNode(id, template.kind, parentId, { title: '', order: outlineRef.current.filter(n => n.parentId === parentId).length })
      const made = nodesFromTemplate(template, id, () => `new${++counter.current}`).map(m => outlineNode(m.id, m.kind, m.parentId, m))
      const next = [...outlineRef.current, root, ...made]
      outlineRef.current = next
      setOutline(next)
      return id
    },
    updateOutlineNode: (id: string, patch: Partial<OutlineNode>) => setOutline(prev => prev.map(n => (n.id === id ? { ...n, ...patch } : n))),
    deleteOutlineNode: (id: string) => setOutline(prev => {
      const gone = new Set([id, ...descendantsOf(buildChildIndex(prev), id).map(n => n.id)])
      return prev.filter(n => !gone.has(n.id))
    }),
    placePlotpoint: (id: string, target: string) => setPlot(prev => placeValue(prev, id, target, byId)),
    movePlotpointPlacement: (id: string, placementId: string, target: string) => setPlot(prev => movePlacement(prev, id, placementId, target, byId)),
    unplacePlotpoint: (id: string, placementId: string) => setPlot(prev => unplace(prev, id, placementId)),
    cyclePlotAwareness: (id: string, placementId: string) => setPlot(prev => cycleAwareness(prev, id, placementId)),
  })
  return <><PlotTray w={w} /><OutlineMax w={w} /></>
}

const setup = (activeChapterId: string | null = 'c1', outline?: OutlineNode[]) => {
  const openChapter = vi.fn()
  const selectChapter = vi.fn()
  const view = render(<Harness activeChapterId={activeChapterId} outline={outline} actions={{ openChapter, selectChapter }} />)
  return { openChapter, selectChapter, user: userEvent.setup(), ...view }
}

// The open chapter's card in the contents (a chapter that is not open is a card too, without the --active class), and the ids of the open ones.
const openCard = () => document.querySelector<HTMLElement>('.wrChapterCard--active')!
const openCards = () => Array.from(document.querySelectorAll('.wrChapterCard--active')).map(el => el.getAttribute('data-node'))
// What an open chapter holds sits under its header: the plotpoints placed on it, then its acts.
const PLACED = ':scope > .wrCardBody > .wrOutlineCards > .wrCardPoints'
const ACTS = ':scope > .wrCardBody > .wrOutlineCards > .wrChildren'
const card = (id: string) => document.querySelector<HTMLElement>(`[data-node="${id}"]`)!
// A card's own add button ("+ Act", ...): its text is the kind and nothing else.
const addButton = (within_: HTMLElement, kind: string) => within(within_).getAllByRole('button').find(b => b.textContent?.trim() === kind)!
// The chapter tabs at the book's edge (one each), and the arc tab.
const chapterTabs = () => within(screen.getByRole('navigation', { name: 'Arcs and chapters' })).getAllByRole('button', { name: /^Chapter \d+:/ })
const arcTab = () => screen.getByRole('button', { name: 'Arc 1: Thaw' })
// The tabs raised: one when the view is narrowed to an arc or a chapter, none at the book level (the whole book).
const tabsRaised = () => within(screen.getByRole('navigation', { name: 'Arcs and chapters' })).queryAllByRole('button', { pressed: true })
const typingIn = () => (document.activeElement as HTMLInputElement).getAttribute('aria-label')
const tray = () => screen.getByRole('complementary', { name: 'Plotpoints' })
// A plotpoint's tile in the tray, and the tiles of its placements in the cards.
const trayTile = (id: string) => tray().querySelector<HTMLElement>(`[data-point="${id}"]`)!
const boxedIn = (cardId: string, id: string) => card(cardId).querySelector<HTMLElement>(`.wrCardPoints [data-point="${id}"]`)

// jsdom has no DataTransfer: a stand-in carrying just what the handlers touch.
const dataTransfer = () => ({ effectAllowed: '', setData: vi.fn(), setDragImage: vi.fn() })
function drag(from: Element, to: Element) {
  const dt = dataTransfer()
  fireEvent(from, Object.assign(createEvent.dragStart(from), { dataTransfer: dt }))
  fireEvent(to, Object.assign(createEvent.dragOver(to), { dataTransfer: dt }))
  fireEvent(to, Object.assign(createEvent.drop(to), { dataTransfer: dt }))
  fireEvent(from, Object.assign(createEvent.dragEnd(from), { dataTransfer: dt }))
}

describe('Outline Max: the contents', () => {
  it("shows only the chapter picked by its tab: its card and what it holds, not the arc or the other chapters", async () => {
    const { user } = setup('c1')
    const nav = screen.getByRole('navigation', { name: 'Arcs and chapters contents' })
    expect(card('c1').getAttribute('aria-current')).toBe('true')
    expect(within(nav).queryByLabelText('Arc 1 title')).toBeNull()
    expect(card('c2')).toBeNull()
    expect(openCards()[0]).toBe('c1')
    expect(openCards()).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Chapter 2: The Harbor Master' }))
    expect(card('c2').getAttribute('aria-current')).toBe('true')
    expect(card('c1')).toBeNull()
    expect(openCards()[0]).toBe('c2')
    expect(document.querySelector('[data-node="m1"]')).toBeNull()
  })

  it("shows only the arc picked by its tab: the arc and each of its chapters' outlines", async () => {
    const { user } = setup('c1')
    await user.click(arcTab())
    const nav = screen.getByRole('navigation', { name: 'Arcs and chapters contents' })
    expect(arcTab().getAttribute('aria-pressed')).toBe('true')
    expect(within(nav).getByLabelText('Arc 1 title')).toHaveProperty('value', 'Thaw')
    expect(within(nav).getByLabelText('Chapter 1 title')).toBeTruthy()
    expect(within(nav).getByLabelText('Chapter 2 title')).toBeTruthy()
    expect(openCards()).toEqual(['c1', 'c2'])
    // No chapter tab is raised while the arc is: choosing one goes back to that chapter alone.
    expect(chapterTabs().every(t => t.getAttribute('aria-pressed') === 'false')).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Chapter 2: The Harbor Master' }))
    expect(arcTab().getAttribute('aria-pressed')).toBe('false')
    expect(within(nav).queryByLabelText('Arc 1 title')).toBeNull()
    expect(openCards()).toHaveLength(1)
  })

  it("goes back to the whole book's outline when the focused tab is chosen again, whether a chapter or an arc", async () => {
    const { user } = setup('c1')
    const nav = screen.getByRole('navigation', { name: 'Arcs and chapters contents' })
    const wholeBook = () => {
      expect(within(nav).getByLabelText('Arc 1 title')).toBeTruthy()
      expect(openCards()).toEqual(['c1', 'c2'])
      expect(chapterTabs().every(t => t.getAttribute('aria-pressed') === 'false')).toBe(true)
      expect(arcTab().getAttribute('aria-pressed')).toBe('false')
    }
    await user.click(screen.getByRole('button', { name: 'Chapter 1: Ice Out' })) // already the open chapter
    wholeBook()
    // Another tab focuses again, and its own tab chosen again returns to the whole.
    await user.click(screen.getByRole('button', { name: 'Chapter 2: The Harbor Master' }))
    expect(openCards()).toHaveLength(1)
    await user.click(arcTab())
    expect(arcTab().getAttribute('aria-pressed')).toBe('true')
    await user.click(arcTab())
    wholeBook()
    await user.click(arcTab())
    expect(arcTab().getAttribute('aria-pressed')).toBe('true')
  })

  it('opens a book on its first chapter when none is open', () => {
    setup(null)
    expect(openCards()[0]).toBe('c1')
  })

  it('unfolds the open chapter in the contents: its title, colour and trash', () => {
    setup('c1')
    const nav = screen.getByRole('navigation', { name: 'Arcs and chapters contents' })
    expect(within(nav).getByLabelText('Chapter 1 title')).toHaveProperty('value', 'Ice Out')
    expect(within(nav).getByLabelText('Chapter 1 colour')).toBeTruthy()
    expect(within(nav).queryByLabelText('Chapter 2 title')).toBeNull() // with one chapter focused, the others are not listed
  })

  it('edits the open chapter title and an arc title in place', async () => {
    const { user } = setup('c1')
    const title = screen.getByLabelText('Chapter 1 title')
    await user.clear(title)
    await user.type(title, 'Low Tide')
    expect(title).toHaveProperty('value', 'Low Tide')
    // The one place the title is: the card's header has no second copy of it.
    expect(screen.getAllByDisplayValue('Low Tide')).toHaveLength(1)
    expect(within(openCard()).queryByRole('heading')).toBeNull()
    await user.click(arcTab())
    const arc = screen.getByLabelText('Arc 1 title')
    await user.type(arc, ' II')
    expect(arc).toHaveProperty('value', 'Thaw II')
  })

  it('adds arcs and chapters from the contents buttons without focusing them: the view goes to the whole book', async () => {
    const { user, selectChapter } = setup('c1')
    const head = document.querySelector<HTMLElement>('.wrCtHead')!
    await user.click(addButton(head, 'Chapter'))
    expect(chapterTabs()).toHaveLength(3)
    // The new chapter is shown with the others (the book level, no tab raised), not made the open chapter.
    expect(openCards()).toEqual(['c1', 'c2', 'new1'])
    expect(tabsRaised()).toHaveLength(0)
    await user.click(addButton(head, 'Arc'))
    expect(screen.getAllByRole('button', { name: /^Arc \d+:/ })).toHaveLength(2)
    expect(tabsRaised()).toHaveLength(0)
    expect(selectChapter).not.toHaveBeenCalled()
  })

  it('deletes the open chapter after asking, with everything in it', async () => {
    const { user } = setup('c1')
    const detail = openCard().querySelector<HTMLElement>(':scope > .wrCardFoot--tools')!
    await user.click(within(detail).getByRole('button', { name: 'Delete' }))
    expect(within(detail).getByText(/Delete Chapter 1 and everything in it\?/)).toBeTruthy()
    await user.click(within(detail).getByRole('button', { name: 'Confirm' }))
    expect(card('c1')).toBeNull()
    expect(card('m1')).toBeNull()
  })

  it('creates a sibling chapter on Enter in a chapter title: the cursor goes to it, the book is shown, and nothing is focused', async () => {
    const { user, selectChapter } = setup('c1')
    // Narrowed to Chapter 1 (the open chapter) alone: Enter widens the view to the whole book, so the new chapter is on view.
    expect(card('c2')).toBeNull()
    await user.click(screen.getByLabelText('Chapter 1 title'))
    await user.keyboard('{Enter}')
    expect(chapterTabs()).toHaveLength(3)
    expect(openCards()).toEqual(['c1', 'new1', 'c2']) // the new chapter comes after Chapter 1
    expect(tabsRaised()).toHaveLength(0)
    await waitFor(() => expect(typingIn()).toBe('Chapter 2 title'))
    expect(selectChapter).not.toHaveBeenCalled()
  })

  it('keeps the whole book on Enter when it is already shown (a focused tab pressed again)', async () => {
    const { user, selectChapter } = setup('c1')
    await user.click(screen.getByRole('button', { name: 'Chapter 1: Ice Out' })) // the focused tab again: the book level
    expect(tabsRaised()).toHaveLength(0)
    expect(openCards()).toEqual(['c1', 'c2'])
    selectChapter.mockClear()
    await user.click(screen.getByLabelText('Chapter 2 title'))
    await user.keyboard('{Enter}')
    expect(openCards()).toEqual(['c1', 'c2', 'new1'])
    expect(tabsRaised()).toHaveLength(0)
    await waitFor(() => expect(typingIn()).toBe('Chapter 3 title'))
    expect(selectChapter).not.toHaveBeenCalled()
  })

  it('goes back to the whole book when something is added while an arc is focused: a chapter in it, or a new arc', async () => {
    const { user, selectChapter } = setup('c1')
    await user.click(arcTab())
    expect(tabsRaised().map(t => t.getAttribute('aria-label'))).toEqual(['Arc 1: Thaw'])
    selectChapter.mockClear()

    // Shift+Enter in the arc title: a new chapter in it.
    await user.click(screen.getByLabelText('Arc 1 title'))
    await user.keyboard('{Shift>}{Enter}{/Shift}')
    expect(chapterTabs()).toHaveLength(3)
    expect(tabsRaised()).toHaveLength(0)
    await waitFor(() => expect(typingIn()).toBe('Chapter 3 title'))

    // Focus the arc again, then Ctrl+Enter in a chapter of it: a new arc after it.
    await user.click(arcTab())
    selectChapter.mockClear()
    await user.click(screen.getByLabelText('Chapter 1 title'))
    await user.keyboard('{Control>}{Enter}{/Control}')
    expect(screen.getAllByRole('button', { name: /^Arc \d+:/ })).toHaveLength(2)
    expect(tabsRaised()).toHaveLength(0)
    await waitFor(() => expect(typingIn()).toBe('Arc 2 title'))
    expect(selectChapter).not.toHaveBeenCalled()
  })

  it('does the same for the + Chapter button in an arc while the arc is focused', async () => {
    const { user, selectChapter } = setup('c1')
    await user.click(arcTab())
    selectChapter.mockClear()
    await user.click(addButton(card('a1').querySelector<HTMLElement>(':scope > .wrCardFoot--tools')!, 'Chapter'))
    expect(chapterTabs()).toHaveLength(3)
    expect(tabsRaised()).toHaveLength(0)
    expect(selectChapter).not.toHaveBeenCalled()
  })

  it('still opens the first chapter added to a book with none (a book always has an open chapter)', async () => {
    const { user, selectChapter } = setup(null, [OUTLINE[0]])
    expect(screen.queryAllByRole('button', { name: /^Chapter \d+:/ })).toHaveLength(0)
    await user.click(addButton(document.querySelector<HTMLElement>('.wrCtHead')!, 'Chapter'))
    expect(chapterTabs()).toHaveLength(1)
    expect(selectChapter).toHaveBeenCalledWith('new1')
    expect(openCards()).toEqual(['new1'])
  })
})

describe('Outline Max: the open chapter', () => {
  it('shows what is in it as cards, numbering acts, scenes and moments inside it', () => {
    setup('c1')
    expect(openCard().querySelector('[data-node="m1"]')).not.toBeNull()
    expect(within(openCard()).getByText('Moment 1')).toBeTruthy()
    expect(openCard().querySelector(':scope > .wrCardHead .wrNumBadge')?.textContent).toBe('1')
  })

  it("shows each card's draft word count, and the chapter's among its counts", () => {
    setup('c1')
    expect(within(card('m1')).getByText('12 words')).toBeTruthy()
    expect(within(openCard().querySelector<HTMLElement>(':scope > .wrNodeStats')!).getByText('12 words')).toBeTruthy()
  })

  it('edits synopses in place', async () => {
    const { user } = setup('c1')
    const synopsis = within(card('m1')).getByPlaceholderText('Moment synopsis')
    await user.type(synopsis, '!')
    expect(synopsis).toHaveProperty('value', 'The pier freezes!')
  })

  it('adds an act, a scene and a moment from the buttons', async () => {
    const { user } = setup('c1')
    await user.click(addButton(openCard(), 'Act'))
    expect(openCard().querySelectorAll('.wrActCard')).toHaveLength(2)
    await user.click(addButton(card('act'), 'Scene'))
    expect(card('act').querySelectorAll('.wrSceneCard')).toHaveLength(2)
    await user.click(addButton(card('scene'), 'Moment'))
    expect(card('scene').querySelectorAll('.wrMomentCard')).toHaveLength(2)
  })

  it('writes the chapter from its pencil', async () => {
    const { user, openChapter } = setup('c1')
    await user.click(within(openCard()).getByRole('button', { name: 'Write chapter 1' }))
    expect(openChapter).toHaveBeenCalledWith('c1')
  })
})

describe('Outline Max: the page edges and tabs', () => {
  it('stand at the right of the cover: a tab for each arc and chapter, the open chapter raised', () => {
    setup('c1')
    const tabs = screen.getByRole('navigation', { name: 'Arcs and chapters' })
    expect(document.querySelectorAll('.wrEdgeLeaves i').length).toBeGreaterThanOrEqual(10)
    expect(within(tabs).getByRole('button', { name: 'Arc 1: Thaw' })).toBeTruthy()
    expect(within(tabs).getByRole('button', { name: 'Chapter 1: Ice Out' }).getAttribute('aria-pressed')).toBe('true')
    expect(within(tabs).getByRole('button', { name: 'Chapter 2: The Harbor Master' }).getAttribute('aria-pressed')).toBe('false')
  })

  it("open a chapter from its tab, the first chapter of an arc from the arc tab; the tabs have no plus tab (chapters are added from the contents)", async () => {
    const { user } = setup('c1')
    await user.click(screen.getByRole('button', { name: 'Chapter 2: The Harbor Master' }))
    expect(openCards()[0]).toBe('c2')
    await user.click(screen.getByRole('button', { name: 'Arc 1: Thaw' }))
    expect(openCards()[0]).toBe('c1')
    const tabs = screen.getByRole('navigation', { name: 'Arcs and chapters' })
    expect(within(tabs).queryByRole('button', { name: 'Add chapter' })).toBeNull()
    expect(within(tabs).getAllByRole('button')).toHaveLength(chapterTabs().length + 1) // the chapters' tabs and the one arc's
  })
})

describe('Outline Max: dragging cards', () => {
  it('opens only the gaps a card of that kind belongs in: an act goes among the chapter acts', () => {
    setup('c1')
    const held = holdTile(card('act').querySelector<HTMLElement>('.wrGrip')!, { x: 2000, y: 2000 })
    const openGaps = (list: Element | null) => Array.from(list?.children ?? []).filter(el => el.classList.contains('wrDropGap--open')).length
    expect(openGaps(openCard().querySelector(ACTS))).toBeGreaterThan(0)
    held.cancel()
  })

  it("opens only the gaps a chapter belongs in, in a focused arc: among its chapters, not into a chapter", async () => {
    const { user } = setup('c1')
    await user.click(arcTab())
    const held = holdTile(card('c2').querySelector<HTMLElement>('.wrGrip')!, { x: 2000, y: 2000 })
    const openGaps = (list: Element | null) => Array.from(list?.children ?? []).filter(el => el.classList.contains('wrDropGap--open')).length
    const listOf = (el: Element) => Array.from(el.children).find(c => c.classList.contains('wrChildren')) ?? null
    expect(openGaps(listOf(card('a1')))).toBeGreaterThan(0)
    // Not into the chapter it is among: its own list of acts takes no chapter.
    expect(openGaps(card('c1').querySelector(ACTS))).toBe(0)
    held.cancel()
  })

  it("has no grip on the arc or chapter it is focused on (it has no siblings to move among)", async () => {
    const { user } = setup('c1')
    expect(card('c1').querySelector(':scope > .wrCardHead .wrGrip')).toBeNull()
    await user.click(arcTab())
    expect(card('a1').querySelector(':scope > .wrCardHead .wrGrip')).toBeNull()
    expect(card('c2').querySelector(':scope > .wrCardHead .wrGrip')).not.toBeNull()
  })
})

describe('Outline Max: plotpoints', () => {
  it('lists the plotpoints in the tray (the Project level tab)', () => {
    setup('c1')
    expect(within(tray()).getByText('They meet')).toBeTruthy()
    expect(within(tray()).getByText('A secret')).toBeTruthy()
    expect(within(tray()).getByText('2')).toBeTruthy()
  })

  it('places a plotpoint dragged from the tray onto a moment, boxes it in the card with its eye, and keeps it in the tray with a counter', () => {
    setup('c1')
    expect(within(trayTile('pp1')).queryByText('×1')).toBeNull()
    drag(trayTile('pp1'), card('m1'))
    expect(trayTile('pp1')).not.toBeNull()
    expect(within(trayTile('pp1')).getByLabelText('Placed once').textContent).toBe('×1')
    const boxed = boxedIn('m1', 'pp1')!
    expect(boxed).not.toBeNull()
    expect(within(boxed).getByRole('button', { name: /Front-stage/i })).toBeTruthy() // the awareness eye, on a moment
    expect(within(boxed).queryByText(/ of /)).toBeNull() // one placement: no "1 of 1"
  })

  it('places the same plotpoint in several places, each its own tile with its place among them, and counts them', () => {
    setup('c1')
    drag(trayTile('pp1'), card('m1'))
    drag(trayTile('pp1'), openCard())
    drag(trayTile('pp1'), card('act'))
    expect(within(trayTile('pp1')).getByLabelText('Placed 3 times').textContent).toBe('×3')
    // In story order: the chapter, the act, then the moment.
    expect(within(openCard().querySelector<HTMLElement>(PLACED + ' [data-point="pp1"]')!).getByText('1 of 3')).toBeTruthy()
    expect(within(boxedIn('act', 'pp1')!).getByText('2 of 3')).toBeTruthy()
    expect(within(boxedIn('m1', 'pp1')!).getByText('3 of 3')).toBeTruthy()
    // Each has its own awareness: only the one on the moment has an eye.
    expect(boxedIn('m1', 'pp1')!.querySelector('.wrEye')).not.toBeNull()
    expect(boxedIn('act', 'pp1')!.querySelector('.wrEye')).toBeNull()
  })

  it('is not placed twice on the same node: dropping a plotpoint where it already is changes nothing', () => {
    setup('c1')
    drag(trayTile('pp1'), card('m1'))
    drag(trayTile('pp1'), card('m1'))
    expect(card('m1').querySelectorAll('.wrCardPoints [data-point="pp1"]')).toHaveLength(1)
    expect(within(trayTile('pp1')).getByLabelText('Placed once')).toBeTruthy()
  })

  it('moves a placement dragged from a card to another card, instead of placing the plotpoint again', () => {
    setup('c1')
    drag(trayTile('pp1'), card('m1'))
    drag(boxedIn('m1', 'pp1')!, card('act'))
    expect(boxedIn('m1', 'pp1')).toBeNull()
    expect(boxedIn('act', 'pp1')).not.toBeNull()
    expect(within(trayTile('pp1')).getByLabelText('Placed once')).toBeTruthy()
    // Moved off a moment, it has no awareness.
    expect(boxedIn('act', 'pp1')!.querySelector('.wrEye')).toBeNull()
  })

  it('narrows the tray to what is still to place with its switch, and the choice is remembered', async () => {
    const { user, unmount } = setup('c1')
    drag(trayTile('pp1'), card('m1'))
    expect(within(tray()).getByText('2')).toBeTruthy()
    await user.click(within(tray()).getByRole('switch', { name: 'Still to place' }))
    expect(within(tray()).getByText('1')).toBeTruthy()
    expect(trayTile('pp1')).toBeNull()
    expect(trayTile('pp2')).not.toBeNull()
    unmount()
    setup('c1')
    expect(within(tray()).getByRole('switch', { name: 'Still to place' })).toHaveProperty('checked', true)
  })

  it('places one on the chapter (no eye there) and on an act', () => {
    setup('c1')
    drag(trayTile('pp1'), openCard())
    drag(trayTile('pp2'), card('act'))
    expect(openCard().querySelector(':scope > .wrCardBody > .wrOutlineCards > .wrCardPoints [data-point="pp1"]')).not.toBeNull()
    expect(card('act').querySelector('.wrCardPoints [data-point="pp2"]')).not.toBeNull()
    expect(openCard().querySelector(':scope > .wrCardBody > .wrOutlineCards > .wrCardPoints .wrEye')).toBeNull()
  })

  it("folds a chapter's card up to its header from the chevron in its top right corner, and remembers it", async () => {
    const { user, unmount } = setup('c1')
    drag(trayTile('pp1'), openCard())
    const head = () => openCard().querySelector<HTMLElement>(':scope > .wrCardHead')!
    // The chevron is the last thing in the header, after the Write pencil: the card's top right corner.
    expect(within(head()).getAllByRole('button').map(b => b.getAttribute('aria-label'))).toEqual(['Write chapter 1', 'Collapse chapter 1'])
    expect(within(openCard()).getByDisplayValue('Act title')).toBeTruthy()
    expect(openCard().querySelector(PLACED + ' [data-point="pp1"]')).not.toBeNull()
    expect(addButton(openCard(), 'Act')).toBeTruthy()
    // Open, the card's footer has its colour and its trash.
    expect(screen.getByLabelText('Chapter 1 colour')).toBeTruthy()
    expect(openCard().querySelector(':scope > .wrCardFoot--tools')).not.toBeNull()

    await user.click(within(head()).getByRole('button', { name: 'Collapse chapter 1' }))
    // Folded, the header and the counts are left (the title still edits in place): no plotpoints, acts, + Act, colour or trash.
    expect(within(openCard()).queryByDisplayValue('Act title')).toBeNull()
    expect(openCard().querySelector('.wrCardPoints')).toBeNull()
    expect(within(openCard()).getAllByRole('button').find(b => b.textContent?.trim() === 'Act')).toBeUndefined()
    expect(screen.queryByLabelText('Chapter 1 colour')).toBeNull()
    expect(openCard().querySelector(':scope > .wrCardFoot--tools')).toBeNull()
    expect(screen.getByLabelText('Chapter 1 title')).toHaveProperty('value', 'Ice Out')
    // The counts, with the plotpoints placed on the chapter (no longer boxed in it).
    expect(within(openCard()).getByText('1 act')).toBeTruthy()
    expect(within(openCard()).getByText('1 plotpoint')).toBeTruthy()
    expect(within(head()).getByRole('button', { name: 'Expand chapter 1' }).getAttribute('aria-expanded')).toBe('false')
    // The writing button still works folded.
    expect(within(head()).getByRole('button', { name: 'Write chapter 1' })).toBeTruthy()

    // It is remembered across a reload of the page.
    unmount()
    setup('c1')
    expect(within(openCard()).queryByDisplayValue('Act title')).toBeNull()
    expect(openCard().querySelector(':scope > .wrCardFoot--tools')).toBeNull()
    expect(within(openCard()).getByRole('button', { name: 'Expand chapter 1' })).toBeTruthy()

    await user.click(within(openCard()).getByRole('button', { name: 'Expand chapter 1' }))
    expect(within(openCard()).getByDisplayValue('Act title')).toBeTruthy()
    expect(addButton(openCard(), 'Act')).toBeTruthy()
    expect(screen.getByLabelText('Chapter 1 colour')).toBeTruthy()
  })

  it('takes a placement away from its x, or when its tile is dragged back to the tray, and the plotpoint stays in the tray with its other placements', async () => {
    const { user } = setup('c1')
    drag(trayTile('pp1'), card('m1'))
    drag(trayTile('pp1'), card('act'))
    await user.click(within(card('m1')).getByRole('button', { name: 'Unassign They meet' }))
    expect(boxedIn('m1', 'pp1')).toBeNull()
    expect(boxedIn('act', 'pp1')).not.toBeNull()
    expect(within(trayTile('pp1')).getByLabelText('Placed once')).toBeTruthy()

    drag(trayTile('pp2'), card('scene'))
    drag(boxedIn('scene', 'pp2')!, tray())
    expect(trayTile('pp2')).not.toBeNull()
    expect(boxedIn('scene', 'pp2')).toBeNull()
    expect(within(trayTile('pp2')).queryByLabelText(/Placed/)).toBeNull()
    // A plotpoint dragged from the tray and dropped on the tray does nothing.
    drag(trayTile('pp1'), tray())
    expect(boxedIn('act', 'pp1')).not.toBeNull()
  })

  it('counts what is left to place with the switch on, and says so when every plotpoint has a place', async () => {
    const { user } = setup('c1')
    await user.click(within(tray()).getByRole('switch', { name: 'Still to place' }))
    drag(trayTile('pp1'), card('m1'))
    expect(within(tray()).getByText('1')).toBeTruthy()
    drag(trayTile('pp2'), card('m1'))
    expect(within(tray()).getByText(/Every plotpoint has a place/)).toBeTruthy()
  })
})

describe('Outline Max: the book editor and the draft stats', () => {
  it("is a strip with the book title and the level's tabs, and the Settings tab opens its fields", async () => {
    const { user } = setup('c1')
    const editor = screen.getByRole('complementary', { name: 'Book cover' })
    expect(within(editor).getByText('Cold Harbor')).toBeTruthy()
    expect(within(editor).queryByLabelText('Book title')).toBeNull()
    const names = within(within(editor).getByRole('toolbar', { name: 'Tabs' })).getAllByRole('button').map(b => b.getAttribute('aria-label'))
    expect(names).toEqual(['Book outline', 'Book details']) // Publish is WUI v2; Help and Settings open the column at the level's right (SR3, SC1)
    expect(within(editor).getByRole('button', { name: 'Settings' })).toHaveAttribute('aria-expanded', 'false')
    await user.click(within(editor).getByRole('button', { name: 'Settings' }))
    const col = screen.getByRole('region', { name: 'Settings' })
    expect(col).toHaveClass('sideCol')
    expect(editor).not.toContainElement(col) // beside the cover, not in it
    const title = within(col).getByLabelText('Book title')
    await user.type(title, '!')
    expect(title).toHaveProperty('value', 'Cold Harbor!')
    expect(within(col).getByLabelText('Book colour')).toBeTruthy()
    expect(within(col).queryByText('Colour')).toBeNull() // the slider has no label over it
    expect(screen.getByRole('progressbar', { name: 'Word goal progress' }).getAttribute('aria-valuenow')).toBe('1') // 12 of 1,000
  })

  it("edits the book's preview formatting under Settings, and resets it to the defaults", async () => {
    const { user } = setup('c1')
    const editor = screen.getByRole('complementary', { name: 'Book cover' })
    await user.click(within(editor).getByRole('button', { name: 'Settings' }))
    const col = screen.getByRole('region', { name: 'Settings' })
    const size = within(col).getByLabelText('Font size') as HTMLInputElement
    expect(size.value).toBe('17')
    expect((within(col).getByRole('button', { name: /Reset to the defaults/ }) as HTMLButtonElement).disabled).toBe(true)
    await user.clear(size)
    await user.type(size, '21')
    expect((within(col).getByLabelText('Font size') as HTMLInputElement).value).toBe('21')
    await user.click(within(col).getByRole('button', { name: 'Italic' }))
    expect(within(col).getByRole('button', { name: 'Italic' }).getAttribute('aria-pressed')).toBe('true')
    await user.selectOptions(within(col).getByLabelText('Preview font'), 'mono')
    expect((within(col).getByLabelText('Preview font') as HTMLSelectElement).value).toBe('mono')
    // Out-of-range values are held to the limits.
    const spacing = within(col).getByLabelText('Line spacing') as HTMLInputElement
    await user.clear(spacing)
    await user.type(spacing, '9')
    await user.tab() // leaving the field holds it to the limits
    expect(Number((within(col).getByLabelText('Line spacing') as HTMLInputElement).value)).toBe(3)

    // The paragraph indent is a whole number of spaces, from 0 to 16 (it is measured in em by no label any more).
    expect(within(col).queryByLabelText('Paragraph indent (em)')).toBeNull()
    const indent = within(col).getByLabelText('Paragraph indent (spaces)') as HTMLInputElement
    expect(indent.value).toBe('0')
    await user.clear(indent)
    await user.type(indent, '5')
    expect((within(col).getByLabelText('Paragraph indent (spaces)') as HTMLInputElement).value).toBe('5')
    await user.clear(indent)
    await user.type(indent, '40')
    await user.tab()
    expect(Number((within(col).getByLabelText('Paragraph indent (spaces)') as HTMLInputElement).value)).toBe(16)

    await user.click(within(col).getByRole('button', { name: /Reset to the defaults/ }))
    expect((within(col).getByLabelText('Font size') as HTMLInputElement).value).toBe('17')
    expect((within(col).getByLabelText('Paragraph indent (spaces)') as HTMLInputElement).value).toBe('0')
    expect(within(col).getByRole('button', { name: 'Italic' }).getAttribute('aria-pressed')).toBe('false')
  })

  it("opens and closes the stats (on the cover) and the chapter's cards with their tabs", async () => {
    const { user } = setup('c1')
    const editor = screen.getByRole('complementary', { name: 'Book cover' })
    expect(screen.getByRole('region', { name: 'Draft stats' })).toBeTruthy()
    expect(openCard().querySelector('.wrCardBody')).not.toBeNull()

    await user.click(within(editor).getByRole('button', { name: 'Book details' }))
    expect(screen.queryByRole('region', { name: 'Draft stats' })).toBeNull()
    await user.click(within(editor).getByRole('button', { name: 'Book outline' }))
    // Without the outline the chapter's card is its header and its colour and trash: no acts, scenes, moments, plotpoints or + Act.
    expect(openCard()).not.toBeNull()
    expect(openCard().querySelector('.wrCardBody')).toBeNull()
    expect(card('act')).toBeNull()
    expect(within(openCard()).getAllByRole('button').find(b => b.textContent?.trim() === 'Act')).toBeUndefined()
    expect(screen.getByLabelText('Chapter 1 colour')).toBeTruthy()
    await user.click(within(editor).getByRole('button', { name: 'Book outline' }))
    expect(openCard().querySelector('.wrCardBody')).not.toBeNull()
  })

  it('has no New chapter button in the header: chapters are added from the outline itself', () => {
    setup('c1')
    expect(within(screen.getByRole('complementary', { name: 'Book cover' })).queryByRole('button', { name: 'New chapter' })).toBeNull()
  })

  it("shows the book's words and chapters against their goals, and each chapter's words", () => {
    setup('c1')
    const stats = screen.getByRole('region', { name: 'Draft stats' })
    expect(within(stats).getByText('12 of 1,000')).toBeTruthy()
    expect(within(stats).getByText('2 of 10')).toBeTruthy()
    const chapters = within(within(stats).getByRole('list', { name: 'Words in each chapter' })).getAllByRole('listitem')
    expect(chapters.map(li => li.textContent)).toEqual(['1 · Ice Out12 words of 500', '2 · The Harbor Master0 words of 500'])
  })
})

describe('Outline Max: the arc and chapter cards', () => {
  it('has one card for a chapter: its number, its title edited in place, its tools and its counts', () => {
    setup('c1')
    expect(document.querySelectorAll('.wrChapterCard[data-node="c1"]')).toHaveLength(1)
    // The contents' row and the banner that was under it are one card now.
    expect(document.querySelector('.wrCtRow, .wrChapterBanner, .wrCtDetail')).toBeNull()
    const head = openCard().querySelector<HTMLElement>(':scope > .wrCardHead')!
    expect(head.querySelector('.wrNumBadge')?.textContent).toBe('1')
    expect(within(head).getByLabelText('Chapter 1 title')).toHaveProperty('value', 'Ice Out')
    const counts = Array.from(openCard().querySelectorAll(':scope > .wrNodeStats span')).map(span => span.textContent)
    expect(counts).toEqual(['1 act', '1 scene', '1 moment', '12 words'])
  })

  it('puts what a chapter can add, its colour and its trash in its footer', () => {
    setup('c1')
    const foot = openCard().querySelector<HTMLElement>(':scope > .wrCardFoot--tools')!
    expect(addButton(foot, 'Act')).toBeTruthy()
    expect(within(foot).getByLabelText('Chapter 1 colour')).toBeTruthy()
    expect(within(foot).getByRole('button', { name: 'Delete' })).toBeTruthy()
  })

  it('has one card for an arc too: its number, title and counts, its chapters inside, and a footer with + Chapter, its colour and its trash', async () => {
    const { user } = setup('c1')
    await user.click(arcTab())
    const arc = card('a1')
    const head = arc.querySelector<HTMLElement>(':scope > .wrCardHead')!
    expect(head.querySelector('.wrNumBadge')?.textContent).toBe('1')
    expect(within(head).getByLabelText('Arc 1 title')).toHaveProperty('value', 'Thaw')
    expect(Array.from(arc.querySelectorAll(':scope > .wrNodeStats span')).map(span => span.textContent)).toEqual(['2 chapters', '0 words'])
    expect(arc.querySelectorAll(':scope > .wrChildren > .wrChapterCard')).toHaveLength(2)
    const foot = arc.querySelector<HTMLElement>(':scope > .wrCardFoot--tools')!
    expect(addButton(foot, 'Chapter')).toBeTruthy()
    expect(within(foot).getByLabelText('Arc 1 colour')).toBeTruthy()
    expect(within(foot).getByRole('button', { name: 'Delete' })).toBeTruthy()
  })

  it("folds an arc's chapters up from its chevron, and remembers it", async () => {
    const { user, unmount } = setup('c1')
    await user.click(arcTab())
    await user.click(within(card('a1')).getByRole('button', { name: 'Collapse arc 1' }))
    expect(card('c1')).toBeNull()
    expect(card('a1').querySelector(':scope > .wrCardFoot--tools')).toBeNull()
    expect(within(card('a1')).getByText('2 chapters')).toBeTruthy()
    expect(within(card('a1')).getByRole('button', { name: 'Expand arc 1' }).getAttribute('aria-expanded')).toBe('false')

    unmount()
    const again = setup('c1')
    await again.user.click(arcTab())
    expect(card('c1')).toBeNull()
    await again.user.click(within(card('a1')).getByRole('button', { name: 'Expand arc 1' }))
    expect(card('c1')).not.toBeNull()
    expect(card('a1').querySelector(':scope > .wrCardFoot--tools')).not.toBeNull()
  })

  it('takes a plotpoint dropped on any chapter card of the arc, not only the first', async () => {
    const { user } = setup('c1')
    await user.click(arcTab())
    drag(trayTile('pp2'), card('c2'))
    expect(card('c2').querySelector(PLACED + ' [data-point="pp2"]')).not.toBeNull()
    expect(within(trayTile('pp2')).getByLabelText('Placed once')).toBeTruthy()
  })
})

describe('OutlineMax: chapter templates', () => {
  it("saves an open chapter's shape from its tools, and starts a new chapter from it under + Chapter", async () => {
    const { user } = setup('c1')
    await user.click(within(openCard()).getByRole('button', { name: 'Save chapter 1 as a template' }))
    const dialog = screen.getByRole('dialog', { name: 'Save Chapter 1 as a template' })
    expect(within(dialog).getByRole('checkbox', { name: 'Acts, scenes and moments' })).toBeTruthy()
    expect(within(dialog).getByText('Act 1 · Act title · 1 scene')).toBeTruthy()
    await user.clear(within(dialog).getByLabelText('Template name'))
    await user.type(within(dialog).getByLabelText('Template name'), 'One act{Enter}')
    expect(screen.queryByRole('dialog')).toBeNull()

    const contents = screen.getByRole('navigation', { name: 'Arcs and chapters contents' })
    const head = contents.querySelector('.wrCtHead') as HTMLElement
    await user.click(within(head).getByRole('button', { name: /From a template/ }))
    await user.click(within(head).getByRole('menuitem', { name: /One act/ }))
    // The new chapter is the book's own, last of its chapters: Chapter 3.
    expect(screen.getByRole('textbox', { name: 'Chapter 3 title' })).toBeTruthy()
  })
})
