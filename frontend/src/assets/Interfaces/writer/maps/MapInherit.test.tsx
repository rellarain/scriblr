import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MapDoc, MapShape, MapShapePoint } from '../../../../api/types'
import { newMap } from '../../../../designSystem/mockMaps'
import { mapsBackend } from '../../../../test/mapsBackend'
import MapsConsole from './MapsConsole'
import { __resetOutlinesForTests } from './placeOutlines'

// ST5: a place's map takes from the map above. Known World (8 x 6) holds Port Veyra's outline from (2, 1) to (6, 4); Port Veyra's map (8 x 6) is pinned in
// it at half a cell of the world to one of its own, so a point (x, y) of Port Veyra is at (2 + x / 2, 1 + y / 2) on the world. A road crosses the world at
// y = 2.5 (y = 3 here), and the Fens, a place beside it, runs from (6, 1) to (8, 4) (x = 8 to 12 here, past this map's right edge). jsdom has no canvas or
// layout: the 8 x 6 map is fitted at 64 px a cell from (144, 68).

beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null); window.localStorage.clear(); __resetOutlinesForTests() })

const pt = (x: number, y: number): MapShapePoint => ({ x, y, smooth: false, hx: null, hy: null })
const shape = (id: string, points: MapShapePoint[], over: Partial<MapShape> = {}): MapShape => ({
  id, layerId: 'shapes', type: 'region', style: 'solid', color: null, width: 0.15, fill: '#88aa66', opacity: 1, pattern: 'solid', name: '', mapIds: [], points, ...over,
} as MapShape)
const square = (x0: number, y0: number, x1: number, y1: number) => [pt(x0, y0), pt(x1, y0), pt(x1, y1), pt(x0, y1)]

async function open(props: Partial<Parameters<typeof MapsConsole>[0]> = {}) {
  const world: MapDoc = {
    ...newMap('map_a', { title: 'Known World', level: 'continental', width: 8, height: 6, cellSize: 10, unit: 'km' }, 0),
    shapes: [
      shape('sh_o', square(2, 1, 6, 4), { outlineOf: 'map_b', name: 'Port Veyra' }),
      shape('sh_f', square(6, 1, 8, 4), { outlineOf: 'map_c', name: 'The Fens' }),
      shape('sh_r', [pt(0, 2.5), pt(8, 2.5)], { type: 'line', style: 'road', fill: null, width: 0.2 }),
    ],
  }
  const town = newMap('map_b', { title: 'Port Veyra', level: 'national', width: 8, height: 6, cellSize: 1, unit: 'km', parentId: 'map_a' }, 0)
  const fens = newMap('map_c', { title: 'The Fens', level: 'national', width: 4, height: 6, parentId: 'map_a' }, 1)
  const backend = mapsBackend([world, town, fens])
  render(<MapsConsole projectId="p1" mapId="map_b" {...props} />)
  const canvas = await screen.findByRole('img', { name: /Port Veyra, a map 8 by 6 cells/ })
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Select and move' }))
  return { backend, canvas, user }
}
const at = (x: number, y: number, init: MouseEventInit = {}) => ({ clientX: 144 + 64 * x, clientY: 68 + 64 * y, button: 0, ...init })
const pointer = (el: Element, type: 'pointerdown' | 'pointerup', init: MouseEventInit) => fireEvent(el, new MouseEvent(type, { bubbles: true, cancelable: true, ...init }))
const click = (el: Element, init: MouseEventInit) => { pointer(el, 'pointerdown', init); pointer(el, 'pointerup', init) }
const bar = () => within(screen.getByRole('toolbar', { name: 'Shape tools' }))
const xy = (s: MapShape | undefined) => s?.points.map(p => [p.x, p.y])

describe('what a place\u2019s map takes from the map above (ST5)', () => {
  it('is pinned where its outline is, and its Base gives way to the ground from above', async () => {
    const { backend } = await open()
    expect(backend.maps.get('map_b')!.frame).toEqual({ parent: 'map_a', x: 2, y: 1, scale: 0.5 })
    expect(await screen.findByRole('note')).toHaveTextContent('The ground is taken from Known World')
    expect(screen.queryByRole('combobox', { name: 'Biome under everything' })).toBeNull()
  })

  it('keeps the outline locked until it is unlocked, then keeps it reshaped on the map above', async () => {
    const { backend, canvas, user } = await open()
    await user.click(await bar().findByRole('button', { name: 'Unlock the outline' }))
    expect(bar().getByRole('button', { name: 'Lock the outline' })).toHaveAttribute('aria-pressed', 'true')
    // The outline is chosen: only the tools that keep it one shape.
    expect(screen.getByText(/The outline of this place, kept on Known World/)).toBeInTheDocument()
    expect(bar().queryByRole('button', { name: 'Merge…' })).toBeNull()
    expect(bar().getByRole('button', { name: 'Flip across' })).toBeInTheDocument()
    // Moved a cell right here: half a cell on the world, saved there at once.
    fireEvent.keyDown(canvas, { key: 'ArrowRight' })
    await waitFor(() => expect(xy(backend.maps.get('map_a')!.shapes.find(s => s.id === 'sh_o'))).toEqual([[2.5, 1], [6.5, 1], [6.5, 4], [2.5, 4]]))
    // It stays Port Veyra's outline, and this map stays where it was pinned.
    expect(backend.maps.get('map_a')!.shapes.find(s => s.id === 'sh_o')).toMatchObject({ outlineOf: 'map_b', fill: '#88aa66' })
    expect(backend.maps.get('map_b')!.frame).toEqual({ parent: 'map_a', x: 2, y: 1, scale: 0.5 })
    await user.click(bar().getByRole('button', { name: 'Lock the outline' }))
    expect(bar().getByRole('button', { name: 'Unlock the outline' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('refines a road from above: its piece here becomes this map\u2019s own line', async () => {
    const { backend, canvas, user } = await open()
    await bar().findByRole('button', { name: 'Unlock the outline' })
    click(canvas, at(4, 3, { button: 2 }))
    const menu = within(await screen.findByRole('dialog', { name: 'A line from the map above' }))
    await user.click(menu.getByRole('button', { name: 'Refine it here' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(backend.maps.get('map_b')!.shapes.some(s => s.refines === 'sh_r')).toBe(true))
    const mine = backend.maps.get('map_b')!.shapes.find(s => s.refines === 'sh_r')!
    expect(mine).toMatchObject({ type: 'line', style: 'road', layerId: 'shapes' })
    expect(xy(mine)).toEqual([[0, 3], [8, 3]])
    // The world keeps its own road.
    expect(backend.maps.get('map_a')!.shapes.some(s => s.id === 'sh_r')).toBe(true)
  })

  it('opens the details of a place beside it, of its own outline, and of the map above', async () => {
    const details = vi.fn()
    const { canvas, user } = await open({ onPlaceDetails: details })
    await bar().findByRole('button', { name: 'Unlock the outline' })
    // The Fens, past the right edge.
    click(canvas, at(10, 2, { button: 2 }))
    expect(details).toHaveBeenLastCalledWith('map_c')
    // The road's menu: the map above's details.
    click(canvas, at(4, 3, { button: 2 }))
    const menu = within(await screen.findByRole('dialog', { name: 'A line from the map above' }))
    await user.click(menu.getByRole('button', { name: 'Details of Known World' }))
    expect(details).toHaveBeenLastCalledWith('map_a')
    // Inside the map, on nothing of its own: this place's details.
    click(canvas, at(2, 1, { button: 2 }))
    expect(details).toHaveBeenLastCalledWith('map_b')
  })
})
