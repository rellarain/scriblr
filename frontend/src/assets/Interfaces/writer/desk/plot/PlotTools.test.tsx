import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MapDoc, MapShape, PlotNode } from '../../../../../api/types'
import { newItem } from '../../../../../designSystem/mockItems'
import { __resetSettingsForTests } from '../../../../../settings/settingsStore'
import { draftBackend } from '../../../../../test/draftBackend'
import { pointerEvent } from '../../../../../test/tileDrag'
import { outlineNode, placing, plotNode, projectIndex, standInBackend } from '../../../../../test/workspaceBackend'
import { __resetCastForTests } from '../../characters/castStore'
import { __resetItemsForTests } from '../../items/itemStore'
import { fitView } from '../../maps/mapView'
import { __resetOutlinesForTests } from '../../maps/placeOutlines'
import { standardSystem } from '../../timeSystem'
import { useWriterWorkspace, type WriterWorkspace } from '../../useWriterWorkspace'
import { DraftsProvider } from '../../bookcase/draft/DraftsProvider'
import { AssignProvider, dropClass, useAssigning } from '../../bookcase/plot/assignTool'
import PlotTab from './PlotTab'

// The Plot tab's tree and what a node's editor holds beside its fields (a place's map, time, the Timeline's views), on the real workspace, with two
// places of an outline beside it to drop a plotpoint on. (What is the tab's own, Here, the short card, adding by name, the View menu and the ticks, is
// in PlotTab.test.tsx.)

const OUTLINE = [
  outlineNode('b1', 'book', null, 'Low Water'), outlineNode('c1', 'chapter', 'b1', 'The ferry'), outlineNode('c2', 'chapter', 'b1', 'The vault', 1), outlineNode('c3', 'chapter', 'b1', 'After', 2),
  outlineNode('c4', 'chapter', 'b1', 'Home', 3), outlineNode('s1', 'scene', 'c2', 'The door'),
]
const PLOT = [
  plotNode('main', 'category', null, 'Main plots', { customFieldDefs: [{ id: 'f1', name: 'Beats' }] }), plotNode('love', 'category', null, 'Love', { order: 1 }),
  plotNode('heist', 'plotline', 'main', 'The vault job', { order: 1, body: 'They go in for the key.', keywords: ['rope'] }), plotNode('fire', 'plotline', 'main', 'A fire'),
  plotNode('p1', 'plotpoint', 'heist', 'The rope is cut', { fieldId: 'f1', placements: [placing('s1', 'front')] }), plotNode('p2', 'plotpoint', 'heist', 'The alarm rings', { fieldId: 'f1', order: 1 }),
]
let w: WriterWorkspace
function Place({ id }: { id: string }) { const tool = useAssigning(); return <div data-testid={`place-${id}`} data-drop={id} className={dropClass(tool, id)} /> }
function Harness() {
  w = useWriterWorkspace()
  if (!w.hasOpenProject) return null
  return (
    <DraftsProvider w={w}><AssignProvider w={w}>
      <div className="wr"><div className="bk"><PlotTab w={w} /></div></div>
      {OUTLINE.map(n => <Place key={n.id} id={n.id} />)}
    </AssignProvider></DraftsProvider>
  )
}
async function open(more: PlotNode[] = [], outline = OUTLINE, own?: (path: string) => unknown) {
  const draft = draftBackend({})
  standInBackend({ p1: { index: projectIndex('p1', 'First'), outline, plot: [...PLOT, ...more] } }, (path, method, init) => {
    const mine = own?.(path)
    if (mine !== undefined) return mine
    if (path.includes('/maps') || path.includes('/presets') || path.endsWith('/characters/all') || path.endsWith('/characters') || path.endsWith('/items/all') || path.endsWith('/items')) return []
    return draft.answer(path, method, init)
  })
  const view = render(<Harness />)
  await waitFor(() => expect(w.projects).toHaveLength(1))
  await act(async () => { await w.openProject('p1') })
  await screen.findByRole('button', { name: 'The vault job' })
  return { ...view, user: userEvent.setup() }
}
type User = ReturnType<typeof userEvent.setup>
const tree = () => within(document.querySelector<HTMLElement>('[data-plottree]')!)
const row = (id: string) => document.querySelector<HTMLElement>(`[data-plottree] [data-row="${id}"]`)
const rows = () => [...document.querySelectorAll<HTMLElement>('[data-plottree] .bkPRow')].map(r => r.dataset.row)
const point = (id: string) => w.plotNodeById.get(id)!
const square = (title: string) => tree().getAllByRole('button', { name: new RegExp(`^${title}: assigned to`) })[0]
const check = (name: string | RegExp) => screen.findByRole('menuitemcheckbox', { name })
// Everything about a node: its row, then the Edit of its card.
async function edit(user: User, name: string) {
  await user.click(tree().getByRole('button', { name }))
  await user.click(screen.getByRole('button', { name: `Edit ${name}` }))
  return within(screen.getByRole('region', { name: `${name}: its editor` }))
}

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests(); __resetOutlinesForTests(); __resetItemsForTests(); __resetCastForTests() })

describe('the tree', () => {
  it('has the writer\u2019s plots first and the elements under them, with how often each plotline and plotpoint is assigned', async () => {
    await open()
    expect(rows().slice(0, 6)).toEqual(['love', 'main', 'fire', 'heist', 'p1', 'p2'])
    expect(rows().slice(6)).toContain('el-character')
    expect(square('The vault job')).toHaveTextContent('0')
    expect(square('The rope is cut')).toHaveTextContent('1')
    expect(square('The alarm rings')).toHaveTextContent('0')
  })

  it('draws what does not touch the chapter chosen without its colour, and leaves it out when only that is asked for', async () => {
    const { user } = await open()
    act(() => { w.pickOutline('c2') })
    expect(row('fire')).toHaveClass('bkPRow--apart')
    expect(row('heist')).not.toHaveClass('bkPRow--apart')
    await user.click(screen.getByRole('button', { name: 'View' }))
    await user.click(await check('Only what touches this chapter'))
    expect(rows()).toEqual(['main', 'heist', 'p1'])
  })

  it('folds a row or a whole level, and unfolds to show what is opened', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Fold Main plots' }))
    expect(row('heist')).toBeNull()
    act(() => { w.focusPlotNode('heist') })
    expect(row('heist')).not.toBeNull()
    await user.click(screen.getByRole('button', { name: 'View' }))
    await user.click(await check('Plotlines'))
    expect(row('p1')).toBeNull()
  })

  it('moves a row by the keys on its grip, in the order it is shown', async () => {
    const { user } = await open()
    screen.getByRole('button', { name: /^Move The vault job/ }).focus()
    await user.keyboard('{ArrowUp}')
    expect(rows().slice(0, 2)).toEqual(['main', 'heist'])
    expect(rows().indexOf('heist')).toBeLessThan(rows().indexOf('fire'))
    await user.click(screen.getByRole('button', { name: 'View' }))
    expect(await check('My own order')).toHaveAttribute('aria-checked', 'true')
  })
})

describe('a plotpoint\u2019s square', () => {
  const box = (id: string, top: number) => { screen.getByTestId(`place-${id}`).getBoundingClientRect = () => ({ left: 0, right: 100, top, bottom: top + 20, width: 100, height: 20, x: 0, y: top, toJSON: () => ({}) }) }
  it('is dragged onto a place that takes it, and gives the chapter its plotline', async () => {
    await open()
    box('c1', 0); box('c2', 40); box('s1', 44); box('b1', 100)
    const move = (y: number) => act(() => { window.dispatchEvent(pointerEvent('pointermove', { clientX: 10, clientY: y })) })
    fireEvent(square('The alarm rings'), pointerEvent('pointerdown', { clientX: 10, clientY: 300 }))
    move(110)
    // (Not on a book; the chapter and its scene may have it, and are marked.)
    expect(screen.getByTestId('place-b1').className).not.toContain('bkDrop')
    expect(screen.getByTestId('place-c1').className).toContain('bkDrop')
    move(48)
    expect(screen.getByTestId('place-s1').className).toContain('bkDropOver')
    expect(screen.getByText('Chapter 2, scene 1: The door', { selector: '.bkGhost *, .bkGhost' })).toBeTruthy()
    act(() => { window.dispatchEvent(pointerEvent('pointerup', { clientX: 10, clientY: 48 })) })
    expect(point('p2').placements?.map(p => p.targetId)).toEqual(['s1'])
    expect(w.outlineNodes.find(n => n.id === 'c2')?.plotlineIds).toEqual(['heist'])
    // Let go away from every place, nothing changes.
    fireEvent(square('The alarm rings'), pointerEvent('pointerdown', { clientX: 10, clientY: 300 }))
    move(400)
    act(() => { window.dispatchEvent(pointerEvent('pointerup', { clientX: 10, clientY: 400 })) })
    expect(point('p2').placements).toHaveLength(1)
  })

  it('lights its places when it is pressed and lists them, to take away or add to', async () => {
    const { user } = await open()
    await user.click(square('The rope is cut'))
    const list = within(screen.getByRole('dialog', { name: 'Where The rope is cut is assigned' }))
    expect(screen.getByTestId('place-s1').className).toContain('bkLit')
    // (Who knows of it is said on the scene's head in the Draft, not here.)
    expect(list.queryByRole('button', { name: /Change awareness/ })).toBeNull()
    await user.click(list.getByRole('button', { name: 'Assign to' }))
    expect(list.queryByRole('button', { name: 'Book: Low Water' })).toBeNull()
    await user.click(list.getByRole('button', { name: 'Chapter 1: The ferry' }))
    expect(point('p1').placements?.map(p => p.targetId)).toEqual(['s1', 'c1'])
    await user.click(list.getByRole('button', { name: 'Take it off Chapter 2, scene 1: The door' }))
    expect(point('p1').placements?.map(p => p.targetId)).toEqual(['c1'])
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('the node\u2019s editor', () => {
  it('changes it, says where its plotpoints are, and goes up to what it is in', async () => {
    const { user } = await open()
    const editor = await edit(user, 'The vault job')
    fireEvent.change(editor.getByLabelText('Title'), { target: { value: 'The heist' } })
    expect(point('heist').title).toBe('The heist')
    expect(editor.getByText('Chapter 2, scene 1: The door')).toBeTruthy()
    // With a plotpoint on the outline it cannot be deleted.
    expect(editor.getAllByRole('button', { name: 'Delete (unavailable)' })[0]).toHaveAttribute('title', 'Take its plotpoints off the outline first')
    await user.click(within(editor.getByRole('group', { name: 'What The heist is in' })).getByRole('button', { name: 'Main plots' }))
    expect(w.focusedPlotNodeId).toBe('main')
  })
})

describe('the elements', () => {
  // The admin's Cast in Character: a category with a subcategory and a cluster under it, and a character put on the category itself when it was made.
  const CAST = [
    plotNode('adm-cast', 'category', null, 'Cast', { element: 'character', locked: true, writerAdds: ['plotline'], order: 5 }),
    plotNode('adm-cast-main', 'subcategory', 'adm-cast', 'Main cast', { locked: true, writerAdds: ['plotline'] }),
    plotNode('adm-cast-heroes', 'cluster', 'adm-cast-main', 'Heroes', { locked: true, writerAdds: ['plotline'] }),
    plotNode('mara', 'plotline', 'adm-cast', 'Mara', { characterId: 'ch-mara' }),
    plotNode('el-items', 'element', null, 'Items', { element: 'items', order: 9 }),
  ]

  it('keeps the admin\u2019s category, subcategory and cluster under an element', async () => {
    await open(CAST)
    const all = rows()
    expect(all.slice(all.indexOf('el-character'), all.indexOf('el-character') + 5)).toEqual(['el-character', 'adm-cast', 'mara', 'adm-cast-main', 'adm-cast-heroes'])
  })

  it('takes a category of the writer\u2019s own, named from its row or made from its editor', async () => {
    const { user } = await open(CAST)
    await user.click(screen.getByRole('button', { name: 'Add a category to Character' }))
    const form = within(screen.getByRole('form', { name: 'A new category' }))
    expect(form.getByText(/in Character/)).toBeTruthy()
    await user.type(form.getByRole('textbox', { name: 'The category\u2019s name' }), 'Minor{Enter}')
    const made = w.plotNodes.find(n => n.kind === 'category' && n.element === 'character' && !n.locked)!
    expect(made).toMatchObject({ title: 'Minor' })
    expect(w.focusedPlotNodeId).toBe(made.id)
    const editor = await edit(user, 'Items')
    await user.click(editor.getByRole('button', { name: 'Category' }))
    expect(w.plotNodes.filter(n => n.kind === 'category' && n.element === 'items')).toHaveLength(1)
  })

  it('says when a character sits above the admin\u2019s lower levels, until it is kept there', async () => {
    const { user } = await open(CAST)
    expect(within(row('mara')!).getByText(/Put here when it was made/)).toBeTruthy()
    await user.click(within(row('mara')!).getByRole('button', { name: 'Keep it here' }))
    expect(within(row('mara')!).queryByText(/Put here when it was made/)).toBeNull()
  })
})

describe('a place\u2019s map (ST4)', () => {
  const vale: MapShape = {
    id: 'sh_vale', layerId: 'shapes', type: 'region', name: 'Tarrow Vale', mapIds: ['map_vale'], outlineOf: 'map_vale', width: 0.2,
    points: [[2, 2], [12, 2], [12, 10], [2, 10]].map(([x, y]) => ({ x, y, smooth: false, hx: null, hy: null })),
  } as MapShape
  const doc = (id: string, title: string, level: MapDoc['level'], shapes: MapShape[] = []): MapDoc => ({
    schemaVersion: 2, id, title, level, mapFormat: 3, base: { biome: 'plain', height: 0 }, units: 'metric', parentId: null, order: 0, width: 40, height: 30,
    cellSize: 2, unit: 'km', pace: null, layers: [{ id: 'shapes', name: 'Regions and lines', kind: 'shapes', visible: true, locked: false }],
    labels: [], shapes, scaleBar: true, compass: true, legend: false, updatedAt: 'x',
  })
  // ST6: Kesh has a map below it, its underground, with a tunnel and an entrance back up.
  const tunnel = { ...vale, id: 'sh_tunnel', type: 'line', name: '', mapIds: [], outlineOf: null, depth: 30 } as MapShape
  const upward = { ...vale, id: 'sh_up', name: '', outlineOf: null, kind: 'way:entrance', mapIds: ['map_kesh'], points: vale.points.map(p => ({ ...p, x: p.x + 20 })) } as MapShape
  const MAPS: Record<string, MapDoc> = {
    map_kesh: doc('map_kesh', 'Kesh', 'continental', [vale]), map_vale: doc('map_vale', 'Tarrow Vale', 'regional'),
    map_under: { ...doc('map_under', 'Kesh: Underground', 'continental', [tunnel, upward]), parentId: 'map_kesh', floor: { order: -1, name: '' } },
  }
  const PLACES = [
    plotNode('kesh', 'place', null, 'Kesh', { level: 'continental', mapId: 'map_kesh', body: 'Salt flats and a harbour.' }),
    plotNode('vale', 'place', 'kesh', 'Tarrow Vale', { level: 'regional', mapId: 'map_vale', keywords: ['mill'] }),
  ]
  async function openPlaces() {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const { user } = await open(PLACES, OUTLINE.map(n => (n.id === 's1' ? { ...n, placeIds: ['vale'] } : n)), path => {
      if (path === '/projects/p1/maps') return Object.values(MAPS).map(m => ({ id: m.id, title: m.title, level: m.level, parentId: m.parentId, order: 0, width: m.width, height: m.height, updatedAt: 'x', floor: m.floor ?? null, versionOf: null }))
      if (path === '/projects/p1/maps/outlines/all') return Object.values(MAPS).filter(m => !m.floor).map(m => ({ mapId: m.id, level: m.level, width: m.width, height: m.height, outlines: m.shapes.map(sh => ({ shapeId: sh.id, mapId: sh.outlineOf, type: sh.type, points: sh.points })) }))
      if (path === '/projects/p1/items/all') return [{ ...newItem('itm-mill', { name: 'The millstone' }, 0), holdings: [{ id: 'h1', holders: ['place:map_kesh/sh_vale'], at: '', note: '', amount: null }] }]
      const one = /^\/projects\/p1\/maps\/(map_\w+)$/.exec(path)
      return one ? MAPS[one[1]] : undefined
    })
    await edit(user, 'Kesh')
    await screen.findByRole('img', { name: 'Kesh, a map 40 by 30 squares, with 1 place on it' })
    return user
  }
  const pane = () => within(document.querySelector<HTMLElement>('.bkPane--node')!)

  it('opens a place\u2019s map to be read, with its level and size, and the tree says what is in each place at a glance', async () => {
    await openPlaces()
    expect(pane().getByText('Continent \u00b7 40 \u00d7 30 squares of 2 km')).toBeTruthy()
    expect(pane().getByRole('button', { name: /Scrollable/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(row('kesh')!).getByText('1 place, 1 set here')).toBeTruthy()
    expect(within(row('vale')!).getByText('1 set here')).toBeTruthy()
    expect(within(row('vale')!).getByRole('img', { name: 'The outline of Tarrow Vale' })).toBeTruthy()
  })

  it('switches to the map below a place\u2019s map at the top left, and an entrance there leads back up to the surface (ST6)', async () => {
    const user = await openPlaces()
    const floors = within(await pane().findByRole('group', { name: 'Surface and underground' }))
    expect(floors.getByRole('button', { name: 'Surface' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(floors.getByRole('button', { name: 'Underground' }))
    const canvas = await screen.findByRole('img', { name: 'Kesh: Underground, a map 40 by 30 squares' })
    // The entrance, 22 to 32 squares across: a click on it goes back up.
    const view = fitView(40, 30, 800, 520)
    const at = { clientX: view.x + 26 * view.zoom, clientY: view.y + 6 * view.zoom }
    act(() => { fireEvent(canvas, pointerEvent('pointermove', at)) })
    expect(screen.getByRole('status')).toHaveTextContent('Entrance to the surface')
    act(() => { fireEvent(canvas, pointerEvent('pointerdown', at)) })
    act(() => { fireEvent(canvas, pointerEvent('pointerup', at)) })
    expect(await screen.findByRole('img', { name: 'Kesh, a map 40 by 30 squares, with 1 place on it' })).toBeTruthy()
    expect(floors.getByRole('button', { name: 'Surface' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('goes wide, folding the list to a strip, and brings it back', async () => {
    const user = await openPlaces()
    await user.click(pane().getByRole('button', { name: 'Go wide: fold the tree to a strip' }))
    expect(screen.queryByLabelText('Search the plot')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Show the tree' }))
    expect(screen.getByLabelText('Search the plot')).toBeTruthy()
  })

  it('goes wide by itself for Editable and back as it was when the map is read again, and wide by the button stays (R0 FX4)', async () => {
    const user = await openPlaces()
    await user.click(pane().getByRole('button', { name: /Editable/ }))
    expect(screen.queryByLabelText('Search the plot')).toBeNull()
    await user.click(pane().getByRole('button', { name: /Scrollable/ }))
    expect(screen.getByLabelText('Search the plot')).toBeTruthy()
    // Wide by the writer's own press: reading the map again leaves it wide.
    await user.click(pane().getByRole('button', { name: 'Go wide: fold the tree to a strip' }))
    await user.click(pane().getByRole('button', { name: /Editable/ }))
    await user.click(pane().getByRole('button', { name: /Scrollable/ }))
    expect(screen.queryByLabelText('Search the plot')).toBeNull()
  })

  it('opens the map\u2019s details in a drawer over it, and closes it', async () => {
    const user = await openPlaces()
    await user.click(pane().getByRole('button', { name: 'Details of Kesh' }))
    const drawer = screen.getByRole('complementary', { name: 'Details of Kesh' })
    expect(within(drawer).getByDisplayValue('Salt flats and a harbour.')).toBeTruthy()
    await user.click(within(drawer).getByRole('button', { name: 'Close the details' }))
    expect(screen.queryByRole('complementary', { name: 'Details of Kesh' })).toBeNull()
  })

  it('opens a place pointed at on the map, the tree and the editor following', async () => {
    await openPlaces()
    const canvas = screen.getByRole('img', { name: /Kesh, a map/ })
    // The viewer's fallback size is 800 by 520 in jsdom: the vale's outline, 2 to 12 squares across, is near the middle of the map's left half.
    const view = fitView(40, 30, 800, 520)
    const at = { clientX: view.x + 6 * view.zoom, clientY: view.y + 6 * view.zoom }
    act(() => { fireEvent(canvas, pointerEvent('pointerdown', at)) })
    act(() => { fireEvent(canvas, pointerEvent('pointerup', at)) })
    expect(w.focusedPlotNodeId).toBe('vale')
    await screen.findByRole('img', { name: 'Tarrow Vale, a map 40 by 30 squares' })
  })

  it('shows a place\u2019s popup with what is said of it, the items kept there and where it is set, and pins it', async () => {
    const user = await openPlaces()
    const canvas = screen.getByRole('img', { name: /Kesh, a map/ })
    const view = fitView(40, 30, 800, 520)
    act(() => { fireEvent(canvas, pointerEvent('pointermove', { clientX: view.x + 6 * view.zoom, clientY: view.y + 6 * view.zoom })) })
    const pop = await screen.findByRole('dialog', { name: 'Tarrow Vale' })
    expect(within(pop).getByText('Region')).toBeTruthy()
    expect(within(pop).getByText('mill')).toBeTruthy()
    await waitFor(() => expect(within(pop).getByText(/The millstone/)).toBeTruthy())
    expect(within(pop).getByText('1 set here')).toBeTruthy()
    expect(within(pop).getByText('The door')).toBeTruthy()
    await user.click(within(pop).getByRole('button', { name: 'Pin Tarrow Vale' }))
    const pinned = within(screen.getByRole('group', { name: 'Pinned places' }))
    expect(pinned.getByRole('dialog', { name: 'Tarrow Vale' })).toBeTruthy()
    await user.click(pinned.getByRole('button', { name: 'Unpin Tarrow Vale' }))
    expect(screen.queryByRole('group', { name: 'Pinned places' })).toBeNull()
  })
})

describe('time on the plot (ST9)', () => {
  it('sets up the calendars on the Timeline element, which takes no categories', async () => {
    const { user } = await open([plotNode('el-timeline', 'element', null, 'Timeline', { element: 'timeline' })])
    expect(within(row('el-timeline')!).queryByRole('button', { name: /Add a category/ })).toBeNull()
    await edit(user, 'Timeline')
    const pane = within(document.querySelector<HTMLElement>('[data-knode="el-timeline"]')!)
    // (It opens on its lanes, ST10, which ask for a calendar first.)
    expect(pane.getByRole('button', { name: 'Lanes' })).toHaveAttribute('aria-pressed', 'true')
    expect(pane.getByText('Set up a calendar first, in Time systems.')).toBeInTheDocument()
    await user.click(pane.getByRole('button', { name: 'Time systems' }))
    await user.click(pane.getByRole('button', { name: 'Add calendar' }))
    expect(w.activeProject?.settings.timeSystems.map(s => s.name)).toEqual(['Gregorian calendar'])
    await user.click(pane.getByRole('button', { name: 'Element' }))
    expect(pane.getByText(/Nothing is filed under the Timeline/)).toBeInTheDocument()
  })

  it('gives a plotline a span and a plotpoint its own time', async () => {
    const { user } = await open()
    const editor = await edit(user, 'The vault job')
    expect(editor.getByRole('group', { name: 'Span of The vault job' })).toBeInTheDocument()
    act(() => { w.updateTimeSystems([{ id: 'cal', name: 'Days', units: [{ id: 'day', label: 'Day', kind: 'number', names: [], start: 1 }] }], true) })
    await user.click(editor.getByRole('button', { name: 'Start of The vault job' }))
    await user.type(screen.getByLabelText('Type the time'), 'Day 3{Enter}')
    expect(point('heist').span).toEqual({ start: { system: 'cal', values: { day: 3 } } })
    await user.click(editor.getByRole('button', { name: 'Time of The rope is cut' }))
    await user.type(screen.getByLabelText('Type the time'), 'Day 5{Enter}')
    expect(point('p1').time).toEqual({ system: 'cal', values: { day: 5 } })
  })
})

describe('the Timeline\u2019s views (ST10)', () => {
  const on = (year: number, month = 0, day = 1) => ({ system: 'standard', values: { year, month, day } })
  async function timeline() {
    const view = await open([plotNode('el-timeline', 'element', null, 'Timeline', { element: 'timeline' })])
    act(() => { w.updateTimeSystems([standardSystem()], true) })
    act(() => { w.setPlotTime('p1', { time: on(1884, 2, 3) }); w.setPlotTime('p2', { time: on(1886, 6, 1) }); w.setPlotTime('heist', { span: { start: on(1880), end: on(1890) } }) })
    await edit(view.user, 'Timeline')
    return { ...view, pane: within(document.querySelector<HTMLElement>('[data-knode="el-timeline"]')!) }
  }

  it('shows what has a time on a lane of its calendar, and a dot opens its moment, from which it opens where it is kept', async () => {
    const { user, pane } = await timeline()
    expect(pane.getByRole('group', { name: 'Lane: Scenes' })).toBeInTheDocument()
    const lane = within(pane.getByRole('group', { name: 'Lane: Standard date & time' }))
    expect(lane.getByRole('button', { name: /^Span: The vault job, .*1880 to .*1890/ })).toBeInTheDocument()
    await user.click(lane.getByRole('button', { name: /^Plotpoint: The rope is cut, .*March 3, 1884/ }))
    const moment = within(pane.getByRole('region', { name: 'A moment' }))
    expect(moment.getByRole('heading', { name: /March 3, 1884/ })).toBeInTheDocument()
    await user.click(moment.getByRole('button', { name: 'The moment after' }))
    expect(moment.getByRole('heading', { name: /July 1, 1886/ })).toBeInTheDocument()
    // (A plotpoint opens on its plotline.)
    await user.click(moment.getByRole('button', { name: 'The alarm rings' }))
    expect(w.focusedPlotNodeId).toBe('heist')
  })

  it('zooms level by level, and filters by an era', async () => {
    const { user, pane } = await timeline()
    await user.click(pane.getByRole('button', { name: 'Months' }))
    expect(pane.getByRole('button', { name: 'Months' })).toHaveAttribute('aria-pressed', 'true')
    act(() => { w.setTimelineEras([{ id: 'era1', name: 'Before the job', start: on(1879), end: on(1883, 11, 31), hue: 30 }]) })
    expect(pane.getByRole('group', { name: 'Eras, in time order' })).toBeInTheDocument()
    await user.selectOptions(pane.getByLabelText('Only an era'), 'era1')
    const lane = within(pane.getByRole('group', { name: 'Lane: Standard date & time' }))
    // The span crosses the era; the plotpoints are after it.
    expect(lane.getByRole('button', { name: /^Span: The vault job/ })).toBeInTheDocument()
    expect(lane.queryByRole('button', { name: /^Plotpoint:/ })).toBeNull()
    await user.click(pane.getByRole('button', { name: 'Show everything' }))
    expect(lane.getAllByRole('button', { name: /^Plotpoint:/ })).toHaveLength(2)
  })

  it('draws an era by dragging across the eras\u2019 row, then names it, or makes one with + Era', async () => {
    const { user, pane } = await timeline()
    const strip = pane.getByRole('group', { name: 'Eras: drag across to draw one' })
    fireEvent(strip, pointerEvent('pointerdown', { clientX: 100 }))
    fireEvent(strip, pointerEvent('pointermove', { clientX: 300 }))
    fireEvent(strip, pointerEvent('pointerup', { clientX: 300 }))
    const eras = () => w.plotNodeById.get('el-timeline')!.eras ?? []
    expect(eras()).toHaveLength(1)
    expect(eras()[0].start.system).toBe('standard')
    await user.type(pane.getByLabelText('Name of the era'), 'The flood years')
    expect(eras()[0].name).toBe('The flood years')
    await user.click(pane.getByRole('button', { name: 'Era' }))
    expect(eras().map(e => e.name)).toEqual(['The flood years', 'New era'])
  })

  it('lists its moments under the Timeline in the tree, by year and month; one opens it', async () => {
    const { user, pane } = await timeline()
    await user.click(tree().getByRole('button', { name: 'Unfold the moments of the Timeline' }))
    await user.click(await tree().findByRole('button', { name: 'Unfold 1884' }))
    await user.click(tree().getByRole('button', { name: 'Unfold March' }))
    await user.click(tree().getByRole('button', { name: /March 3, 1884/ }))
    expect(pane.getByRole('button', { name: 'A moment' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(pane.getByRole('region', { name: 'A moment' })).getByRole('heading', { name: /March 3, 1884/ })).toBeInTheDocument()
  })
})
