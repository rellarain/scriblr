import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { OutlineNode, ProjectOverview } from '../api/types'

// The data each minimized interface reads, as small stand-ins.
const node = (over: Partial<OutlineNode>): OutlineNode => ({ id: 'n', kind: 'book', title: 'Book', order: 0, parentId: null, ...over } as OutlineNode)
const overview: ProjectOverview[] = [{
  index: { projectId: 'p1', title: 'The Glass Orchard', settings: { hueInherit: false, themeHue: 30 } } as unknown as ProjectOverview['index'],
  outline: [node({ id: 's1', kind: 'series', title: 'Orchard Cycle' }), node({ id: 'b1', title: 'Frost', parentId: 's1' }), node({ id: 'b2', title: 'Thaw', parentId: 's1', order: 1 })],
  progress: {},
}]
vi.mock('../api/projectsApi', () => ({ getProjectsOverview: vi.fn(async () => overview), PROJECTS_CHANGED: 'scriblr:projects-changed' }))
vi.mock('../assets/Interfaces/reader/readerStore', () => ({
  loadReader: vi.fn(async () => {}),
  useReader: () => ({
    status: 'ready', error: null, reader: { holdings: [{ id: 'h1', bookId: 'k1', kind: 'borrowed', status: 'active', startedAt: '', dueAt: null }], progress: {} },
    bookById: (id: string) => (id === 'k1' ? { id: 'k1', title: 'Wintering', hue: 200, wordCount: 60000, series: null } : undefined),
  }),
}))
vi.mock('../assets/Interfaces/learning/learningStore', () => ({
  loadLearning: vi.fn(async () => {}),
  useLearning: () => ({ status: 'ready', error: null, training: { content: { courses: [{ id: 'c1', title: 'Scenes that turn' }] }, progress: {} } }),
}))
vi.mock('../assets/Interfaces/learning/learningPlan', () => ({
  continueOrder: (content: { courses: unknown[] }) => content.courses,
  nextStep: () => ({ words: 'Wants and needs › Quiz' }),
}))
vi.mock('../assets/Interfaces/learning/learningSitting', () => ({
  reviewItems: () => [{ id: 'r1', words: 'Stakes in a scene', kind: 'refresh' }],
}))
vi.mock('../account/accountStore', () => ({ useAccount: () => ({ account: { name: 'Mara Quill', displayName: 'Mara', roles: ['writer', 'reader'] } }) }))
vi.mock('../notifications/notificationStore', () => ({
  markNotice: vi.fn(async () => {}),
  useNotifications: () => ({ view: { items: [{ id: 'nt1', text: 'Your feedback was answered', open: { page: 'user', target: '', label: 'Open feedback' }, read: false, dismissed: false }] } }),
}))

import InterfaceTiles, { INTERFACES_TREE } from './InterfaceTiles'
import { leafIds } from '../components/tiles/splitTree'
import { useReaderNav } from '../assets/Interfaces/reader/readerNav'
import type { MainInterface } from '../interfaceShellTypes'

const ALL = ['writer', 'reader', 'learning'] as const
const tile = (name: string) => screen.getByRole('region', { name })
// the tiles in sight (the others a maximized one hides stay mounted, hidden)
const tileIds = () => [...document.querySelectorAll<HTMLElement>('[data-tile-id]:not([hidden])')].map(e => e.dataset.tileId)

// The window's address, and each interface whole as a stand-in (the Reader's shows where it is, and moves).
function Where() { return <output data-testid="where">{useLocation().pathname}</output> }
function ReaderWhole() {
  const nav = useReaderNav()
  return <div>whole reader at {nav.pathname}<button type="button" onClick={() => nav.navigate('/read/library')}>Go to the library</button></div>
}
const FULL = { welcome: <div>whole welcome</div>, reader: <ReaderWhole />, learning: <div>whole learning</div>, writer: <div>whole writer</div> }
function show(path = '/', pages: MainInterface[] = [...ALL], onOpenProject = vi.fn()) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <InterfaceTiles pages={pages} full={FULL} onOpenProject={onOpenProject} />
      <Where />
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent

describe('All Interfaces: the interfaces as tiles (the shell round, SH2; the shell\'s round 2, SR6)', () => {
  it('shows every interface the plan opens, minimized, each in a tile: the Reader, the Welcome over Learning, the Writer', async () => {
    show()
    expect(screen.getByRole('main', { name: 'All Interfaces' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Interfaces' })).toBeInTheDocument()
    const cards = screen.getAllByRole('region').filter(r => /, minimized$/.test(r.getAttribute('aria-label') ?? ''))
    expect(cards.map(c => c.getAttribute('aria-label'))).toEqual(['Reader, minimized', 'Welcome, minimized', 'Learning, minimized', 'Writer, minimized'])
    // each in its own tile, under its title bar
    for (const name of ['Reader', 'Welcome', 'Learning', 'Writer']) expect(within(tile(name)).getByRole('region', { name: `${name}, minimized` })).toBeInTheDocument()
    expect(leafIds(INTERFACES_TREE)).toEqual(['reader', 'welcome', 'learning', 'writer'])
    // the Writer: its dashboard bar and a shelf per project
    const writer = within(screen.getByRole('region', { name: 'Writer, minimized' }))
    await waitFor(() => expect(writer.getByText('1 project · 2 books')).toBeInTheDocument())
    expect(writer.getByText('The Glass Orchard')).toBeInTheDocument()
    // the Reader: the books being read
    expect(within(screen.getByRole('region', { name: 'Reader, minimized' })).getByText('1 book being read · 1 borrowed')).toBeInTheDocument()
    // Learning: Continue and To review
    const learning = within(screen.getByRole('region', { name: 'Learning, minimized' }))
    expect(learning.getByRole('list', { name: 'Continue' })).toHaveTextContent('Scenes that turnNext: Wants and needs › Quiz')
    expect(learning.getByRole('list', { name: 'To review' })).toHaveTextContent('Stakes in a scene')
    // the Welcome: the news
    expect(within(screen.getByRole('region', { name: 'Welcome, minimized' })).getByRole('list', { name: 'News' })).toHaveTextContent('Your feedback was answered')
  })

  it("puts each mini's line about itself in its tile's title bar", async () => {
    const { container } = show()
    const titleOf = (id: string) => container.querySelector(`[data-tile-id="${id}"] .gtTitle`)
    await waitFor(() => expect(titleOf('writer')).toHaveTextContent('1 project'))
    expect(titleOf('welcome')).toHaveTextContent('Welcome back, Mara')
    expect(titleOf('reader')).toHaveTextContent('1 book')
    expect(titleOf('learning')).toHaveTextContent('1 course')
  })

  it('hides an interface the plan does not open', () => {
    show('/', ['reader', 'learning'])
    expect(screen.queryByRole('region', { name: 'Writer, minimized' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Writer' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Reader, minimized' })).toBeInTheDocument()
  })

  it('opens the Writer on a project from its shelf', async () => {
    const onOpenProject = vi.fn()
    show('/', [...ALL], onOpenProject)
    const writer = within(screen.getByRole('region', { name: 'Writer, minimized' }))
    fireEvent.click(await writer.findByRole('button', { name: /Frost/ }))
    expect(onOpenProject).toHaveBeenCalledWith('p1')
  })
})

describe('Open here and Maximize (the shell\'s round 2, SR7)', () => {
  it('opens an interface whole in its tile, beside the others (several at once), and minimizes it again', () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Open Writer here' }))
    expect(within(tile('Writer')).getByText('whole writer')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Writer, minimized' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Reader, minimized' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Open Learning here' }))
    expect(within(tile('Learning')).getByText('whole learning')).toBeInTheDocument()
    expect(within(tile('Writer')).getByText('whole writer')).toBeInTheDocument()
    expect(where()).toBe('/') // still All Interfaces
    fireEvent.click(screen.getByRole('button', { name: 'Minimize Writer' }))
    expect(screen.getByRole('region', { name: 'Writer, minimized' })).toBeInTheDocument()
    expect(within(tile('Learning')).getByText('whole learning')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Minimize Reader' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Open Reader here' })).toBeInTheDocument()
  })

  it("maximizes an interface at its address, alone in the centre; Restore goes back to the layout", () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Maximize Learning' }))
    expect(where()).toBe('/learn')
    expect(screen.getByRole('main', { name: 'Learning, maximized' })).toBeInTheDocument()
    expect(tileIds()).toEqual(['learning'])
    expect(within(tile('Learning')).getByText('whole learning')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Restore Learning' }))
    expect(where()).toBe('/')
    expect(tileIds()).toEqual(['reader', 'welcome', 'learning', 'writer'])
    expect(screen.getByRole('region', { name: 'Learning, minimized' })).toBeInTheDocument()
  })

  it('opens an interface maximized from its address (a link to /write), and Minimize goes back to All Interfaces with it minimized', () => {
    show('/write')
    expect(tileIds()).toEqual(['writer'])
    expect(within(tile('Writer')).getByText('whole writer')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Restore Writer' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Minimize Writer' }))
    expect(where()).toBe('/')
    expect(screen.getByRole('region', { name: 'Writer, minimized' })).toBeInTheDocument()
  })

  it('gives the Reader an address of its own while it is open in its tile, which Maximize and Restore carry', () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Open Reader here' }))
    expect(within(tile('Reader')).getByText('whole reader at /read')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Go to the library' }))
    expect(within(tile('Reader')).getByText('whole reader at /read/library')).toBeInTheDocument()
    expect(where()).toBe('/') // working in it never maximizes it
    fireEvent.click(screen.getByRole('button', { name: 'Maximize Reader' }))
    expect(where()).toBe('/read/library')
    fireEvent.click(screen.getByRole('button', { name: 'Restore Reader' }))
    expect(where()).toBe('/')
    expect(within(tile('Reader')).getByText('whole reader at /read/library')).toBeInTheDocument()
  })

  it('keeps an interface open here as it was while another is maximized', () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Open Writer here' }))
    const writer = screen.getByText('whole writer')
    fireEvent.click(screen.getByRole('button', { name: 'Maximize Learning' }))
    expect(tileIds()).toEqual(['learning'])
    expect(writer.isConnected).toBe(true) // out of sight, still mounted
    expect(writer.closest('[data-tile-id]')).toHaveAttribute('hidden')
    fireEvent.click(screen.getByRole('button', { name: 'Restore Learning' }))
    expect(screen.getByText('whole writer')).toBe(writer)
    expect(writer.closest('[data-tile-id]')).not.toHaveAttribute('hidden')
  })
})
