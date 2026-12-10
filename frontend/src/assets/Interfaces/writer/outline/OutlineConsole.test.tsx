import { act, createEvent, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef, useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutlineNode, PlotNode } from '../../../../api/types'
import { __resetSettingsForTests } from '../../../../settings/settingsStore'
import { buildChildIndex, descendantsOf } from '../outlineTree'
import { cycleAwareness, movePlacement, placeValue, unplace } from '../plotPlacement'
import { outlineNode, plotNode } from '../plotTestWorkspace'
import { mockFetch } from '../../../../test/mockFetch'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import OutlineConsole from './OutlineConsole'

// The Outline console (the four consoles, R4) against a small stand-in workspace: the outline and the plot live in state, and the placements are the
// real pure functions, so what the cards do is what the app does.

vi.mock('../useWordCounts', () => ({
  useWordCounts: () => ({ chapters: { c1: 12 }, books: { b: 12 }, nodes: { b: 12, c1: 12, act: 12, scene: 12, m1: 12 } }),
}))

beforeEach(() => {
  window.localStorage.clear()
  __resetSettingsForTests()
  mockFetch()
})

const OUTLINE: OutlineNode[] = [
  outlineNode('s', 'series', null, { title: 'The Saga' }),
  outlineNode('b', 'book', 's', { title: 'Cold Harbor', synopsis: 'A town that freezes.', chapterCountTarget: 10, wordCountGoal: 1000, plotlineIds: ['line'] }),
  outlineNode('a1', 'arc', 'b', { title: 'Thaw' }),
  outlineNode('c1', 'chapter', 'a1', { title: 'Ice Out' }),
  outlineNode('c2', 'chapter', 'a1', { title: 'The Harbor Master', order: 1 }),
  outlineNode('act', 'act', 'c1', { title: 'Act title' }),
  outlineNode('scene', 'scene', 'act'),
  outlineNode('m1', 'moment', 'scene', { synopsis: 'The pier freezes' }),
  outlineNode('b2', 'book', null, { title: 'Loose Book', order: 1 }),
]
const PLOT: PlotNode[] = [
  plotNode('cat', 'category', null, { title: 'Romance', hue: 200, body: 'Two people, slowly.', keywords: ['love'] }),
  plotNode('line', 'plotline', 'cat', { title: 'The Smuggler', body: 'He runs the boats.' }),
  plotNode('line2', 'plotline', 'cat', { title: 'The Keeper', order: 1 }),
  plotNode('pp1', 'plotpoint', 'line', { title: 'They meet', order: 0 }),
  plotNode('pp2', 'plotpoint', 'line', { title: 'A secret', order: 1 }),
]

interface Spies { openChapter: ReturnType<typeof vi.fn>; selectChapter: ReturnType<typeof vi.fn>; deleteOutlineNode: ReturnType<typeof vi.fn> }

function Harness({ activeChapterId = null, activeBookId = null, spies, onW }: { activeChapterId?: string | null; activeBookId?: string | null; spies: Spies; onW?: (w: ReturnType<typeof makeWorkspace>) => void }) {
  const [outlineNodes, setOutline] = useState<OutlineNode[]>(OUTLINE)
  const [plotNodes, setPlot] = useState<PlotNode[]>(PLOT)
  const [active, setActive] = useState<string | null>(activeChapterId)
  const [plotDrag, setPlotDrag] = useState<{ id: string; placementId: string | null } | null>(null)
  const counter = useRef(0)
  const outlineRef = useRef(outlineNodes)
  outlineRef.current = outlineNodes
  const byId = new Map(outlineNodes.map(n => [n.id, n]))
  const children = new Map<string | null, PlotNode[]>()
  for (const n of plotNodes) children.set(n.parentId, [...(children.get(n.parentId) ?? []), n])
  const books = outlineNodes.filter(n => n.kind === 'book')
  const w = makeWorkspace({
    activeProjectId: 'p1', activeProject: { settings: { timeSystems: [], chapterWordCountTarget: 500 } }, outlineStatus: 'idle',
    outlineNodes, books, plotNodes, plotNodeById: new Map(plotNodes.map(n => [n.id, n])), plotChildrenByParentId: children, projectHue: 200,
    activeChapterId: active, activeBookId: active ? 'b' : activeBookId, activeBook: byId.get('b'),
    activeBookChapters: descendantsOf(buildChildIndex(outlineNodes), 'b').filter(n => n.kind === 'chapter'),
    selectChapter: (id: string) => { spies.selectChapter(id); setActive(id) }, openChapter: spies.openChapter, highlightedPointId: null,
    plotDragId: plotDrag?.id ?? null, plotDragPlacementId: plotDrag?.placementId ?? null,
    setPlotDragId: (id: string | null, placementId: string | null = null) => setPlotDrag(id ? { id, placementId } : null),
    levelHueOf: () => 200, levelTintOf: () => 'hsl(200, 30%, 50%)', levelFillOf: () => 'hsl(200, 60%, 40%)', hueCentreOf: () => null,
    hueSliderOf: () => ({ hue: 200, centre: null, range: 360, onChange: vi.fn() }), setNodeHue: vi.fn(), moveOutlineNodeInto: vi.fn(),
    addOutlineNode: (parentId: string | null, kind: OutlineNode['kind'], patch: Partial<OutlineNode> = {}, afterId?: string) => {
      const id = `new${++counter.current}`
      const after = afterId ? outlineRef.current.find(n => n.id === afterId) : undefined
      const order = after ? after.order + 0.5 : outlineRef.current.filter(n => n.parentId === parentId).length
      const next = [...outlineRef.current, outlineNode(id, kind, parentId, { title: '', order, ...patch })]
      outlineRef.current = next
      setOutline(next)
      return id
    },
    updateOutlineNode: (id: string, patch: Partial<OutlineNode>) => setOutline(prev => prev.map(n => (n.id === id ? { ...n, ...patch } : n))),
    deleteOutlineNode: (id: string) => { spies.deleteOutlineNode(id); setOutline(prev => { const gone = new Set([id, ...descendantsOf(buildChildIndex(prev), id).map(n => n.id)]); return prev.filter(n => !gone.has(n.id)) }) },
    deleteSeries: (id: string) => setOutline(prev => prev.filter(n => n.id !== id).map(n => (n.parentId === id ? { ...n, parentId: null } : n))),
    placePlotpoint: (id: string, target: string) => setPlot(prev => placeValue(prev, id, target, byId)),
    movePlotpointPlacement: (id: string, placementId: string, target: string) => setPlot(prev => movePlacement(prev, id, placementId, target, byId)),
    unplacePlotpoint: (id: string, placementId: string) => setPlot(prev => unplace(prev, id, placementId)),
    cyclePlotAwareness: (id: string, placementId: string) => setPlot(prev => cycleAwareness(prev, id, placementId)),
    saveStatus: { dirty: false, saving: false, error: undefined, lastSavedAt: null }, history: { canUndo: () => false, canRedo: () => false, undo: () => {}, redo: () => {} },
  })
  onW?.(w)
  return <OutlineConsole w={w} />
}

function setup(props: { activeChapterId?: string | null; activeBookId?: string | null } = {}) {
  const spies: Spies = { openChapter: vi.fn(), selectChapter: vi.fn(), deleteOutlineNode: vi.fn() }
  let latest: ReturnType<typeof makeWorkspace> | null = null
  const view = render(<Harness {...props} spies={spies} onW={w => { latest = w }} />)
  return { spies, user: userEvent.setup(), w: () => latest!, ...view }
}

const card = (id: string) => document.querySelector<HTMLElement>(`[data-node="${id}"]`)!
const titles = () => [...document.querySelectorAll<HTMLInputElement>('.wrProjInput')].map(i => i.value)
const dataTransfer = () => ({ effectAllowed: '', setData: vi.fn(), setDragImage: vi.fn(), getData: () => '' })
function drop(on: Element) {
  const dt = dataTransfer()
  fireEvent(on, Object.assign(createEvent.dragOver(on), { dataTransfer: dt }))
  fireEvent(on, Object.assign(createEvent.drop(on), { dataTransfer: dt }))
}

describe('the Outline console: nested cards (R4)', () => {
  it('nests the series, its books, a book\'s arcs and chapters, with loose books at the top, numbered', async () => {
    const { user } = setup()
    expect(titles()).toEqual(['The Saga', 'Cold Harbor', 'Loose Book']) // a book starts folded
    await user.click(screen.getByRole('button', { name: 'Expand book 1' }))
    expect(titles()).toEqual(['The Saga', 'Cold Harbor', 'Thaw', 'Ice Out', 'The Harbor Master', 'Loose Book'])
    expect(within(card('c2')).getByText('Chapter 2')).toBeInTheDocument()
    expect(within(card('b')).getAllByText('2 chapters').length).toBeGreaterThan(0)
  })

  it('folds a whole level at once from the head\'s circles, and remembers a card\'s fold', async () => {
    const first = setup()
    await first.user.click(screen.getByRole('button', { name: 'Expand book 1' }))
    first.unmount()
    const { user } = setup()
    expect(titles()).toContain('Ice Out') // kept
    await user.click(screen.getByRole('button', { name: /Fold every arc|arcs/i }))
    expect(titles()).not.toContain('Ice Out')
  })

  it('adds series and books from the head, and arcs and chapters inside a book or an arc', async () => {
    const { user } = setup()
    const head = within(document.querySelector<HTMLElement>('.wrOutlineHead')!)
    await user.click(head.getByRole('button', { name: 'Book' }))
    await user.click(head.getByRole('button', { name: 'Series' }))
    expect(titles().filter(t => t === '')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Expand book 1' }))
    await user.click(within(card('b')).getAllByRole('button', { name: 'Arc' }).at(-1)!)
    await user.click(within(card('a1')).getByRole('button', { name: 'Chapter' }))
    expect(within(card('a1')).getAllByPlaceholderText('Chapter title')).toHaveLength(3)
  })

  it('makes a sibling chapter on Enter in a chapter\'s title', async () => {
    const { user } = setup({ activeChapterId: 'c1' })
    await user.click(within(card('c2')).getByLabelText('Book 1, Chapter 2 title'))
    await user.keyboard('{End}{Enter}')
    expect(within(card('a1')).getAllByPlaceholderText('Chapter title')).toHaveLength(3)
  })

  it('shows every card\'s synopsis from the head\'s circle', async () => {
    const { user } = setup()
    expect(screen.queryByText('A town that freezes.')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Show synopses' }))
    expect(screen.getByText('A town that freezes.')).toHaveClass('wrOutlineSynopsis')
  })
})

describe('the editors in place', () => {
  it('opens a book\'s editor under its header from its pencil, one at a time, and closes it again', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Edit book 1' }))
    const editor = screen.getByRole('region', { name: 'Cold Harbor: its editor' })
    expect(within(editor).getByLabelText('Book synopsis')).toHaveValue('A town that freezes.')
    expect(within(editor).getByRole('region', { name: 'Plotlines' })).toBeInTheDocument()
    expect(within(editor).getByText('Goals and deadlines')).toBeInTheDocument()
    expect(within(editor).getByText('Preview formatting', { selector: 'summary' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit series 1' }))
    expect(screen.queryByRole('region', { name: 'Cold Harbor: its editor' })).toBeNull() // one at a time
    expect(screen.getByRole('region', { name: 'Series 1: its editor' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit series 1' }))
    expect(screen.queryByRole('region', { name: 'Series 1: its editor' })).toBeNull()
  })

  it('edits a book\'s synopsis, goals and preview formatting in its editor', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Edit book 1' }))
    const editor = within(screen.getByRole('region', { name: 'Cold Harbor: its editor' }))
    fireEvent.change(editor.getByLabelText('Book synopsis'), { target: { value: 'Ice, then fire.' } })
    expect(editor.getByLabelText('Book synopsis')).toHaveValue('Ice, then fire.')
    await user.click(editor.getByText('Preview formatting', { selector: 'summary' }))
    fireEvent.change(editor.getByLabelText('Preview font'), { target: { value: 'mono' } })
    expect(editor.getByLabelText('Preview font')).toHaveValue('mono')
  })

  it('deletes a book from its editor after asking', async () => {
    const { user, spies } = setup()
    await user.click(screen.getByRole('button', { name: 'Edit book 1' }))
    const editor = within(screen.getByRole('region', { name: 'Cold Harbor: its editor' }))
    await user.click(editor.getByRole('button', { name: /Delete/ }))
    await user.click(screen.getByRole('button', { name: /^(Delete|Yes|Confirm)/ }))
    expect(spies.deleteOutlineNode).toHaveBeenCalledWith('b')
  })

  it('opens a book opened from elsewhere (its spine on a shelf): unfolded, its editor open', () => {
    setup({ activeBookId: 'b' })
    expect(screen.getByRole('region', { name: 'Cold Harbor: its editor' })).toBeInTheDocument()
    expect(titles()).toContain('Ice Out')
  })

  it('gives an arc its summary, colour and Delete, and no Plotlines (series and arcs take none)', async () => {
    const { user } = setup({ activeChapterId: 'c1' })
    await user.click(screen.getByRole('button', { name: 'Edit book 1, arc 1' }))
    const editor = within(screen.getByRole('region', { name: 'Arc 1: its editor' }))
    expect(editor.getByLabelText('Book 1, Arc 1 summary')).toBeInTheDocument()
    expect(editor.queryByRole('region', { name: 'Plotlines' })).toBeNull()
  })
})

describe('a chapter', () => {
  it('opens its outline when chosen: its acts, scenes and moments as cards, with + Act', async () => {
    const { user, spies } = setup({ activeChapterId: 'c1' })
    await user.click(screen.getByRole('button', { name: 'Open book 1, chapter 2' }))
    expect(spies.selectChapter).toHaveBeenCalledWith('c2')
    expect(card('c2').querySelector('.wrChapterOutline')).not.toBeNull()
    expect(card('c1').querySelector('.wrChapterOutline')).toBeNull() // one chapter's outline at a time: the chosen one
  })

  it('shows the chosen chapter\'s acts, scenes and moments, and adds an act', async () => {
    const { user } = setup({ activeChapterId: 'c1' })
    const outline = card('c1').querySelector<HTMLElement>('.wrChapterOutline')!
    expect(within(outline).getByDisplayValue('Act title')).toBeInTheDocument()
    expect(within(outline).getByDisplayValue('The pier freezes')).toBeInTheDocument()
    await user.click(within(outline).getByRole('button', { name: 'Act' }))
    expect(within(outline).getAllByPlaceholderText('Act title')).toHaveLength(2)
  })

  it('expands its own editor above its outline from its pencil: synopsis, colour and Plotlines', async () => {
    const { user } = setup({ activeChapterId: 'c1' })
    expect(screen.queryByRole('region', { name: 'Chapter 1: its editor' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Chapter 1\'s editor' }))
    const editor = within(screen.getByRole('region', { name: 'Chapter 1: its editor' }))
    expect(editor.getByLabelText('Book 1, Chapter 1 summary')).toBeInTheDocument()
    expect(editor.getByRole('region', { name: 'Plotlines' })).toBeInTheDocument()
  })

  it('is written in the Draft from its Write button', async () => {
    const { user, spies } = setup({ activeChapterId: 'c1' })
    await user.click(screen.getByRole('button', { name: 'Write book 1, chapter 2' }))
    expect(spies.openChapter).toHaveBeenCalledWith('c2')
  })
})

describe('plotpoints dragged from the Plot console', () => {
  const lift = (w: () => ReturnType<typeof makeWorkspace>, id: string, placementId: string | null = null) => { act(() => { w().setPlotDragId(id, placementId) }) }

  it('are placed on a moment or a scene, and boxed there', () => {
    const { w } = setup({ activeChapterId: 'c1' })
    lift(w, 'pp1')
    drop(card('m1'))
    expect(card('m1').querySelector('[data-point="pp1"]')).not.toBeNull()
    lift(w, 'pp2')
    drop(card('scene'))
    expect(card('scene').querySelector('[data-point="pp2"]')).not.toBeNull()
  })

  it('are not taken by an act or a chapter', () => {
    const { w } = setup({ activeChapterId: 'c1' })
    lift(w, 'pp1')
    drop(card('act'))
    drop(card('c1'))
    expect(document.querySelector('[data-point="pp1"]')).toBeNull()
  })

  it('move from one card to another when a placement is dragged, and are taken away by the x', () => {
    const { w } = setup({ activeChapterId: 'c1' })
    lift(w, 'pp1')
    drop(card('m1'))
    const placement = w().plotNodeById.get('pp1')!.placements![0].id
    lift(w, 'pp1', placement)
    drop(card('scene'))
    expect(card('scene').querySelector(':scope [data-point="pp1"]')).not.toBeNull()
    expect(w().plotNodeById.get('pp1')!.placements).toHaveLength(1)
    fireEvent.click(within(card('scene')).getAllByRole('button', { name: /Take this placement away|Unassign/ })[0])
    expect(w().plotNodeById.get('pp1')!.placements ?? []).toHaveLength(0)
  })
})
