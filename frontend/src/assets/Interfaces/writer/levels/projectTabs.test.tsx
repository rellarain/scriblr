import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as resourcesApi from '../../../../api/resourcesApi'
import type { OutlineNode, PlotNode } from '../../../../api/types'
import { __resetSettingsForTests } from '../../../../settings/settingsStore'
import { useProjectTabs } from './projectTabs'
import { mockFetch } from '../../../../test/mockFetch'
import { makeWorkspace } from '../../../../test/makeWorkspace'

// The big editors are stood in for: they have their own tests.
vi.mock('../PlotView', () => ({ default: () => <div>plot editor</div> }))
vi.mock('../shelf/StructureTile', () => ({ default: () => <div>structure editor</div> }))
vi.mock('../ProjectEditor', () => ({ default: () => <div>project editor</div> }))
vi.mock('../plan/ProjectConsole', () => ({ default: () => <div>plan console</div> }))
vi.mock('../schedule/ScheduleConsole', () => ({ default: () => <div>schedule console</div> }))
vi.mock('../history/HistoryTab', () => ({ default: () => <div>activity log</div> }))
vi.mock('../outline/OutlineTemplates', () => ({ TemplatesTile: () => <div>templates</div> }))
vi.mock('../HueSlider', () => ({ default: () => <div>colour slider</div> }))
vi.mock('../shelf/ShelfAnalytics', () => ({ default: () => <div>analytics</div> }))
vi.mock('./projectConsoles', () => ({
  DraftConsole: () => <div>draft console</div>,
  ReviewConsole: ({ pagesComponent }: { pagesComponent: string }) => <div>review console ({pagesComponent})</div>,
  OpenBookTile: () => <div>open book</div>,
}))

beforeEach(() => {
  window.localStorage.clear()
  __resetSettingsForTests()
  mockFetch()
  vi.spyOn(resourcesApi, 'getResources').mockResolvedValue({ schemaVersion: 1, nodes: [], content: {}, assessments: {} })
})

const outline = (id: string, kind: OutlineNode['kind'], parentId: string | null, over: Partial<OutlineNode> = {}): OutlineNode =>
  ({ id, kind, parentId, order: 0, title: id, synopsis: '', draftRef: null, ...over } as OutlineNode)
const plot = (id: string, kind: PlotNode['kind'], parentId: string | null, over: Partial<PlotNode> = {}): PlotNode =>
  ({ id, kind, parentId, order: 0, title: id, body: '', placements: [], customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null, sourceFieldId: null, fieldId: null, refId: null, awareness: null, ...over } as PlotNode)

const outlineNodes = [outline('b1', 'book', null, { title: 'Book One' }), outline('c1', 'chapter', 'b1'), outline('c2', 'chapter', 'b1')]
const plotNodes = [plot('cat', 'category', null, { title: 'Romance' }), plot('line', 'plotline', 'cat')]
const w = makeWorkspace({
  activeProjectId: 'p1', activeProject: { projectId: 'p1', title: 'Orchard', settings: { description: 'A frost-bitten orchard.' } },
  outlineNodes, plotNodes, openBook: vi.fn(), addOutlineNode: vi.fn(), renameProject: vi.fn(), describeProject: vi.fn(),
  projectHueSlider: () => ({ hue: 200, centre: null, range: 360, onChange: vi.fn() }),
  saveStatus: { dirty: false, saving: false, error: undefined, lastSavedAt: null }, saveNow: async () => {}, saveCountdown: { nextSaveAt: null, wait: null }, history: { canUndo: () => false, canRedo: () => false, undo: () => {}, redo: () => {} },
})

function Harness({ size }: { size: 'mid' | 'max' }) {
  const t = useProjectTabs(w, size, { pagesComponent: 'footnote', onPagesComponent: () => {} })
  return <div><header>{t.headerExtras}</header><main>{t.body}</main></div>
}

const tile = (id: string) => document.querySelector(`[data-tile-id="${id}"]`) as HTMLElement | null

describe('the project\'s tabs (the four consoles, R2: Plot, Outline, Draft and Review; the Project console is in Settings since SC2)', () => {
  it('are the four consoles (the characters, items and places are in Plot since SL5); Help and Settings open the column on the right (SR3, SC1)', async () => {
    const user = userEvent.setup()
    render(<Harness size="max" />)
    const names = within(screen.getByRole('toolbar', { name: 'Tabs' })).getAllByRole('button').map(b => b.getAttribute('aria-label'))
    expect(names).toEqual(['Plot', 'Outline', 'Draft', 'Review'])
    await user.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('region', { name: 'Settings' })).toHaveClass('sideCol')
    expect(within(screen.getByRole('region', { name: 'Settings' })).getByText('project editor')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.queryByRole('region', { name: 'Settings' })).toBeNull()
  })

  it('open on the Plot console; the Project console has no tab of its own', () => {
    render(<Harness size="max" />)
    expect(within(tile('plot')!).getByText('plot editor')).toBeTruthy()
    expect(tile('project')).toBeNull()
    expect(tile('summary')).toBeNull()
  })

  it('open the Outline console beside it: Structure (the tree and its editor, SL6), the open book and Templates', async () => {
    const user = userEvent.setup()
    render(<Harness size="max" />)
    await user.click(screen.getByRole('button', { name: 'Outline' }))
    expect(within(tile('structure')!).getByText('structure editor')).toBeTruthy()
    expect(within(tile('book')!).getByText('open book')).toBeTruthy()
    expect(within(tile('templates')!).getByText('templates')).toBeTruthy()
  })

  it('open the Draft and Review consoles side by side, Review told which of the formatted copy\'s tools is open', async () => {
    const user = userEvent.setup()
    render(<Harness size="max" />)
    await user.click(screen.getByRole('button', { name: 'Draft' }))
    await user.click(screen.getByRole('button', { name: 'Review' }))
    expect(within(tile('draft')!).getByText('draft console')).toBeTruthy()
    expect(within(tile('review')!).getByText('review console (footnote)')).toBeTruthy()
    expect(tile('plot')).toBeTruthy() // still open beside them
  })

  it('show a console in one column at Mid, and open a book from Structure\'s summary', async () => {
    const user = userEvent.setup()
    render(<Harness size="mid" />)
    expect(document.querySelector('.wrTabPane--console')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Outline' }))
    await user.click(screen.getByRole('button', { name: /^Book One\s*\d+ ch$/ })) // Structure's summary row (the Timeline names it too)
    expect(w.openBook).toHaveBeenCalledWith('b1')
  })

  it('show the plot editor under Plot, and the project editor under Settings', async () => {
    const user = userEvent.setup()
    render(<Harness size="mid" />)
    await user.click(screen.getByRole('button', { name: 'Plot' }))
    expect(screen.getByText('plot editor')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'New book' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByText('project editor')).toBeTruthy()
  })
})
