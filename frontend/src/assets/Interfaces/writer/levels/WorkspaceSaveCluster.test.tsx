import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetSettingsForTests } from '../../../../settings/settingsStore'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { OpenChapterProvider } from '../draft/openChapter'
import { ProjectSaveCluster } from './WorkspaceSaveCluster'

// The project level's Save and Undo (the four consoles, R5): Save covers the open chapter's draft and the Draft console's free draft as well as
// the outline and plot; with the Draft the console last used, Undo acts on the text on its page; with Review, on its revision flags.

// Each draft the provider keeps (the chapter's, then the free one) is a stand-in that says which it is.
const DRAFTS = vi.hoisted(() => ({ made: [] as Array<{ key: string | null; undo: ReturnType<typeof import('vitest').vi.fn>; flush: ReturnType<typeof import('vitest').vi.fn>; dirty: boolean }> }))
vi.mock('../useChapterDraft', async () => {
  const { vi: v } = await import('vitest')
  return {
    useChapterDraft: (_projectId: string | null, key: string | null) => {
      let made = DRAFTS.made.find(d => d.key === key)
      if (!made) { made = { key, undo: v.fn(), flush: v.fn(async () => {}), dirty: key === 'c1' }; DRAFTS.made.push(made) }
      return {
        bodies: {}, status: 'idle', setBody: () => {}, undo: made.undo, redo: () => {}, canUndo: key !== null, canRedo: false,
        nextSaveAt: null, wait: null, error: undefined, saving: false, dirty: made.dirty, saveError: undefined, lastSavedAt: null, editedAt: null,
        flush: made.flush, saveNow: made.flush,
      }
    },
  }
})
const FLAGS = vi.hoisted(() => ({ undo: null as null | ReturnType<typeof import('vitest').vi.fn>, project: null as string | null }))
vi.mock('../review/flagHistory', async () => {
  const { vi: v } = await import('vitest')
  FLAGS.undo = v.fn()
  return { useFlagHistory: (projectId: string | null) => { FLAGS.project = projectId; return { canUndo: true, canRedo: false, undo: FLAGS.undo, redo: () => {} } } }
})
vi.mock('../usePublications', () => ({ usePublications: () => ({ publications: [], publishing: false, error: undefined, publish: async () => {} }) }))

beforeEach(() => {
  window.localStorage.clear()
  __resetSettingsForTests()
  DRAFTS.made = []
})

function setup(scope: 'draft' | 'plot' | 'flags', outlined = true) {
  const history = { canUndo: () => true, canRedo: () => false, undo: vi.fn(), redo: vi.fn() }
  const saveNow = vi.fn(async () => {})
  const w = makeWorkspace({
    saveStatus: { dirty: false, saving: false, error: undefined, lastSavedAt: null }, saveNow, saveCountdown: { nextSaveAt: null, wait: null }, history,
    activeProjectId: 'p1',
  })
  render(
    <OpenChapterProvider projectId="p1" chapterId="c1" projectFreeId="pf" outlined={outlined}>
      <ProjectSaveCluster w={w} scope={scope} />
    </OpenChapterProvider>,
  )
  return { history, saveNow, draft: (key: string) => DRAFTS.made.find(d => d.key === key)! }
}

describe('ProjectSaveCluster', () => {
  it("undoes the open chapter's text when the Draft is the console last used", () => {
    const { history, draft } = setup('draft')
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(draft('c1').undo).toHaveBeenCalledTimes(1)
    expect(history.undo).not.toHaveBeenCalled()
  })

  it("undoes the free draft's text while the Draft's page is it (the project's, with no outline)", () => {
    const { draft } = setup('draft', false)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(draft('pf').undo).toHaveBeenCalledTimes(1)
    expect(draft('c1').undo).not.toHaveBeenCalled()
  })

  it("undoes the console's own document otherwise", () => {
    const { history, draft } = setup('plot')
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(history.undo).toHaveBeenCalledWith('plot')
    expect(draft('c1').undo).not.toHaveBeenCalled()
  })

  it("undoes Review's last change to the revision flags when Review is the console last used", () => {
    const { history, draft } = setup('flags')
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(FLAGS.undo).toHaveBeenCalledTimes(1)
    expect(FLAGS.project).toBe('p1')
    expect(history.undo).not.toHaveBeenCalled()
    expect(draft('c1').undo).not.toHaveBeenCalled()
  })

  it('saves the outline and plot and every draft it keeps, and counts unsaved draft text as unsaved', () => {
    const { saveNow, draft } = setup('plot')
    const save = screen.getByRole('button', { name: /^Save/ })
    expect(save).toBeEnabled() // the chapter's draft is dirty, though the workspace is saved
    fireEvent.click(save)
    expect(saveNow).toHaveBeenCalled()
    expect(draft('c1').flush).toHaveBeenCalled()
  })
})
