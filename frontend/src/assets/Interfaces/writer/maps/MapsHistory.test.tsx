import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MapDoc, MapShape, OutlineNode } from '../../../../api/types'
import { newMap } from '../../../../designSystem/mockMaps'
import { mapsBackend } from '../../../../test/mapsBackend'
import MapsConsole from './MapsConsole'

// jsdom has no canvas: the canvas draws nothing here (drawing is covered by the pure tests), but picking reads the map as it is shown.
beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null) })

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, order: number, title: string): OutlineNode => ({
  id, kind, parentId, order, title, synopsis: '', draftRef: null, flag: null, color: null, chapterCountTarget: null, plotlineIds: [], wordCountGoal: null,
})
const OUTLINE = [node('b1', 'book', null, 0, 'Book'), node('c1', 'chapter', 'b1', 0, 'Arrival'), node('c2', 'chapter', 'b1', 1, 'The flood'), node('c3', 'chapter', 'b1', 2, 'After')]
const pt = (x: number, y: number) => ({ x, y, smooth: false, hx: null, hy: null })
const MILL: MapShape = {
  id: 'mill', layerId: 'shapes', type: 'region', points: [pt(2, 2), pt(4, 2), pt(4, 4), pt(2, 4)], style: 'solid', color: null, width: 0.25, fill: null,
  opacity: 0.4, pattern: 'solid', name: 'The Mill', mapIds: [],
}
const world = (): MapDoc => {
  const doc = newMap('map_a', { title: 'Known World', level: 'regional', width: 8, height: 6, cellSize: 1, unit: 'km' }, 0)
  return { ...doc, shapes: [MILL] } as MapDoc
}

async function open() {
  const backend = mapsBackend([world()])
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => (
    String(url).endsWith('/characters/all') ? { ok: true, status: 200, statusText: 'OK', json: async () => [], text: async () => '[]' } : backend.fetch(url, init)
  )))
  render(<MapsConsole projectId="p1" outline={OUTLINE} />)
  await screen.findByRole('heading', { name: 'Maps', level: 2 })
  return backend
}
const save = () => screen.getByRole('button', { name: 'Save' })
const puts = (b: ReturnType<typeof mapsBackend>) => b.fetch.mock.calls.filter(c => (c[1] as RequestInit | undefined)?.method === 'PUT')
const lastPut = (b: ReturnType<typeof mapsBackend>) => JSON.parse((puts(b).at(-1)![1] as RequestInit).body as string) as MapDoc
// The 8 x 6 map is fitted at 64 px a cell from (144, 68) in jsdom's fallback canvas.
const at = (x: number, y: number) => ({ clientX: 144 + 64 * x, clientY: 68 + 64 * y, button: 0 })
const pointer = (el: Element, type: 'pointerdown' | 'pointerup', init: MouseEventInit) => fireEvent(el, new MouseEvent(type, { bubbles: true, cancelable: true, ...init }))
const click = (el: Element, x: number, y: number) => { pointer(el, 'pointerdown', at(x, y)); pointer(el, 'pointerup', at(x, y)) }

describe('a place over the story (M3)', () => {
  it('keeps a place\'s changes at points of the story, and shows the map at a point with each place as it is then', async () => {
    const user = userEvent.setup()
    const backend = await open()
    const canvas = await screen.findByRole('img', { name: /Known World/ })
    const bar = () => within(screen.getByRole('group', { name: 'The map over the story' }))
    expect(bar().getByRole('combobox', { name: 'Show the map at' })).toHaveValue('')
    expect(bar().getByRole('button', { name: 'Play the changes' })).toBeDisabled()
    // (The canvas fits the map to its size a moment after it is shown.)
    await user.click(screen.getByRole('button', { name: 'Select and move' }))
    click(canvas, 3, 3)
    const history = () => within(screen.getByRole('region', { name: 'Over the story' }))
    expect(history().getByText('From the start')).toBeInTheDocument()
    expect(history().getByText('There')).toBeInTheDocument()
    // A change from the first point (the map is shown from the start), then moved to The flood: ruined.
    await user.click(history().getByRole('button', { name: 'A change from Arrival' }))
    const row = () => within(history().getAllByRole('group')[0])
    await user.selectOptions(row().getByRole('combobox', { name: 'From the point' }), 'c2')
    await user.selectOptions(row().getByRole('combobox', { name: 'What happens' }), 'ruined')
    await user.type(row().getByRole('textbox', { name: 'What happened' }), 'the flood')
    await user.tab()
    // Gone after: shown at After, it is not there, so it cannot be picked.
    await user.selectOptions(bar().getByRole('combobox', { name: 'Show the map at' }), 'c3')
    await user.click(history().getByRole('button', { name: 'A change from After' }))
    const second = within(history().getAllByRole('group')[1])
    await user.selectOptions(second.getByRole('combobox', { name: 'What happens' }), 'gone')
    expect(bar().getByRole('button', { name: 'The flood' })).toHaveAttribute('title', 'The Mill ruined: the flood')
    expect(bar().getByRole('button', { name: 'After' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).shapes[0].history).toEqual([
      { id: expect.any(String), at: 'c2', state: 'ruined', note: 'the flood', points: [] },
      { id: expect.any(String), at: 'c3', state: 'gone', note: '', points: [] },
    ])
    await user.click(screen.getByRole('button', { name: 'Select and move' }))
    fireEvent.keyDown(canvas, { key: 'Escape' })
    click(canvas, 7, 5)
    expect(screen.queryByRole('region', { name: 'Over the story' })).not.toBeInTheDocument()
    click(canvas, 3, 3)
    expect(screen.queryByRole('region', { name: 'Over the story' })).not.toBeInTheDocument()
    // At The flood it is there (ruined) and can be picked.
    await user.click(bar().getByRole('button', { name: 'The flood' }))
    click(canvas, 3, 3)
    expect(await screen.findByRole('region', { name: 'Over the story' })).toBeInTheDocument()
  })

  it('builds a shape placed on the map shown at a point from that point', async () => {
    const user = userEvent.setup()
    const backend = await open()
    const canvas = await screen.findByRole('img', { name: /Known World/ })
    await user.selectOptions(within(screen.getByRole('group', { name: 'The map over the story' })).getByRole('combobox', { name: 'Show the map at' }), 'c2')
    const shapes = within(screen.getByRole('region', { name: 'Shapes' }))
    await user.click(within(shapes.getByRole('group', { name: 'Templates make' })).getByRole('button', { name: 'Regions' }))
    await user.click(within(shapes.getByRole('group', { name: 'Kinds of region' })).getByRole('button', { name: 'Forest' }))
    click(canvas, 6, 3)
    expect(await screen.findByRole('region', { name: 'Chosen region' })).toBeInTheDocument()
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    const added = lastPut(backend).shapes[1]
    expect(added.history).toEqual([{ id: expect.any(String), at: 'c2', state: 'built', note: '', points: [] }])
    expect(within(screen.getByRole('region', { name: 'Over the story' })).getByText('Not there yet')).toBeInTheDocument()
  })
})
