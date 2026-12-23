import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutlineNode } from '../../../../../api/types'
import { emptyPlanner, newChecklist, newPhase, newTask, type Planner } from '../../../../../lib/facets'
import { addDays } from '../../../../../lib/projection'
import { __resetSettingsForTests } from '../../../../../settings/settingsStore'
import { draftBackend } from '../../../../../test/draftBackend'
import { outlineNode, plotNode, projectIndex, standInBackend } from '../../../../../test/workspaceBackend'
import { __resetPlanStoreForTests } from '../../schedule/planStore'
import { SCHEDULE_TIMELINE } from '../../../../../schedule/global/openRequest'
import { localToday } from '../../schedule/useSchedule'
import { useWriterWorkspace, type WriterWorkspace } from '../../useWriterWorkspace'
import { NO_BARS } from '../shelfBars'
import OpenShelf from '../OpenShelf'

// The Project settings tile in the open shelf, on the real workspace.
const today = localToday()
const on = (node: OutlineNode, over: Partial<OutlineNode>): OutlineNode => ({ ...node, ...over })
const free = (id: string, parentId: string | null) => on(outlineNode(id, 'moment', parentId, '', -1), { freeDraft: true })
const OUTLINE = [
  outlineNode('b1', 'book', null, 'Low Water'), outlineNode('c1', 'chapter', 'b1', 'The vault'), on(outlineNode('s1', 'scene', 'c1', 'The door'), { location: 'The old pier' }), on(outlineNode('s2', 'scene', 'c1', 'The way down', 1), { location: 'The old pier' }), free('f1', 's1'), free('f2', 's2'),
]
const JOINED = [outlineNode('b1', 'book', null, 'Low Water'), on(outlineNode('c1', 'chapter', 'b1', 'The vault'), { synopsis: 'Scenes: The door, The way down.' }), free('whole', 'c1')]
const PLOT = [plotNode('yard', 'place', null, 'The yard', { element: 'setting', level: 'local', mapId: 'm-yard' })]
const PLAN: Planner = {
  ...emptyPlanner(), phases: [newPhase('ph', 'Outlining', { start: addDays(today, -5), end: addDays(today, 5), status: 'active' })], checklists: [newChecklist('l1', 'Chapters', { phaseId: 'ph' })],
  items: [newTask('i1', 'The north canal', today, { listId: 'l1', dueDate: addDays(today, 2) }), newTask('i2', 'The tides', today, { listId: 'l1', doneOn: today })],
}

let w: WriterWorkspace
const closed = vi.fn()
function Harness({ width = 1300 }: { width?: number }) {
  w = useWriterWorkspace()
  return w.hasOpenProject ? <OpenShelf w={w} width={width} height={800} pen="" bars={NO_BARS} onClose={closed} onQuiet={() => {}} /> : null
}
async function open() {
  const index = projectIndex('p1', 'Harbor'), draft = draftBackend({ c1: { f1: 'One.', f2: 'Two.' } })
  const settings = { ...index.settings, outlineLevels: ['book', 'chapter', 'scene'] as never }
  let plan = PLAN
  const asked: string[] = []
  const api = standInBackend({ p1: { index: { ...index, settings }, outline: OUTLINE, plot: PLOT } }, (path, method, init) => {
    if (method !== 'GET') asked.push(`${method} ${path.replace('/projects/p1', '')}`)
    if (path.endsWith('/planner')) { if (method === 'PUT') plan = JSON.parse(String(init!.body)); return plan }
    if (path.endsWith('/activity/facets')) return { today, events: [], daily: {}, monthly: {} }
    if (path.endsWith('/outline/levels/scene/off')) {
      draft.server.texts = { c1: { whole: 'One.\n\nTwo.' } }
      return { outline: { schemaVersion: 2, nodes: JOINED }, plot: { schemaVersion: 1, nodes: PLOT }, project: { ...index, settings: { ...settings, outlineLevels: ['book', 'chapter'] } }, drafts: [{ chapterId: 'c1', updatedAt: '', moments: { whole: { body: 'One.\n\nTwo.', wordCount: 2, updatedAt: '' } } }] }
    }
    if (path.endsWith('/maps') && method === 'POST') return { id: 'map1', title: JSON.parse(String(init!.body)).title }
    if (method === 'GET' && /\/(revision-summaries|characters|items|maps)$|\/schedule\//.test(path)) return []
    if (path.endsWith('/notes')) return { notes: [] }
    if (path.endsWith('/scrap')) return { entries: [] }
    return draft.answer(path, method, init)
  })
  render(<Harness />)
  await waitFor(() => expect(w.projects).toHaveLength(1))
  await act(async () => { await w.openProject('p1') })
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Harbor: project settings' }))
  await screen.findByRole('region', { name: 'Plan' })
  return { api, asked, server: draft.server, user }
}
const part = (name: string) => within(screen.getByRole('region', { name }))

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests(); __resetPlanStoreForTests(); closed.mockClear() })
afterEach(() => { vi.unstubAllGlobals() })

describe('Project settings', () => {
  it('names and describes the project, and Undo takes it back', async () => {
    const { user, api } = await open()
    const title = part('Details').getByLabelText('Title')
    await user.clear(title)
    // (Nothing typed is not a name: it stays until there is one.)
    expect(w.activeProject!.title).toBe('Harbor')
    await user.type(title, 'The Glass Harbor')
    fireEvent.change(part('Details').getByLabelText('Description of the project'), { target: { value: 'A vault in a sunken town.' } })
    expect(w.activeProject).toMatchObject({ title: 'The Glass Harbor', settings: { description: 'A vault in a sunken town.' } })
    await act(async () => { await w.saveNow() })
    expect(api.saved.settings.at(-1)).toMatchObject({ title: 'The Glass Harbor', description: 'A vault in a sunken town.' })
    act(() => w.history.undo('settings'))
    expect(w.activeProject!.settings.description ?? '').not.toBe('A vault in a sunken town.')
  })

  it('asks before a level in use goes, and moves its texts up on the page that shows them', async () => {
    const { user, asked } = await open()
    act(() => w.pickOutline('c1'))
    await waitFor(() => expect(document.querySelectorAll('.bkProse')).toHaveLength(2))
    const levels = part('Outline levels')
    await user.click(levels.getByRole('switch', { name: 'Scenes: switch off' }))
    const sure = within(levels.getByRole('alertdialog', { name: 'Switch scenes off?' }))
    expect(sure.getByText('There are 2 scenes in the outline.')).toBeTruthy()
    await user.click(sure.getByRole('button', { name: 'Keep them' }))
    expect(asked.some(a => a.includes('/levels/'))).toBe(false)
    await user.click(levels.getByRole('switch', { name: 'Scenes: switch off' }))
    await user.click(levels.getByRole('button', { name: 'Switch off and move up' }))
    await levels.findByText('Scenes are off.')
    expect(asked.filter(a => a.includes('/levels/'))).toEqual(['POST /outline/levels/scene/off'])
    expect(levels.getByRole('switch', { name: 'Scenes: switch on' }).getAttribute('aria-checked')).toBe('false')
    expect(w.outlineNodes.map(n => n.id)).toEqual(['b1', 'c1', 'whole'])
    await waitFor(() => expect([...document.querySelectorAll('.bkProse')].map(e => e.textContent)).toEqual(['One.Two.']))
    // Undo does not go back past it.
    expect(w.history.canUndo('outline')).toBe(false)
  })

  it('switches a level on at once', async () => {
    const { user, api } = await open()
    await user.click(part('Outline levels').getByRole('switch', { name: 'Acts: switch on' }))
    await part('Outline levels').findByText('Acts are on.')
    expect(api.saved.settings.at(-1)).toEqual({ outlineLevels: ['book', 'chapter', 'act', 'scene'] })
    expect(part('Outline levels').getByRole('switch', { name: 'Acts: switch off' })).toBeTruthy()
  })

  it('has the Setting levels: a level a place is at stays on, another switches off, and each has the colour a new place starts with', async () => {
    const { user } = await open()
    // (Places to sort is gone: the upgrade to file version 14 links every typed name to a place, ST3.)
    expect(screen.queryByRole('region', { name: 'Places to sort' })).toBeNull()
    const levels = part('Setting levels')
    expect(levels.getByText('1 place')).toBeTruthy()
    expect(levels.getByTitle('A place is at this level')).toBeTruthy()
    expect(levels.queryByRole('switch', { name: /^Local/ })).toBeNull()
    await user.click(levels.getByRole('switch', { name: 'Dimensional: switch off' }))
    await waitFor(() => expect(w.activeProject?.settings.settingLevels).toEqual(['intergalactic', 'galactic', 'planetary', 'continental', 'national', 'regional', 'local', 'architectural', 'interior']))
    expect(levels.getByRole('switch', { name: 'Dimensional: switch on' })).toHaveAttribute('aria-checked', 'false')
    await user.click(levels.getByRole('button', { name: 'Local colour' }))
    expect(levels.getByRole('button', { name: 'Local colour' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('points to the plan, which is set up on the Schedule\u2019s timeline, and has no plan of its own', async () => {
    const { user } = await open()
    const p = part('Plan')
    expect(p.getByText(/The plan is set up on the Schedule.s timeline/)).toBeInTheDocument()
    const asked = vi.fn()
    window.addEventListener(SCHEDULE_TIMELINE, asked)
    await user.click(p.getByRole('button', { name: 'Show the plan' }))
    window.removeEventListener(SCHEDULE_TIMELINE, asked)
    expect(asked).toHaveBeenCalledTimes(1)
    for (const gone of ['Routines', 'Checklists', 'Goals', 'Schedule', 'Revision passes']) expect(screen.queryByRole('region', { name: gone })).toBeNull()
  })

  it('keeps how the text looks and what typing does', async () => {
    const { user, api } = await open()
    const f = part('Draft formatting')
    fireEvent.change(f.getByLabelText('Paragraph indent (spaces)'), { target: { value: '2' } })
    await user.click(f.getByLabelText(/misspelt/))
    await act(async () => { await w.saveNow() })
    expect(api.saved.settings.at(-1)).toMatchObject({ draftFormat: { paragraphIndentSpaces: 2, textAlign: 'left' }, spelling: false, smartTyping: true })
    await user.click(f.getByRole('button', { name: 'Back to the plain page' }))
    expect(w.activeProject!.settings.draftFormat!.paragraphIndentSpaces).toBe(6)
  })

  it('exports what is chosen in the Outline, and deletes the project only when asked twice', async () => {
    const { user, asked } = await open()
    expect(part('Export').getByText(/Choose a book or a chapter/)).toBeTruthy()
    act(() => w.pickOutline('c1'))
    expect(part('Export').getByRole('button', { name: /This chapter/ })).toBeTruthy()
    await user.click(part('Delete').getByRole('button', { name: /Delete the project/ }))
    await user.click(part('Delete').getByRole('button', { name: 'Keep it' }))
    expect(asked).not.toContain('DELETE ')
    await user.click(part('Delete').getByRole('button', { name: /Delete the project/ }))
    await user.click(part('Delete').getByRole('button', { name: 'Delete the project' }))
    await waitFor(() => expect(closed).toHaveBeenCalled())
    expect(asked).toContain('DELETE ')
  })
})
