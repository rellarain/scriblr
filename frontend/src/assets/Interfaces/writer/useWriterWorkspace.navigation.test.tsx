import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { __resetSettingsForTests } from '../../../settings/settingsStore'
import { announceProjectsChanged } from '../../../api/projectsApi'
import { outlineNode, projectIndex, standInBackend, type StandInProject } from '../../../test/workspaceBackend'
import { useWriterWorkspace } from './useWriterWorkspace'

// Opening and closing a project, the node of its outline that is chosen, and that choosing another saves what was waiting.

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
})

async function opened(nodeId?: string) {
  const backend = standInBackend(PROJECTS)
  const hook = renderHook(() => useWriterWorkspace())
  await waitFor(() => expect(hook.result.current.projects).toHaveLength(1))
  await act(async () => { await hook.result.current.openProject('p1', nodeId) })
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
  })

  it('opens with nothing chosen at first, then on the node last chosen in it', async () => {
    const { result } = await opened()
    expect(result.current.activeProjectId).toBe('p1')
    expect(result.current.pickedId).toBeNull()
    expect(result.current.activeChapterId).toBeNull()
    expect(result.current.books.map(b => b.id)).toEqual(['b1', 'b2'])
    act(() => { result.current.pickOutline('c2') })
    act(() => { result.current.backToShelves() })
    expect(result.current.pickedId).toBeNull()
    await act(async () => { await result.current.openProject('p1') })
    expect(result.current.pickedId).toBe('c2')
  })

  it('opens straight on a book when asked (a spine), and ignores a node it does not have', async () => {
    const direct = await opened('b2')
    expect(direct.result.current.pickedId).toBe('b2')
    const wrong = await opened('b9')
    expect(wrong.result.current.pickedId).toBeNull()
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

describe('useWriterWorkspace: the node chosen', () => {
  it('is a book, a chapter or what is in one, and knows its chapter', async () => {
    const { result } = await opened()
    act(() => { result.current.pickOutline('b1') })
    expect(result.current.activeChapterId).toBeNull()
    act(() => { result.current.openChapter('c3') })
    expect([result.current.pickedId, result.current.activeChapterId]).toEqual(['c3', 'c3'])
    act(() => { result.current.pickOutline(null) })
    expect([result.current.pickedId, result.current.activeChapterId]).toEqual([null, null])
  })

  it('is let go when it is deleted, or the project is closed', async () => {
    const { result } = await opened()
    act(() => { result.current.pickOutline('c1') })
    act(() => { result.current.deleteOutlineNode('c1') })
    expect(result.current.pickedId).toBeNull()
    act(() => { result.current.pickOutline('c2') })
    act(() => { result.current.backToShelves() })
    expect(result.current.hasOpenProject).toBe(false)
    expect(result.current.pickedId).toBeNull()
    expect(result.current.outlineNodes).toEqual([])
  })

  it('saves what was waiting when another is chosen, keeping Undo, and sends nothing when nothing changed', async () => {
    const { result, backend } = await opened()
    act(() => { result.current.pickOutline('b1') })
    await act(async () => { await result.current.saveNow() })
    expect(backend.saved.outline).toHaveLength(0)
    expect(backend.saved.plot).toHaveLength(0)
    act(() => { result.current.updateOutlineNode('b1', { title: 'Renamed' }) })
    // Autosave is off: the edit only waits.
    expect(backend.saved.outline).toHaveLength(0)
    act(() => { result.current.pickOutline('c1') })
    await waitFor(() => expect(backend.saved.outline).toHaveLength(1))
    expect(backend.saved.outline[0].find(x => x.id === 'b1')?.title).toBe('Renamed')
    expect(result.current.history.canUndo('outline')).toBe(true)
  })
})
