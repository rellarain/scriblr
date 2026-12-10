import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef, useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutlineNode, PlotNode } from '../../../../api/types'
import { __resetSettingsForTests } from '../../../../settings/settingsStore'
import { descendantsOf, buildChildIndex } from '../outlineTree'
import { outlineNode, placing, plotNode } from '../plotTestWorkspace'
import type { WriterWorkspace } from '../useWriterWorkspace'
import DraftLevel from './DraftLevel'
import { OpenChapterProvider } from './openChapter'
import { ReviewConsole } from '../levels/projectConsoles'
import { mockFetch } from '../../../../test/mockFetch'
import { dragTile } from '../../../../test/tileDrag'
import { makeWorkspace, type WorkspaceOverrides } from '../../../../test/makeWorkspace'

// The chapter's draft is stood in for by state in the hook's place (the real one talks to the backend).
const INITIAL = vi.hoisted(() => ({ bodies: {} as Record<string, string> }))
vi.mock('../useChapterDraft', async () => {
  const { useState: state } = await import('react')
  return {
    useChapterDraft: () => {
      const [bodies, setBodies] = state<Record<string, string>>(INITIAL.bodies)
      return {
        bodies, status: 'idle', setBody: (id: string, body: string) => setBodies(prev => ({ ...prev, [id]: body })), restore: async () => {},
        error: undefined, saving: false, dirty: false, saveError: undefined, lastSavedAt: null, editedAt: null, flush: async () => {}, saveNow: async () => {},
      }
    },
  }
})
vi.mock('../usePublications', () => ({ usePublications: () => ({ publications: [], publishing: false, error: undefined, publish: async () => {} }) }))

beforeEach(() => {
  window.localStorage.clear()
  __resetSettingsForTests()
  INITIAL.bodies = {}
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  mockFetch()
})

const OUTLINE: OutlineNode[] = [
  outlineNode('s', 'series', null, { title: 'The Saga' }),
  outlineNode('b', 'book', 's', { title: 'Cold Harbor' }),
  outlineNode('a1', 'arc', 'b', { title: 'Thaw' }),
  outlineNode('c1', 'chapter', 'a1', { title: 'Ice Out', synopsis: 'The pier freezes.' }),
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
  plotNode('onChapter', 'plotpoint', 'line', { title: 'They meet', placements: [placing('c1')] }),
  plotNode('onMoment', 'plotpoint', 'line', { title: 'A secret', placements: [placing('m2', 'front')] }),
  plotNode('twice', 'plotpoint', 'line', { title: 'A refrain', order: 1, placements: [placing('sc1', null, 'twice-sc1'), placing('m1', 'back', 'twice-m1'), placing('c2', null, 'twice-c2')] }),
  plotNode('loose', 'plotpoint', 'line', { title: 'Not placed yet' }),
]

// `console_`: the Draft console (the page), the Review console (the chapter's formatted copy, R2), or both side by side sharing one draft.
function Harness({ chapterId = 'c1', console_ = 'page', spies }: { chapterId?: string; console_?: 'page' | 'pages' | 'both'; spies: Record<string, ReturnType<typeof vi.fn>> }) {
  const [outlineNodes, setOutline] = useState<OutlineNode[]>(OUTLINE)
  const ref = useRef(outlineNodes)
  ref.current = outlineNodes
  const byId = new Map(outlineNodes.map(n => [n.id, n]))
  const w = makeWorkspace({
    activeProjectId: 'p1', activeProject: { createdAt: '2026-01-01T00:00:00Z', settings: { timeSystems: [], chapterWordCountTarget: 100 } },
    outlineNodes, plotNodes: PLOT, plotNodeById: new Map(PLOT.map(n => [n.id, n])), plotSelection: [], focusedPlotNodeId: null, projectHue: 200,
    plotChildrenByParentId: PLOT.reduce((m, n) => m.set(n.parentId, [...(m.get(n.parentId) ?? []), n]), new Map<string | null, PlotNode[]>()),
    activeBook: byId.get('b'), activeChapter: byId.get(chapterId), activeChapterId: chapterId, activeConsole: 'shelf',
    activeBookChapters: descendantsOf(buildChildIndex(outlineNodes), 'b').filter(n => n.kind === 'chapter'),
    levelHueOf: () => 200, levelTintOf: () => 'hsl(200, 30%, 50%)', levelFillOf: () => 'hsl(200, 60%, 40%)', hueCentreOf: () => null, hueSliderOf: () => ({ hue: 200, centre: null, range: 360, onChange: vi.fn() }), highlightedPointId: null,
    saveStatus: { dirty: false, saving: false, error: undefined, lastSavedAt: null }, saveNow: async () => {}, saveCountdown: { nextSaveAt: null, wait: null }, history: { canUndo: () => false, canRedo: () => false, undo: () => {}, redo: () => {} }, flushAll: () => {},
    updateOutlineNode: (id: string, patch: Partial<OutlineNode>) => setOutline(prev => prev.map(n => (n.id === id ? { ...n, ...patch } : n))),
    addOutlineNode: spies.addOutlineNode as WriterWorkspace['addOutlineNode'], selectChapter: spies.selectChapter, showDraft: spies.showDraft, showPreview: spies.showPreview,
    cyclePlotAwareness: vi.fn(),
  })
  const review = <ReviewConsole w={w} pagesComponent="reaction" onPagesComponent={() => {}} />
  if (console_ === 'pages') return review
  if (console_ === 'both') return <OpenChapterProvider projectId="p1" chapterId={chapterId}><DraftLevel w={w} />{review}</OpenChapterProvider>
  return <DraftLevel w={w} />
}

function setup(props: { chapterId?: string; console_?: 'page' | 'pages' | 'both' } = {}) {
  const spies = { addOutlineNode: vi.fn(() => 'free1'), selectChapter: vi.fn(), showDraft: vi.fn(), showPreview: vi.fn() }
  const view = render(<Harness {...props} spies={spies} />)
  return { spies, user: userEvent.setup(), ...view }
}

const tile = () => document.querySelector<HTMLElement>('.wrChapterTile')!
const left = () => document.querySelector<HTMLElement>('.wrSpreadLeft')!
const right = () => document.querySelector<HTMLElement>('.wrSpreadRight')!
const sectionOf = (id: string) => right().querySelector<HTMLElement>(`[data-tile-id="${id}"]`)!

describe('Draft level: the plotpoint footnotes', () => {
  it('have the By time | In story toggle, shared with the other plotpoint lists', async () => {
    const { user } = setup()
    const notes = screen.getByRole('region', { name: 'Plotpoints in this chapter' })
    const toggle = within(notes).getByRole('group', { name: 'Plotpoint order' })
    expect(within(toggle).getByRole('button', { name: 'By time' }).getAttribute('aria-pressed')).toBe('true')
    await user.click(within(toggle).getByRole('button', { name: 'In story' }))
    expect(within(toggle).getByRole('button', { name: 'In story' }).getAttribute('aria-pressed')).toBe('true')
    expect(within(notes).getByText('They meet')).toBeTruthy()
  })
})

describe('Draft level: Settings and Help', () => {
  it('open as a column along the page\'s right side from Help and the gear in the chapter tile (SR4, SC1), one at a time, and are not tiles', async () => {
    const { user } = setup()
    const rail = screen.getByRole('toolbar', { name: 'Chapter tiles tabs' })
    expect(within(rail).getAllByRole('button').map(b => b.getAttribute('aria-label'))).toEqual(['Chapter', 'Plotpoints', 'Draft', 'Items'])
    const gear = within(tile()).getByRole('button', { name: 'Settings' })
    expect(gear.previousElementSibling).toBe(within(tile()).getByRole('button', { name: 'Help' })) // help, then the gear
    await user.click(gear)
    expect(gear).toHaveAttribute('aria-expanded', 'true')
    const settings = screen.getByRole('region', { name: 'Chapter settings' })
    expect(settings).toHaveClass('sideCol') // the column, beside the page's tiles (not over them)
    expect(settings.parentElement).toHaveClass('sideSplit')
    expect(settings.parentElement?.querySelector('.sideSplitMain')).toContainElement(sectionOf('draft'))
    expect(within(settings).getByLabelText('Chapter colour')).toBeTruthy()
    expect(within(settings).queryByText('Colour')).toBeNull() // the slider has no label over it
    expect(sectionOf('settings')).toBeNull() // not a tile
    expect(sectionOf('draft')).toBeTruthy() // the draft stays, under it
    await user.click(within(tile()).getByRole('button', { name: 'Help' }))
    expect(screen.getByRole('region', { name: 'Draft help' })).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Chapter settings' })).toBeNull() // one at a time
    await user.keyboard('{Escape}') // from its button, or from inside it
    expect(screen.queryByRole('region', { name: 'Draft help' })).toBeNull()
    await user.click(within(tile()).getByRole('button', { name: 'Help' }))
    await user.click(within(tile()).getByRole('button', { name: 'Help' })) // pressed again
    expect(screen.queryByRole('region', { name: 'Draft help' })).toBeNull()
    await user.click(gear)
    await user.click(screen.getByRole('button', { name: 'Close Settings' })) // or its Close
    expect(screen.queryByRole('region', { name: 'Chapter settings' })).toBeNull()
  })
})

describe('Draft level: the chapter tile', () => {
  it('stacks the titles above the chapter, outermost first, and names the chapter by its number', () => {
    setup()
    const stack = Array.from(tile().querySelectorAll('.wrParentTag')).map(t => t.textContent)
    expect(stack).toEqual(['SeriesThe Saga', 'BookCold Harbor', 'ArcThaw'])
    expect(within(tile()).getByLabelText('Chapter 1').textContent).toBe('1') // the number badge
  })

  it('edits the chapter title and synopsis in place when clicked', async () => {
    const { user } = setup()
    expect(within(tile()).queryByRole('textbox', { name: 'Chapter title' })).toBeNull()
    await user.click(within(tile()).getByRole('button', { name: /Chapter title: Ice Out/ }))
    const title = within(tile()).getByRole('textbox', { name: 'Chapter title' })
    await user.type(title, ' II')
    expect(title).toHaveProperty('value', 'Ice Out II')
    await user.keyboard('{Enter}') // done
    expect(within(tile()).getByRole('button', { name: /Chapter title: Ice Out II/ })).toBeTruthy()

    await user.click(within(tile()).getByRole('button', { name: /Chapter synopsis: The pier freezes/ }))
    expect(within(tile()).getByRole('textbox', { name: 'Chapter synopsis' })).toHaveProperty('value', 'The pier freezes.')
  })

  it("counts the draft's words live against the chapter goal", async () => {
    const { user } = setup()
    const stats = within(tile()).getByRole('region', { name: 'Chapter draft stats' })
    expect(within(stats).getByText('0 of 100')).toBeTruthy()
    await user.type(within(right()).getByLabelText('Moment 1 draft'), 'one two three')
    expect(within(stats).getByText('3 of 100')).toBeTruthy()
    expect(within(stats).getByRole('progressbar', { name: 'Chapter words' }).getAttribute('aria-valuenow')).toBe('3')
    expect(within(stats).getByText('1 act')).toBeTruthy()
    expect(within(stats).getByText('2 scenes')).toBeTruthy()
  })

  it('keeps the tools (save, Review) in the tile, and no Publish until WUI v2', () => {
    setup()
    expect(within(tile()).queryByRole('button', { name: 'Publish chapter' })).toBeNull()
    expect(within(tile()).getByRole('button', { name: 'Review' })).toBeTruthy()
    expect(within(tile()).queryByRole('group', { name: 'Chapter view' })).toBeNull() // no Draft | Preview: the preview is Review's (R2)
  })
})

describe('Draft level: the book pages', () => {
  it('lists the plotpoints in the chapter at the top of the right page, read-only, and leaves out the unplaced', () => {
    setup()
    const points = within(right()).getByRole('region', { name: 'Plotpoints in this chapter' })
    expect(within(points).getByText('They meet')).toBeTruthy()
    expect(within(points).getByText('A secret')).toBeTruthy()
    expect(within(points).queryByText('Not placed yet')).toBeNull()
    expect(points.querySelector('[draggable="true"]')).toBeNull()
  })

  it('has a footnote for every placement in the chapter: a plotpoint placed twice here has two, each with its own awareness', () => {
    setup()
    const points = within(right()).getByRole('region', { name: 'Plotpoints in this chapter' })
    expect(within(points).getAllByText('A refrain')).toHaveLength(2)
    // The eye shows on the one placed on a moment.
    const notes = [...points.querySelectorAll<HTMLElement>('[data-point="twice"]')]
    expect(notes.map(n => n.querySelector('.wrEye') !== null)).toEqual([false, true])
  })

  it('lists, in another chapter, only the placements that are in it', () => {
    setup({ chapterId: 'c2' })
    const points = within(right()).getByRole('region', { name: 'Plotpoints in this chapter' })
    expect(within(points).getAllByText('A refrain')).toHaveLength(1)
    expect(within(points).queryByText('They meet')).toBeNull()
  })

  it('leaves the left page as the bare strip of paper under the other levels tiles', () => {
    setup()
    expect(left().textContent).toBe('')
  })
})

describe('Draft level: the right page tiles', () => {
  const top = (id: string) => parseFloat(sectionOf(id).style.top)

  it('has the chapter, its plotpoints, the draft and its items as four tiles on a split grid, each with a title bar', () => {
    setup()
    expect(['chapter', 'points', 'draft', 'items'].map(id => sectionOf(id).querySelector('.wrTabTileTitle')?.textContent?.trim())).toEqual(['Chapter', 'Plotpoints', 'Draft', 'Items'])
    expect(top('chapter')).toBeLessThan(top('points'))
    expect(top('points')).toBeLessThan(top('draft'))
    expect(top('items')).toBe(top('draft')) // beside the draft
    expect(right().querySelectorAll('[role="separator"]')).toHaveLength(3)
  })

  it('moves a tile when its title bar is dragged onto another, and remembers it', () => {
    const first = setup()
    const chapter = sectionOf('chapter')
    dragTile(sectionOf('draft').querySelector<HTMLElement>('.wrTabTileTitle')!, { x: 10, y: 400 }, { x: parseFloat(chapter.style.width) / 2, y: parseFloat(chapter.style.height) / 2 })
    expect(top('draft')).toBe(0)
    expect(top('chapter')).toBeGreaterThan(0)
    first.unmount()
    setup()
    expect(top('draft')).toBe(0)
  })

  it('names the draft tile Draft', () => {
    setup()
    expect(sectionOf('draft').querySelector('.wrTabTileTitle')?.textContent?.trim()).toBe('Draft')
  })
})

describe('Draft level: the right page', () => {
  it('shows the acts, scenes and moments as read-only cards around a draft input each', () => {
    setup()
    expect(within(right()).getByText('The Thaw Begins')).toBeTruthy()
    expect(within(right()).queryByPlaceholderText('Act title')).toBeNull()
    expect(within(right()).getByText('First crack')).toBeTruthy()
    expect(within(right()).queryByPlaceholderText('Moment synopsis')).toBeNull()
    expect(within(right()).getAllByRole('textbox').filter(t => !t.closest('.itemNear'))).toHaveLength(2) // the Items tile's quick add aside
  })

  it("shows a scene's own fields as chips, and a later scene's inherited ones faded", () => {
    setup()
    const [first, second] = Array.from(right().querySelectorAll<HTMLElement>('.wrSceneCard'))
    expect(within(first).getByText('The pier').className).not.toContain('--empty')
    expect(within(second).getByText('The pier').className).toContain('wrStripChip--empty')
  })

  it('types into a moment and counts its words', async () => {
    const { user } = setup()
    const first = within(right()).getByLabelText('Moment 1 draft')
    await user.type(first, 'the ice gave way')
    expect(first).toHaveProperty('value', 'the ice gave way')
    const card = first.closest('.wrMomentCard') as HTMLElement
    expect(within(card).getByText('4 words')).toBeTruthy()
  })

  it('folds an act and remembers it', async () => {
    const { user, unmount } = setup()
    await user.click(within(right()).getByRole('button', { name: 'Fold Act 1' }))
    expect(right().querySelector('.wrSceneCard')).toBeNull()
    unmount()
    setup()
    expect(right().querySelector('.wrSceneCard')).toBeNull()
    expect(within(right()).getByRole('button', { name: 'Unfold Act 1' })).toBeTruthy()
  })

  it('is one free draft for a chapter with no outline, created with the first text typed', async () => {
    const { user, spies } = setup({ chapterId: 'c2' })
    expect(within(right()).getByText(/Nothing outlined yet/)).toBeTruthy()
    await user.type(within(right()).getByPlaceholderText('Draft freely, no outline needed…'), 'a')
    expect(spies.addOutlineNode).toHaveBeenCalledTimes(1)
    expect(spies.addOutlineNode).toHaveBeenCalledWith('c2', 'moment', { freeDraft: true, order: -1 })
  })
})

describe('Draft and Review (R2: the formatted copy is the Review console\'s)', () => {
  it('has Review off until there is something to review', () => {
    setup()
    expect((within(tile()).getByRole('button', { name: 'Review' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('opens the Review console from its button once there is draft text', async () => {
    INITIAL.bodies = { m1: 'The ice gave way beneath the pier.' }
    const { user, spies } = setup()
    await user.click(within(tile()).getByRole('button', { name: 'Review' }))
    expect(spies.showPreview).toHaveBeenCalled()
  })

  it('shows the formatted copy in the Review console, with its tools', () => {
    INITIAL.bodies = { m1: 'The ice gave way beneath the pier.' }
    setup({ console_: 'pages' })
    const pane = document.querySelector<HTMLElement>('.wrPreviewPane')!
    expect(within(pane).getByText('The ice gave way beneath the pier.')).toBeTruthy()
    expect(within(pane).getByRole('button', { name: 'Reaction' })).toBeTruthy()
    expect(within(pane).queryByLabelText('Version')).toBeNull() // published copies come with publishing, in WUI v2
  })

  it('shares one draft between the Draft and Review consoles: what is typed in one is in the other at once', async () => {
    const { user } = setup({ console_: 'both' })
    await user.type(within(right()).getByLabelText('Moment 1 draft'), 'The pier groaned.')
    expect(within(document.querySelector<HTMLElement>('.wrPreviewPane')!).getByText('The pier groaned.')).toBeTruthy()
  })

  it('shows the chapter or Compare, chosen at its top, and keeps the choice (R3)', async () => {
    INITIAL.bodies = { m1: 'The ice gave way beneath the pier.' }
    const { user, unmount } = setup({ console_: 'pages' })
    const views = screen.getByRole('group', { name: 'What Review shows' })
    expect(within(views).getByRole('button', { name: 'Chapter' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(views).getByRole('button', { name: 'Compare' }))
    expect(screen.getByRole('region', { name: 'Plotlines to compare' })).toBeTruthy()
    expect(document.querySelector('.wrPreviewPane')).toBeNull()
    unmount()
    setup({ console_: 'pages' })
    expect(within(screen.getByRole('group', { name: 'What Review shows' })).getByRole('button', { name: 'Compare' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('says what to do when no chapter is open', () => {
    const spies = { addOutlineNode: vi.fn(), selectChapter: vi.fn(), showDraft: vi.fn(), showPreview: vi.fn() }
    render(<Harness chapterId="none" console_="pages" spies={spies} />)
    expect(screen.getByText('Open a chapter from the Outline or the Draft to review it.')).toBeTruthy()
  })

  it("lays the preview out as the book's preview formatting says, and by default as the preview's own look", () => {
    INITIAL.bodies = { m1: 'Some text' }
    const first = setup({ console_: 'pages' })
    const pane = () => document.querySelector<HTMLElement>('.wrPreviewPane')!
    expect(pane().style.getPropertyValue('--wr-pv-size')).toBe('17px')
    first.unmount()
    const book = OUTLINE.findIndex(n => n.id === 'b')
    const original = OUTLINE[book]
    OUTLINE[book] = { ...original, previewFormat: { fontFamily: 'mono', fontSize: 22, fontStyle: 'italic', fontWeight: 'bold', textAlign: 'left', lineSpacing: 2, paragraphIndentSpaces: 3, paragraphSpacing: 0.5 } }
    try {
      setup({ console_: 'pages' })
      expect(pane().style.getPropertyValue('--wr-pv-size')).toBe('22px')
      expect(pane().style.getPropertyValue('--wr-pv-style')).toBe('italic')
      expect(pane().style.getPropertyValue('--wr-pv-indent')).toBe('1.8em')
      expect(pane().style.getPropertyValue('--wr-pv-align')).toBe('left')
    } finally { OUTLINE[book] = original }
  })

  it("shows a sentence's reaction as one heart per level: a single glyph in the bar, never a stack", async () => {
    INITIAL.bodies = { m1: 'The ice gave way beneath the pier.' }
    const { user } = setup({ console_: 'pages' })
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

  it('shows only the formatted copy in Review: no draft cards, no chapter tile', () => {
    INITIAL.bodies = { m1: 'Some text' }
    setup({ console_: 'pages' })
    expect(document.querySelector('.wrDraftCards')).toBeNull()
    expect(document.querySelector('.wrChapterTile')).toBeNull()
  })
})

describe('Draft level: the edge tabs', () => {
  it('jumps to a chapter from its tab, and to the first chapter of an arc from the arc tab', () => {
    const { spies } = setup()
    const tabs = screen.getByRole('navigation', { name: 'Arcs and chapters' })
    expect(within(tabs).getByRole('button', { name: 'Chapter 1: Ice Out' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(within(tabs).getByRole('button', { name: 'Chapter 3: Frostbite' }))
    expect(spies.selectChapter).toHaveBeenLastCalledWith('c3')
    fireEvent.click(within(tabs).getByRole('button', { name: 'Arc 1: Thaw' }))
    expect(spies.selectChapter).toHaveBeenLastCalledWith('c1')
  })
})
