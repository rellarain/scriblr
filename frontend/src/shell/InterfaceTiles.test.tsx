import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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

const ALL = ['writer', 'reader', 'learning'] as const
const tile = (name: string) => screen.getByRole('region', { name })

describe('All Interfaces: the interfaces as tiles (the shell round, SH2; the shell\'s round 2, SR6)', () => {
  it('shows every interface the plan opens, minimized, each in a tile: the Reader, the Welcome over Learning, the Writer', async () => {
    render(<InterfaceTiles pages={[...ALL]} onMaximize={() => {}} onOpenProject={() => {}} />)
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
    const { container } = render(<InterfaceTiles pages={[...ALL]} onMaximize={() => {}} onOpenProject={() => {}} />)
    const titleOf = (id: string) => container.querySelector(`[data-tile-id="${id}"] .gtTitle`)
    await waitFor(() => expect(titleOf('writer')).toHaveTextContent('1 project'))
    expect(titleOf('welcome')).toHaveTextContent('Welcome back, Mara')
    expect(titleOf('reader')).toHaveTextContent('1 book')
    expect(titleOf('learning')).toHaveTextContent('1 course')
  })

  it('hides an interface the plan does not open', () => {
    render(<InterfaceTiles pages={['reader', 'learning']} onMaximize={() => {}} onOpenProject={() => {}} />)
    expect(screen.queryByRole('region', { name: 'Writer, minimized' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Writer' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Reader, minimized' })).toBeInTheDocument()
  })

  it('maximizes an interface from its title bar, and opens the Writer on a project from its shelf', async () => {
    const onMaximize = vi.fn(), onOpenProject = vi.fn()
    render(<InterfaceTiles pages={[...ALL]} onMaximize={onMaximize} onOpenProject={onOpenProject} />)
    for (const name of ['Reader', 'Welcome', 'Learning', 'Writer']) fireEvent.click(screen.getByRole('button', { name: `Maximize ${name}` }))
    expect(onMaximize.mock.calls.map(c => c[0])).toEqual(['reader', 'welcome', 'learning', 'writer'])
    const writer = within(screen.getByRole('region', { name: 'Writer, minimized' }))
    fireEvent.click(await writer.findByRole('button', { name: /Frost/ }))
    expect(onOpenProject).toHaveBeenCalledWith('p1')
  })
})
