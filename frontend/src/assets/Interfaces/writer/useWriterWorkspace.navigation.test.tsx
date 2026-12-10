import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetSettingsForTests } from '../../../settings/settingsStore'
import { announceProjectsChanged } from '../../../api/projectsApi'
import { outlineNode, projectIndex, standInBackend, type StandInProject } from '../../../test/workspaceBackend'
import { useWriterWorkspace } from './useWriterWorkspace'

// Moving through the Writer: the Dash and the open project, whose book and chapter open in its Outline, Draft and Review consoles (the four
// consoles, R2). What each step selects, which of the project's tabs it asks for, and that leaving a page saves what was waiting on it.

// The tabs asked for (levels/levelNav.ts), in order.
const asked = vi.hoisted(() => [] as Array<[string, string]>)
vi.mock('./levels/levelNav', async importOriginal => {
  const real = await importOriginal<typeof import('./levels/levelNav')>()
  return { ...real, requestTab: (level: string, tab: string) => { asked.push([level, tab]); real.requestTab(level, tab) } }
})
const lastTab = () => asked.at(-1)?.[1] ?? null

const PROJECTS = {
  p1: {
    index: projectIndex('p1', 'First'),
    outline: [
      outlineNode('b1', 'book', null, 'Book one'),
      outlineNode('c1', 'chapter', 'b1', 'Chapter one'),
      outlineNode('c2', 'chapter', 'b1', 'Chapter two', 1),
      outlineNode('b2', 'book', null, 'Book two', 1),
      outlineNode('c3', 'chapter', 'b2', 'Chapter three'),
    ],
  },
}

beforeEach(() => {
  window.localStorage.clear()
  __resetSettingsForTests()
  asked.length = 0
})

async function opened(bookId?: string) {
  const backend = standInBackend(PROJECTS)
  const hook = renderHook(() => useWriterWorkspace())
  await waitFor(() => expect(hook.result.current.projects).toHaveLength(1))
  await act(async () => { await hook.result.current.openProject('p1', bookId) })
  await waitFor(() => expect(hook.result.current.outlineStatus).toBe('idle'))
  return { ...hook, backend }
}

describe('useWriterWorkspace: opening a project', () => {
  it('reads the shelves again when a project is made elsewhere (Portfolio’s course shelf)', async () => {
    const projects: Record<string, StandInProject> = { p1: PROJECTS.p1 }
    standInBackend(projects)
    const { result } = renderHook(() => useWriterWorkspace())
    await waitFor(() => expect(result.current.projects).toHaveLength(1))
    projects.p2 = { index: projectIndex('p2', 'Lighthouse Exercises'), outline: [] }
    act(() => { announceProjectsChanged() })
    await waitFor(() => expect(result.current.projects.map(p => p.title)).toEqual(['First', 'Lighthouse Exercises']))
  })

  it('counts the Writer’s time on a course project as that course’s learning time, and on a project of one’s own as none (LUI L6)', async () => {
    const course = { index: { ...projectIndex('p2', 'Lighthouse Exercises'), courseId: 'scenes', shelved: false }, outline: [] }
    const backend = standInBackend({ p1: PROJECTS.p1, p2: course })
    const { result } = renderHook(() => useWriterWorkspace())
    await waitFor(() => expect(result.current.projects).toHaveLength(2))
    await act(async () => { await result.current.openProject('p1') })
    expect(backend.calls.filter(c => c.startsWith('POST /training/time/'))).toEqual([])
    await act(async () => { await result.current.openProject('p2') })
    await waitFor(() => expect(backend.calls).toContain('POST /training/time/scenes'))
  })

  it('starts on the shelves, with no project open', async () => {
    standInBackend(PROJECTS)
    const { result } = renderHook(() => useWriterWorkspace())
    await waitFor(() => expect(result.current.projectsStatus).toBe('idle'))
    expect(result.current.hasOpenProject).toBe(false)
    expect(result.current.activeConsole).toBe('shelves')
  })

  it('opens at the project level, with no book or chapter chosen', async () => {
    const { result } = await opened()
    expect(result.current.activeProjectId).toBe('p1')
    expect(result.current.activeConsole).toBe('shelf')
    expect(result.current.activeBookId).toBeNull()
    expect(result.current.activeChapterId).toBeNull()
    expect(result.current.books.map(b => b.id)).toEqual(['b1', 'b2'])
  })

  it('opens straight into a book (in the Outline console) when asked, and ignores an id that is not a book', async () => {
    const direct = await opened('b2')
    expect(direct.result.current.activeConsole).toBe('shelf')
    expect(asked).toEqual([['scriblr.writer.project', 'outline']])
    expect(direct.result.current.activeBook?.id).toBe('b2')
    expect(direct.result.current.activeBookChapters.map(c => c.id)).toEqual(['c3'])

    asked.length = 0
    const wrong = await opened('c1')
    expect(wrong.result.current.activeConsole).toBe('shelf')
    expect(wrong.result.current.activeBookId).toBeNull()
    expect(asked).toEqual([])
  })

  it('reports a project that cannot be read', async () => {
    standInBackend(PROJECTS, (path) => { if (path === '/projects/p1') throw new Error('corrupt') })
    const { result } = renderHook(() => useWriterWorkspace())
    await waitFor(() => expect(result.current.projects).toHaveLength(1))
    await act(async () => { await result.current.openProject('p1') })
    expect(result.current.outlineStatus).toBe('error')
    expect(result.current.outlineError).toBeTruthy()
    expect(result.current.hasOpenProject).toBe(false)
  })
})

describe('useWriterWorkspace: the project\'s consoles', () => {
  it('opens a book in the Outline console, a chapter in the Draft, its formatted copy in Review, and back to the book', async () => {
    const { result } = await opened()

    act(() => { result.current.openBook('b1') })
    expect(result.current.activeConsole).toBe('shelf')
    expect(lastTab()).toBe('outline')
    expect(result.current.activeBookChapters.map(c => c.id)).toEqual(['c1', 'c2'])
    expect(result.current.activeChapterId).toBeNull()

    act(() => { result.current.openChapter('c2') })
    expect(result.current.activeConsole).toBe('shelf')
    expect(lastTab()).toBe('draft')
    expect(result.current.activeChapter?.id).toBe('c2')

    act(() => { result.current.showPreview() })
    expect(lastTab()).toBe('review')
    act(() => { result.current.showDraft() })
    expect(lastTab()).toBe('draft')

    act(() => { result.current.backToBook() })
    expect(lastTab()).toBe('outline')
    expect(result.current.activeBookId).toBe('b1')
    expect(result.current.activeChapterId).toBeNull()

    act(() => { result.current.showDash() })
    act(() => { result.current.showProject() })
    expect(result.current.activeConsole).toBe('shelf')
  })

  it('brings the project back from the Dash when a chapter is opened', async () => {
    const { result } = await opened()
    act(() => { result.current.showDash() })
    expect(result.current.activeConsole).toBe('shelves')
    act(() => { result.current.openChapter('c1') })
    expect(result.current.activeConsole).toBe('shelf')
    expect(lastTab()).toBe('draft')
  })

  it('selecting a chapter keeps the level and takes its book along', async () => {
    const { result } = await opened()
    act(() => { result.current.selectChapter('c3') })
    expect(result.current.activeConsole).toBe('shelf')
    expect(result.current.activeChapterId).toBe('c3')
    expect(result.current.activeBookId).toBe('b2')
  })

  it('shows the dashboard without closing the project', async () => {
    const { result } = await opened()
    act(() => { result.current.openChapter('c1') })
    act(() => { result.current.showDash() })
    expect(result.current.activeConsole).toBe('shelves')
    expect(result.current.hasOpenProject).toBe(true)
    expect(result.current.activeChapterId).toBe('c1')
  })

  it('has no draft or formatted copy to show before a chapter is chosen', async () => {
    const { result } = await opened()
    act(() => { result.current.openBook('b1') })
    act(() => { result.current.showDraft() })
    act(() => { result.current.showPreview() })
    expect(asked.map(a => a[1])).toEqual(['outline'])
  })

  it('closing the project forgets the book and chapter', async () => {
    const { result } = await opened()
    act(() => { result.current.openChapter('c1') })
    act(() => { result.current.backToShelves() })
    expect(result.current.hasOpenProject).toBe(false)
    expect(result.current.activeBookId).toBeNull()
    expect(result.current.activeChapterId).toBeNull()
    expect(result.current.outlineNodes).toEqual([])
  })
})

describe('useWriterWorkspace: a selection that no longer exists', () => {
  it('keeps the book when the open chapter is deleted', async () => {
    const { result } = await opened()
    act(() => { result.current.openChapter('c1') })
    act(() => { result.current.deleteOutlineNode('c1') })
    await waitFor(() => expect(result.current.activeChapterId).toBeNull())
    expect(result.current.activeConsole).toBe('shelf')
    expect(result.current.activeBookId).toBe('b1')
  })

  it('forgets the book when it is deleted', async () => {
    const { result } = await opened('b2')
    act(() => { result.current.deleteOutlineNode('b2') })
    await waitFor(() => expect(result.current.activeBookId).toBeNull())
    expect(result.current.activeConsole).toBe('shelf')
  })
})

describe('useWriterWorkspace: leaving a page saves it', () => {
  it('sends what was waiting when another level is opened', async () => {
    const { result, backend } = await opened()
    act(() => { result.current.updateOutlineNode('b1', { title: 'Renamed' }) })
    // Autosave is off: the edit only waits.
    expect(backend.saved.outline).toHaveLength(0)
    act(() => { result.current.openBook('b1') })
    await waitFor(() => expect(backend.saved.outline).toHaveLength(1))
    expect(backend.saved.outline[0].find(n => n.id === 'b1')?.title).toBe('Renamed')
  })

  it('sends nothing when nothing changed', async () => {
    const { result, backend } = await opened()
    act(() => { result.current.openBook('b1') })
    act(() => { result.current.openChapter('c1') })
    await act(async () => { await result.current.saveNow() })
    expect(backend.saved.outline).toHaveLength(0)
    expect(backend.saved.plot).toHaveLength(0)
  })
})
