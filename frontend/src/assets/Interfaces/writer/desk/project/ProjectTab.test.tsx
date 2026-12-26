import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DraftMark } from '../../../../../api/marksApi'
import type { OutlineNode, StoppedAt } from '../../../../../api/types'
import { SCHEDULE_SHOW } from '../../../../../schedule/global/openRequest'
import { __resetSettingsForTests } from '../../../../../settings/settingsStore'
import { draftBackend } from '../../../../../test/draftBackend'
import { outlineNode, plotNode, projectIndex, standInBackend } from '../../../../../test/workspaceBackend'
import type { RevisionFlag } from '../../schedule/scheduleApi'
import { useWriterWorkspace, type WriterWorkspace } from '../../useWriterWorkspace'
import { DraftsProvider } from '../../bookcase/draft/DraftsProvider'
import { AssignProvider } from '../../bookcase/plot/assignTool'
import ProjectTab from './ProjectTab'

// The desk's Project tab (D10) on the real workspace, with a stand-in for the server: Next, What is left, Goal and pace, Today, and the parts folded beneath.
vi.mock('../../../../../deskSwitch', () => ({ DESK: true }))
vi.mock('../../history/HistoryTab', () => ({ default: () => <p>The history</p>, HistoryTab: () => <p>The history</p> }))
vi.mock('../../shelf/ShelfAnalytics', () => ({ default: () => <p>The analytics</p> }))

const on = (node: OutlineNode, over: Partial<OutlineNode>): OutlineNode => ({ ...node, ...over })
const free = (id: string, parentId: string | null) => on(outlineNode(id, 'moment', parentId, '', -1), { freeDraft: true })
const OUTLINE = [
  on(outlineNode('b1', 'book', null, 'Low Water'), { wordCountGoal: 1000 }),
  outlineNode('c1', 'chapter', 'b1', 'The ferry'), free('t1', 'c1'),
  on(outlineNode('c2', 'chapter', 'b1', 'The vault', 1), { plotlineIds: ['heist'] }), outlineNode('s1', 'scene', 'c2', 'The door'), on(outlineNode('s2', 'scene', 'c2', 'The way down', 1), { synopsis: 'They go down.' }), outlineNode('s3', 'scene', 'c2', 'The vault itself', 2), free('f1', 's1'),
  on(outlineNode('ls', 'scene', 'b1', 'Somewhere on the water', 2), { loose: true }),
]
const TEXTS = { c1: { t1: 'The ferry came in. TK the harbour master. Gone was the cut scene.', gone1: 'Words that were cut.' }, c2: { f1: 'The door was brass. Mara knocked.' } }
const PLOT = [plotNode('main', 'category', null, 'Main plots'), plotNode('heist', 'plotline', 'main', 'The vault job')]
const flag = (n: number, over: Partial<RevisionFlag>): RevisionFlag =>
  ({ id: `n${n}`, scope: 'project', type: 'review', note: '', chapterId: null, momentId: null, start: 0, end: 0, snippet: '', stale: false, mergeWith: null, createdAt: `2026-01-0${n}T00:00:00Z`, resolvedAt: null, outcome: '', tree: null, nodeId: null, title: '', became: '', ...over } as RevisionFlag)
const mark = (id: string, kind: DraftMark['kind'], start: number, end: number): DraftMark =>
  ({ id, kind, chapterId: 'c1', momentId: 't1', start, end, text: '', value: 0, plotpointId: null, published: false, createdAt: '2026-01-05T00:00:00Z', resolvedAt: null, stale: false, snippet: TEXTS.c1.t1.slice(start, end), pairId: null } as DraftMark)
const MARKS = [mark('ph', 'placeholder', 19, 21), mark('su', 'setup', 0, 18)]
const FLAGS = [flag(1, { note: 'Is the ferry too early?' }), flag(2, { scope: 'node', tree: 'plot', nodeId: 'heist', type: 'change', note: 'Too easy.' })]
const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

let w: WriterWorkspace
const fns = { next: vi.fn((_t: string) => {}), go: vi.fn(), notes: vi.fn(), outline: vi.fn(), words: vi.fn((_at: { momentId: string; start: number; end: number }) => {}), gone: vi.fn(), chapter: vi.fn((_id: string) => {}) }
function Harness({ stoppedAt, next }: { stoppedAt: StoppedAt | null; next: string }) {
  w = useWriterWorkspace()
  if (!w.hasOpenProject) return null
  return (
    <DraftsProvider w={w}><AssignProvider w={w}><div className="wr"><div className="bk">
      <ProjectTab w={{ ...w, openChapter: fns.chapter }} stoppedAt={stoppedAt} next={next} onNext={fns.next} onContinue={fns.go} onNotes={fns.notes} onOutline={fns.outline} onWords={fns.words} onGone={fns.gone} />
    </div></div></AssignProvider></DraftsProvider>
  )
}
async function open({ stoppedAt = null as StoppedAt | null, next = '', marks = MARKS, flags = FLAGS, daily = {} as Record<string, object>, scrap = [] as object[] } = {}) {
  const draft = draftBackend(TEXTS, marks, flags)
  const index = projectIndex('p1', 'Harbor')
  standInBackend({ p1: { index: { ...index, settings: { ...index.settings, outlineLevels: ['scene'] as never } }, outline: OUTLINE, plot: PLOT } }, (path, method, init) => {
    if (path.endsWith('/activity/facets')) return { daily, sittings: { [day(0)]: 2 } }
    if (path.endsWith('/scrap')) return { entries: scrap }
    // (The server counts a node's words with what is under it.)
    if (path.includes('/analytics')) return { perChapter: [], perBook: [], nodeWordCounts: { t1: 12, c1: 12, f1: 6, s1: 6, c2: 6, b1: 18 } }
    if (path.endsWith('/notes')) return method === 'GET' ? { notes: [] } : JSON.parse(String(init?.body))
    return draft.answer(path, method, init)
  })
  const view = render(<Harness stoppedAt={stoppedAt} next={next} />)
  await waitFor(() => expect(w.projects).toHaveLength(1))
  await act(async () => { await w.openProject('p1') })
  await screen.findByRole('region', { name: 'What is left' })
  return { ...view, user: userEvent.setup() }
}
const part = (name: string) => within(screen.getByRole('region', { name }))

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests(); Object.values(fns).forEach(f => f.mockClear()) })

describe('the Project tab at rest', () => {
  it('says what is left, each line a way to what it counts', async () => {
    const { user } = await open()
    const left = part('What is left')
    // The scenes by how far they have come: the chapter written in and the first scene are drafted, one scene has a summary, one has nothing.
    await waitFor(() => expect(left.getByRole('group', { name: /^Scenes by how far/ }).getAttribute('aria-label')).toBe('Scenes by how far they have come: 1 empty, 1 sketched, 2 drafted, 0 revised, 0 done'))
    await user.click(await left.findByRole('button', { name: /1\s*placeholder to fill/ }))
    expect(fns.notes).toHaveBeenCalledTimes(1)
    await user.click(left.getByRole('button', { name: /1\s*loose scene to place/ }))
    expect(fns.outline).toHaveBeenCalledTimes(1)
    await user.click(left.getByRole('button', { name: /2\s*open notes/ }))
    expect(fns.notes).toHaveBeenCalledTimes(2)
    // A set-up with no payoff is listed by its words, and opens them in the Draft.
    expect(left.getByText(/set-up with no payoff/)).toBeTruthy()
    await user.click(left.getByRole('button', { name: 'The ferry came in.' }))
    expect(fns.words).toHaveBeenCalledWith({ momentId: 't1', start: 0, end: 18 })
    // Where a plotline is intended and has no plotpoint yet: the chapter opens.
    await user.click(left.getByRole('button', { name: /The vault job in .*The vault/ }))
    expect(fns.chapter).toHaveBeenCalledWith('c2')
  })

  it('says nothing is left open when nothing is', async () => {
    await open({ marks: [], flags: [] })
    // (The loose scene and the intended plotline are still there.)
    expect(part('What is left').queryByRole('button', { name: /placeholder|open note/ })).toBeNull()
    expect(part('What is left').getByRole('button', { name: /loose scene/ })).toBeTruthy()
  })

  it('keeps the line for next time and the way back to where the writing stopped', async () => {
    const { user } = await open({ stoppedAt: { nodeId: 's1', offset: 12, at: '2026-12-24T09:30:00Z' }, next: 'the door opens' })
    const next = part('Next')
    expect(next.getByRole('textbox', { name: 'The line left for next time' })).toHaveValue('the door opens')
    await user.type(next.getByRole('textbox', { name: 'The line left for next time' }), '!')
    expect(fns.next).toHaveBeenCalledWith('the door opens!')
    expect(next.getByText(/You stopped in/).textContent).toMatch(/The door.*Dec 24/)
    await user.click(next.getByRole('button', { name: 'Continue' }))
    expect(fns.go).toHaveBeenCalledTimes(1)
  })

  it('has no way back before anything is written', async () => {
    await open()
    expect(part('Next').queryByRole('button', { name: 'Continue' })).toBeNull()
  })

  it('measures the work against the goal, says the trend and logs the sittings, and hides the counts', async () => {
    const { user } = await open({ daily: { [day(0)]: { draft: 500, flagsResolved: 0 }, [day(1)]: { draft: 250, flagsResolved: 0 }, [day(9)]: { draft: 400, flagsResolved: 0 } } })
    const goal = part('Goal and pace')
    // There is a scene still to draft, so the measure is words, against the book's goal.
    await waitFor(() => expect(goal.getByText(/of 1,000 words$/)).toBeTruthy())
    expect(await goal.findByText(/750 words in the last seven days over 2 days, more than the seven before \(400\)\./)).toBeTruthy()
    await user.click(goal.getByRole('button', { name: /Sittings/ }))
    const log = within(goal.getByRole('list', { name: 'The log of sittings' })).getAllByRole('listitem').map(li => li.textContent)
    expect(log).toHaveLength(3)
    expect(log[0]).toMatch(/\+500 words \u00b7 2 sittings/)
    // Hidden, nothing is counted here.
    await user.click(goal.getByRole('switch', { name: 'Hide the counts' }))
    expect(goal.queryByText(/of 1,000 words$/)).toBeNull()
    expect(goal.getByText(/The counts are hidden/)).toBeTruthy()
    await user.click(goal.getByRole('switch', { name: 'Show the counts' }))
    expect(goal.getByText(/of 1,000 words$/)).toBeTruthy()
  })

  it('shows today from the Schedule, and opens the Schedule in the top bar', async () => {
    const { user } = await open()
    const heard = vi.fn()
    window.addEventListener(SCHEDULE_SHOW, heard)
    expect(part('Today').getByText(/Nothing is planned for this project today/)).toBeTruthy()
    await user.click(part('Today').getByRole('button', { name: 'Open the Schedule' }))
    expect(heard).toHaveBeenCalledTimes(1)
    window.removeEventListener(SCHEDULE_SHOW, heard)
  })
})

describe('the parts folded beneath', () => {
  it('opens each from its name, and keeps what was left open', async () => {
    const { user, unmount } = await open()
    for (const name of ['Details', 'Levels', 'Analytics', 'History', 'Delete']) expect(screen.getByRole('button', { name })).toHaveAttribute('aria-expanded', 'false')
    // (The link-only sections of the old settings are not here.)
    expect(screen.queryByRole('region', { name: 'Plan' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Time systems' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Details' }))
    expect(part('Details').getByRole('textbox', { name: 'Title' })).toHaveValue('Harbor')
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByRole('button', { name: 'Delete the project\u2026' })).toBeTruthy()
    unmount()
    render(<Harness stoppedAt={null} next="" />)
    await waitFor(() => expect(w.projects).toHaveLength(1))
    await act(async () => { await w.openProject('p1') })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Details' })).toHaveAttribute('aria-expanded', 'true'))
    expect(screen.getByRole('button', { name: 'Levels' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('has the removed texts in History, restored from there', async () => {
    const { user } = await open({ scrap: [{ momentId: 'gone1', title: 'The cut scene', orphanedAt: '2026-12-01T00:00:00Z', lastChapterId: 'c1', lastChapterTitle: 'The ferry', lastBookTitle: 'Low Water' }] })
    // Its name says there is something to restore before it is opened.
    await waitFor(() => expect(screen.getByText('1 removed')).toBeTruthy())
    await user.click(screen.getByRole('button', { name: 'History' }))
    const removed = part('Removed texts')
    expect(removed.getByText('The cut scene')).toBeTruthy()
    expect(removed.getByText('Words that were cut.')).toBeTruthy()
    expect(removed.getByRole('combobox', { name: 'Put The cut scene at the end of' })).toBeTruthy()
  })
})
