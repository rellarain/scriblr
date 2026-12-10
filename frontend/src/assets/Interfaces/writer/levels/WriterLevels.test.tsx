import type { ReactNode } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutlineNode } from '../../../../api/types'
import { __resetSettingsForTests } from '../../../../settings/settingsStore'
import { fillColorCss } from '../../../../theme/bookColors'
import type { WriterWorkspace } from '../useWriterWorkspace'
import WriterLevels from './WriterLevels'
import SidebarToggle from '../SidebarToggle'
import { mockFetch } from '../../../../test/mockFetch'
import { makeWorkspace, type WorkspaceOverrides } from '../../../../test/makeWorkspace'

// The consoles inside the levels (tile grids, editors) have their own tests; here
// they are stand-ins so this file exercises the frame itself.
vi.mock('./dashTabs', () => ({
  useDashTabs: (_w: unknown, size: string) => ({
    headerExtras: size === 'min' ? null : <div>dash tabs</div>,
    body: size === 'min' ? null : <div>dash body ({size})</div>,
  }),
}))
vi.mock('./projectTabs', () => ({
  useProjectTabs: (_w: unknown, size: string) => ({
    headerExtras: size === 'min' ? null : <div>project tabs</div>,
    body: size === 'min' ? null : <div>project console ({size})</div>,
  }),
}))
vi.mock('./levelMins', () => ({
  DashMin: ({ children }: { children?: ReactNode }) => <div>dash min{children}</div>,
}))
vi.mock('./levelBodies', () => ({
  ProjectMin: () => <div>project spines</div>,
  ProjectTiles: () => <div>project tiles</div>,
}))

beforeEach(() => {
  window.localStorage.clear()
  __resetSettingsForTests()
  mockFetch()
})

const outline = (id: string, kind: OutlineNode['kind'], parentId: string | null, over: Partial<OutlineNode> = {}): OutlineNode =>
  ({ id, kind, parentId, order: 0, title: id, synopsis: '', draftRef: null, ...over } as OutlineNode)

function workspace(activeConsole: WriterWorkspace['activeConsole'], over: WorkspaceOverrides = {}): WriterWorkspace {
  const book = outline('b1', 'book', null, { title: 'Cold Harbor' })
  const chapter = outline('c1', 'chapter', 'b1', { title: 'The Harbor Master' })
  return makeWorkspace({
    activeConsole, hasOpenProject: activeConsole !== 'shelves' || over.hasOpenProject === true,
    activeProject: { title: 'The Ashfall Cycle' }, activeBook: book, activeBookChapters: [chapter], activeChapter: chapter,
    warnings: [], outlineStatus: 'idle', saveError: undefined, outlineNodes: [book, chapter], activeProjectId: 'p1', activeChapterId: chapter.id,
    showDash: vi.fn(), showProject: vi.fn(), openBook: vi.fn(),
    projectHue: 150, levelHueOf: () => 280, levelTintOf: () => 'hsl(280, 30%, 50%)', levelFillOf: () => 'hsl(280, 60%, 40%)',
    ...over,
  })
}

const levelsOf = () => Array.from(document.querySelectorAll<HTMLElement>('[data-level]')).map(el => `${el.dataset.level}:${el.dataset.size}`)
const renderLevels = (w: WriterWorkspace) => render(<WriterLevels w={w} pagesComponent="reaction" onPagesComponent={() => {}} />)
const renderWithToggle = (w: WriterWorkspace) => render(<><SidebarToggle /><WriterLevels w={w} pagesComponent="reaction" onPagesComponent={() => {}} /></>)
const setWindowWidth = (width: number) => { Object.defineProperty(window, 'innerWidth', { configurable: true, value: width }) }

describe('WriterLevels', () => {
  it('shows each focus as its own set of level sizes: the Dash, or the open project (the Book and Draft levels are gone, R2)', () => {
    const { unmount } = renderLevels(workspace('shelves'))
    expect(levelsOf()).toEqual(['dash:max', 'project:min'])
    expect(screen.getByText('project tiles')).toBeTruthy()
    unmount()

    renderLevels(workspace('shelf'))
    expect(levelsOf()).toEqual(['dash:mid', 'project:max'])
    expect(screen.getByText('project console (max)')).toBeTruthy()
  })

  it('titles the project level with the open project', () => {
    renderLevels(workspace('shelf'))
    expect(screen.getByRole('region', { name: 'The Ashfall Cycle (max)' })).toBeTruthy()
    expect(screen.queryByRole('region', { name: /Cold Harbor/ })).toBeNull()
  })

  it('promotes a level when its title is clicked', async () => {
    const user = userEvent.setup()
    const w = workspace('shelf')
    const { unmount } = renderLevels(w)
    await user.click(screen.getByRole('button', { name: 'Writer Dashboard' }))
    expect(w.showDash).toHaveBeenCalledOnce()
    unmount()
    const dash = workspace('shelves', { hasOpenProject: true })
    renderLevels(dash)
    expect(screen.queryByRole('button', { name: 'Writer Dashboard' })).toBeNull() // the focused level's title is not a link
  })

  it('opens the Dash from Mid to Min with its chevron, and back', async () => {
    const user = userEvent.setup()
    renderLevels(workspace('shelf'))
    await user.click(screen.getByRole('button', { name: 'Minimize Writer Dashboard' }))
    expect(levelsOf()).toEqual(['dash:min', 'project:max'])
    await user.click(screen.getByRole('button', { name: 'Expand Writer Dashboard' }))
    expect(levelsOf()).toEqual(['dash:mid', 'project:max'])
  })

  it("remembers a level's own Min/Mid choice across reloads", async () => {
    const user = userEvent.setup()
    const first = renderLevels(workspace('shelf'))
    await user.click(screen.getByRole('button', { name: 'Minimize Writer Dashboard' }))
    first.unmount()
    renderLevels(workspace('shelf'))
    expect(levelsOf()[0]).toBe('dash:min')
  })

  describe('the project shelves in the collapsed Dash', () => {
    const dash = () => document.querySelector<HTMLElement>('[data-level="dash"]')!

    it('holds every project\'s shelf under its facts while the Project level is the editor and the Dash is collapsed', async () => {
      const user = userEvent.setup()
      renderLevels(workspace('shelf'))
      expect(within(dash()).queryByText('project tiles')).toBeNull() // at Mid the Dash shows its tabs
      await user.click(screen.getByRole('button', { name: 'Minimize Writer Dashboard' }))
      expect(dash().dataset.size).toBe('min')
      expect(dash()).toHaveClass('wrDashShelves')
      expect(within(dash()).getByText('dash min')).toBeTruthy()
      expect(within(dash()).getByText('project tiles')).toBeTruthy()
    })

  })

  it("tints the project level from the project's hue (the Dash keeps the theme's)", () => {
    renderLevels(workspace('shelf', { projectHue: 150 } as Partial<WriterWorkspace>))
    const hueOf = (level: string) => document.querySelector<HTMLElement>(`[data-level="${level}"]`)!.style.getPropertyValue('--wr-level-h')
    expect(hueOf('dash')).toBe('')
    expect(hueOf('project')).toBe('150')
  })

  it('gives the project level a flat fill, a little less loud than the accent', () => {
    renderLevels(workspace('shelf', { projectHue: 150 } as Partial<WriterWorkspace>))
    const fillOf = (level: string) => document.querySelector<HTMLElement>(`[data-level="${level}"]`)!.style.getPropertyValue('--wr-level-fill')
    expect(fillOf('dash')).toBe('') // the Dash falls back to the theme hue at the same saturation (in the stylesheet)
    expect(fillOf('project')).toBe(fillColorCss(150))
    expect(fillOf('project')).toMatch(/^hsl\(150, calc\(var\(--color-accent-s\) \* 0\.62\), clamp\(0%, calc\(var\(--color-accent-l\) - 8%\), [\d.]+%\)\)$/)
  })

  it('sets white text on both levels', () => {
    renderLevels(workspace('shelf', { projectHue: 150 } as Partial<WriterWorkspace>))
    const onAccent = (level: string) => document.querySelector<HTMLElement>(`[data-level="${level}"]`)!.style.getPropertyValue('--on-accent')
    expect(onAccent('project')).toBe('#ffffff')
    expect(onAccent('dash')).toBe('#ffffff')
  })

  it('keeps the project shelves beside the Dash with no Min/Mid toggle', () => {
    renderLevels(workspace('shelves', { hasOpenProject: true }))
    const shelves = screen.getByRole('region', { name: 'Project Shelves (min)' })
    expect(within(shelves).queryByRole('button', { name: /Expand|Minimize/ })).toBeNull()
  })
})

describe('the project shelves beside the Dash', () => {
  beforeEach(() => { setWindowWidth(1280) })

  it('are resized by dragging the handle on their left edge, and the width is kept', () => {
    const rect = (width: number) => ({ width, height: 600, x: 0, y: 0, top: 0, left: 0, right: width, bottom: 600, toJSON: () => ({}) }) as DOMRect
    const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return rect(this.classList.contains('wrLevelsShelves') ? 400 : this.classList.contains('wrLevels') ? 1000 : 0)
    })
    const { container } = renderLevels(workspace('shelves'))
    const flexVar = () => (container.querySelector('.wrLevels') as HTMLElement).style.getPropertyValue('--wr-shelves-flex')
    expect(flexVar()).toBe('')
    fireEvent.mouseDown(screen.getByRole('separator', { name: 'Shelves width' }), { clientX: 600 })
    act(() => { fireEvent.mouseMove(window, { clientX: 500 }) })
    expect(flexVar()).toBe('0 0 min(max(500px, 200px), 60%)') // dragged 100px left: 400 + 100, live
    act(() => { fireEvent.mouseMove(window, { clientX: 0 }) })
    expect(flexVar()).toBe('0 0 min(max(600px, 200px), 60%)') // held at 60% of 1000
    act(() => { fireEvent.mouseUp(window) })
    expect(JSON.parse(window.localStorage.getItem('scriblr.writer.shelvesWidth') ?? 'null')).toBe(600)
    spy.mockRestore()
  })

  it('go back to the default width on a double click on the handle', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem('scriblr.writer.shelvesWidth', JSON.stringify(420))
    __resetSettingsForTests()
    const { container } = renderLevels(workspace('shelves'))
    expect((container.querySelector('.wrLevels') as HTMLElement).style.getPropertyValue('--wr-shelves-flex')).toBe('0 0 min(max(420px, 200px), 60%)')
    await user.dblClick(screen.getByRole('separator', { name: 'Shelves width' }))
    expect((container.querySelector('.wrLevels') as HTMLElement).style.getPropertyValue('--wr-shelves-flex')).toBe('')
  })
})

describe('the side column', () => {
  beforeEach(() => { setWindowWidth(1280) })

  it('has a drag handle on its edge, and the default width until one is dragged', () => {
    const { container } = renderLevels(workspace('shelf'))
    expect(container.querySelector('.wrLevelsSide')).not.toBeNull()
    expect(screen.getByRole('separator', { name: 'Sidebar width' })).toBeInTheDocument()
    expect((container.querySelector('.wrLevels') as HTMLElement).style.getPropertyValue('--wr-side-w')).toBe('')
  })

  it('is hidden and shown again from the header, the focused level taking the whole width while it is hidden', async () => {
    const user = userEvent.setup()
    const { container } = renderWithToggle(workspace('shelf'))
    const toggle = screen.getByRole('button', { name: 'Sidebar' })
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(container.querySelector('.wrLevelsSide')).toBeNull()
    expect(levelsOf()).toEqual(['project:max'])
    expect(container.querySelector('.wrLevels')).toHaveClass('wrLevels--noside')
    await user.click(toggle)
    expect(container.querySelector('.wrLevelsSide')).not.toBeNull()
    expect(levelsOf()).toEqual(['dash:mid', 'project:max'])
  })

  it('remembers a width and a hidden state', () => {
    window.localStorage.setItem('scriblr.writer.sidebar', JSON.stringify({ width: 400, hidden: false }))
    __resetSettingsForTests()
    const { container } = renderLevels(workspace('shelf'))
    expect((container.querySelector('.wrLevels') as HTMLElement).style.getPropertyValue('--wr-side-w')).toBe('min(max(400px, 200px), 60%)')
  })

  it('is resized by dragging its handle, within 200px and 60% of the Writer, and the width is kept', () => {
    const rect = (width: number) => ({ width, height: 600, x: 0, y: 0, top: 0, left: 0, right: width, bottom: 600, toJSON: () => ({}) }) as DOMRect
    const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return rect(this.classList.contains('wrLevelsSide') ? 280 : this.classList.contains('wrLevels') ? 1000 : 0)
    })
    const { container } = renderLevels(workspace('shelf'))
    const widthVar = () => (container.querySelector('.wrLevels') as HTMLElement).style.getPropertyValue('--wr-side-w')
    fireEvent.mouseDown(screen.getByRole('separator', { name: 'Sidebar width' }), { clientX: 286 })
    act(() => { fireEvent.mouseMove(window, { clientX: 386 }) })
    expect(widthVar()).toBe('min(max(380px, 200px), 60%)') // 280 + 100, live
    act(() => { fireEvent.mouseMove(window, { clientX: 1000 }) })
    expect(widthVar()).toBe('min(max(600px, 200px), 60%)') // held at 60% of 1000
    act(() => { fireEvent.mouseUp(window) })
    expect(JSON.parse(window.localStorage.getItem('scriblr.writer.sidebar') ?? '{}')).toMatchObject({ width: 600 })
    spy.mockRestore()
  })

  it('goes back to the default width on a double click on the handle', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem('scriblr.writer.sidebar', JSON.stringify({ width: 400, hidden: false }))
    __resetSettingsForTests()
    const { container } = renderLevels(workspace('shelf'))
    await user.dblClick(screen.getByRole('separator', { name: 'Sidebar width' }))
    expect((container.querySelector('.wrLevels') as HTMLElement).style.getPropertyValue('--wr-side-w')).toBe('')
  })

  it('is hidden by itself in a narrow window, and the toggle shows it', async () => {
    setWindowWidth(800)
    const user = userEvent.setup()
    const { container } = renderWithToggle(workspace('shelf'))
    expect(container.querySelector('.wrLevelsSide')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Sidebar' }))
    expect(container.querySelector('.wrLevelsSide')).not.toBeNull()
  })

  it('has no toggle to press at the Dash, which has no side column', () => {
    renderWithToggle(workspace('shelves'))
    expect(screen.getByRole('button', { name: 'Sidebar' })).toBeDisabled()
  })
})
