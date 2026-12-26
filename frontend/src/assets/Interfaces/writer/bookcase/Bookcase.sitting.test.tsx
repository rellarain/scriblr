import { useState } from 'react'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutlineNode, ProjectIndex } from '../../../../api/types'
import type { Item } from '../../../../api/scheduleApi'
import { SCHEDULE_MARK, requestExercise, takeExercise, type MarkRequest } from '../../../../schedule/global/openRequest'
import { __resetSittingForTests } from '../../../../shell/sittingStore'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { mockFetchBy } from '../../../../test/mockFetch'
import { __resetOpenProjectRequestForTests } from '../openProjectRequest'
import Bookcase from './Bookcase'

// The Writer as a desk (D5): a writing exercise started from the Schedule is a timed sitting of the Draft, not the overlay of the bookcase. The bookcase
// opens the project and hands the sitting down; the Draft takes it, and says when it ended.
vi.mock('../../../../deskSwitch', () => ({ DESK: true }))
vi.mock('./settings/SettingsTile', () => ({ default: () => null }))
vi.mock('../desk/project/ProjectTab', () => ({ default: () => null }))
vi.mock('../desk/outline/OutlineTab', () => ({ default: () => null }))
vi.mock('./plot/PlotTile', () => ({ default: () => null }))
vi.mock('../desk/plot/PlotTab', () => ({ default: () => null }))
vi.mock('./scratch/ScratchTile', () => ({ default: () => null }))
const EXERCISE = { id: 'ex1', title: 'A cold morning', exercise: { prompt: ' The ferry is late. ', minutes: 25 } }
// (As a desk the Schedule is in the top bar only, D10: an exercise started there is asked for on the window, and the bookcase takes it.)
const start = () => requestExercise({ projectId: 'glass', item: EXERCISE as unknown as Item, mark: { projectId: 'glass', due: '2026-12-26' } })
type Asked = { prompt: string; minutes: number; item: { itemId: string; mark?: { projectId: string; due: string } }; n: number }
vi.mock('./draft/DraftTile', () => ({
  default: ({ sitAsk, onSitTaken, onSat }: { sitAsk?: Asked | null; onSitTaken?: () => void; onSat?: (item: Asked['item'], kept: boolean) => void }) => (
    <div>
      <p>{sitAsk ? `A sitting is asked for: ${sitAsk.prompt}, ${sitAsk.minutes} minutes` : 'No sitting is asked for'}</p>
      <button type="button" onClick={() => onSitTaken?.()}>Take it</button>
      <button type="button" onClick={() => onSat?.({ itemId: 'ex1', mark: { projectId: 'glass', due: '2026-12-26' } }, true)}>End it with words</button>
      <button type="button" onClick={() => onSat?.({ itemId: 'ex1', mark: { projectId: 'glass', due: '2026-12-26' } }, false)}>End it with none</button>
    </div>
  ),
}))

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, over: Partial<OutlineNode> = {}) =>
  ({ id, kind, parentId, order: 0, title: id, synopsis: '', draftRef: null, plotlineIds: [], ...over } as OutlineNode)
const PROJECTS = [{ projectId: 'glass', title: 'The Glass Harbor', settings: {} } as unknown as ProjectIndex]
const OUTLINE = [node('b1', 'book', null, { title: 'Low Water' }), node('c1', 'chapter', 'b1')]
const BARS = { words: { done: 0, total: 0 }, plotlines: [] }

const opened = vi.fn(), refreshed = vi.fn()
function Harness() {
  const [open, setOpen] = useState<string | null>(null)
  const active = PROJECTS.find(p => p.projectId === open)
  return (
    <Bookcase
      w={makeWorkspace({
        projects: PROJECTS, projectsStatus: 'idle', projectOutlines: { glass: OUTLINE }, projectProgress: {}, shelfBars: { glass: BARS },
        hasOpenProject: active !== undefined, activeProjectId: open, activeProject: active, outlineStatus: 'idle', warnings: [], plotNodes: [], outlineNodes: open ? OUTLINE : [], plotStatus: 'idle', plotNodeById: new Map(),
        projectHue: 205, projectHueOf: () => 205, pickedId: null, pickOutline: () => {}, refreshBars: refreshed,
        saveStatus: { state: 'saved', lastSavedAt: null }, saveCountdown: { nextSaveAt: null, wait: null }, history: { canUndo: () => false, canRedo: () => false },
        openProject: async (id: string) => { opened(id); setOpen(id) }, backToShelves: () => setOpen(null), createProject: async () => {},
      })}
    />
  )
}

beforeEach(() => {
  window.localStorage.clear()
  __resetSittingForTests()
  __resetOpenProjectRequestForTests()
  takeExercise()
  opened.mockClear()
  refreshed.mockClear()
  mockFetchBy(url => (url.endsWith('/desk') ? { stoppedAt: null, next: '' } : {}))
})

describe('a writing exercise of the Schedule, with the desk on', () => {
  it('opens its project and is a sitting of the Draft, marked done in the Schedule when something was written', async () => {
    const user = userEvent.setup()
    const marks: MarkRequest[] = []
    const heard = (e: Event) => marks.push((e as CustomEvent<MarkRequest>).detail)
    window.addEventListener(SCHEDULE_MARK, heard)
    render(<Harness />)
    // The bookcase has no Schedule of its own as a desk.
    expect(screen.queryByRole('region', { name: 'Schedule' })).toBeNull()
    act(start)
    expect(opened).toHaveBeenCalledWith('glass')
    // The Draft is asked for the sitting, with the exercise's own prompt and minutes; the overlay of the bookcase is not there.
    expect(await screen.findByText('A sitting is asked for: The ferry is late., 25 minutes')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    // Taken, it is not asked for again.
    await user.click(screen.getByRole('button', { name: 'Take it' }))
    expect(screen.getByText('No sitting is asked for')).toBeTruthy()
    // Ended with nothing written, the Schedule is not told; with words, its time is marked done.
    await user.click(screen.getByRole('button', { name: 'End it with none' }))
    expect(marks).toEqual([])
    await user.click(screen.getByRole('button', { name: 'End it with words' }))
    expect(marks).toEqual([{ projectId: 'glass', itemId: 'ex1', due: '2026-12-26' }])
    expect(refreshed).toHaveBeenCalled()
    window.removeEventListener(SCHEDULE_MARK, heard)
  })

  it('takes an exercise that was started before the Writer was there', async () => {
    start()
    render(<Harness />)
    expect(await screen.findByText('A sitting is asked for: The ferry is late., 25 minutes')).toBeTruthy()
    expect(opened).toHaveBeenCalledWith('glass')
    // (Taken once.)
    expect(takeExercise()).toBeNull()
  })
})
