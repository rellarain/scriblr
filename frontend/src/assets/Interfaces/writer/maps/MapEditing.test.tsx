import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MapDoc, MapShape, MapShapePoint } from '../../../../api/types'
import { newMap } from '../../../../designSystem/mockMaps'
import { mapsBackend } from '../../../../test/mapsBackend'
import MapsConsole from './MapsConsole'

// The map editor's shape tools (ST4b, the old Designer's restored for maps): the box to resize and turn, pieces of an outline dragged, the context bar
// (flip, turn, symmetry, snap, weld) and the right button. jsdom has no canvas or layout: the 8 x 6 map is fitted at 64 px a cell from (144, 68).

beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null); window.localStorage.clear() })

const pt = (x: number, y: number, extra: Partial<MapShapePoint> = {}): MapShapePoint => ({ x, y, smooth: false, hx: null, hy: null, ...extra })
const region = (id: string, points: MapShapePoint[], over: Partial<MapShape> = {}): MapShape => ({
  id, layerId: 'shapes', type: 'region', style: 'solid', color: null, width: 0.15, fill: '#88aa66', opacity: 1, pattern: 'solid', name: '', mapIds: [], points, ...over,
} as MapShape)
const SQUARE = region('sh_a', [pt(1, 1), pt(3, 1), pt(3, 3), pt(1, 3)])
const OTHER = region('sh_b', [pt(4, 1), pt(6, 1), pt(6, 3), pt(4, 3)])
const world = (shapes: MapShape[]): MapDoc => ({ ...newMap('map_a', { title: 'Known World', level: 'continental', width: 8, height: 6, cellSize: 10, unit: 'km' }, 0), shapes })

async function open(shapes: MapShape[] = [SQUARE, OTHER], props: Partial<Parameters<typeof MapsConsole>[0]> = {}) {
  const backend = mapsBackend([world(shapes), { ...newMap('map_b', { title: 'Port Veyra', level: 'local', width: 4, height: 4, parentId: 'map_a' }, 0) }])
  render(<MapsConsole projectId="p1" {...props} />)
  const canvas = await screen.findByRole('img', { name: /Known World, a map 8 by 6 cells/ })
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Select and move' }))
  return { backend, canvas, user }
}
const at = (x: number, y: number, init: MouseEventInit = {}) => ({ clientX: 144 + 64 * x, clientY: 68 + 64 * y, button: 0, ...init })
const px = (sx: number, sy: number, init: MouseEventInit = {}) => ({ clientX: sx, clientY: sy, button: 0, ...init })
const pointer = (el: Element, type: 'pointerdown' | 'pointermove' | 'pointerup', init: MouseEventInit) => fireEvent(el, new MouseEvent(type, { bubbles: true, cancelable: true, ...init }))
const drag = (el: Element, from: MouseEventInit, to: MouseEventInit) => { pointer(el, 'pointerdown', from); pointer(el, 'pointermove', to); pointer(el, 'pointerup', to) }
const click = (el: Element, init: MouseEventInit) => { pointer(el, 'pointerdown', init); pointer(el, 'pointerup', init) }
const puts = (b: ReturnType<typeof mapsBackend>) => b.fetch.mock.calls.filter(c => (c[1] as RequestInit | undefined)?.method === 'PUT' && String(c[0]).includes('/maps/'))
async function saved(b: ReturnType<typeof mapsBackend>, user: ReturnType<typeof userEvent.setup>): Promise<Map<string, MapShape>> {
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(puts(b).length).toBeGreaterThan(0))
  const doc = JSON.parse((puts(b).at(-1)![1] as RequestInit).body as string) as MapDoc
  return new Map(doc.shapes.map(s => [s.id, s]))
}
const xy = (s: MapShape) => s.points.map(p => [p.x, p.y])
const bar = () => within(screen.getByRole('toolbar', { name: 'Shape tools' }))

describe('the map editor\u2019s shape tools (ST4b)', () => {
  it('resizes the chosen shape from a handle of its box, to whole cells', async () => {
    const { backend, canvas, user } = await open()
    click(canvas, at(2, 2))
    // The right side's handle sits 10 px outside the shape.
    drag(canvas, px(144 + 64 * 3 + 10, 68 + 64 * 2), px(144 + 64 * 5.3 + 10, 68 + 64 * 2))
    expect(xy((await saved(backend, user)).get('sh_a')!)).toEqual([[1, 1], [5, 1], [5, 3], [1, 3]])
  })

  it('turns the chosen shape by the handle above its box', async () => {
    const wide = region('sh_a', [pt(1, 1), pt(3, 1), pt(3, 2), pt(1, 2)])
    const { backend, canvas, user } = await open([wide])
    click(canvas, at(2, 1.5))
    // The turn handle: 26 px above the box, which is 10 px above the shape; swept from above the middle to its right, a quarter turn.
    drag(canvas, px(144 + 64 * 2, 68 + 64 - 36), px(144 + 64 * 4, 68 + 64 * 1.5))
    const turned = (await saved(backend, user)).get('sh_a')!
    const xs = turned.points.map(p => p.x), ys = turned.points.map(p => p.y)
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([1.5, 2.5, 0.5, 2.5])
  })

  it('drags a piece of the outline on its own: both its ends move', async () => {
    const { backend, canvas, user } = await open()
    click(canvas, at(2, 2))
    drag(canvas, at(3, 2), at(4, 2))
    expect(xy((await saved(backend, user)).get('sh_a')!)).toEqual([[1, 1], [4, 1], [4, 3], [1, 3]])
  })

  it('flips, turns and makes the chosen shape symmetric from the context bar, and Snap to grid is kept', async () => {
    const { backend, canvas, user } = await open([region('sh_a', [pt(1, 1), pt(4, 2), pt(1, 3)])])
    click(canvas, at(2, 2))
    await user.click(bar().getByRole('button', { name: 'Flip across' }))
    expect(xy((await saved(backend, user)).get('sh_a')!)).toEqual([[4, 1], [1, 2], [4, 3]])
    await user.click(bar().getByRole('button', { name: 'Symmetry down' }))
    expect(bar().getByRole('button', { name: 'Symmetry down' })).toHaveAttribute('aria-pressed', 'true')
    const sym = (await saved(backend, user)).get('sh_a')!
    expect(sym.mirror).toEqual({ x: 2.5, y: 2, angle: 0 })
    await user.click(bar().getByRole('button', { name: 'Snap to grid' }))
    expect(bar().getByRole('button', { name: 'Snap to grid' })).toHaveAttribute('aria-pressed', 'false')
    expect(window.localStorage.getItem('scriblr.writer.maps.snap')).toBe('false')
  })

  it('welds a point of the chosen shape to a point of another: they move together', async () => {
    const { backend, canvas, user } = await open()
    click(canvas, at(2, 2))
    // The chosen shape's top right point, then Weld, then the other shape's top left point.
    click(canvas, at(3, 1))
    await user.click(bar().getByRole('button', { name: 'Weld this point to another' }))
    click(canvas, at(4, 1))
    let shapes = await saved(backend, user)
    expect(shapes.get('sh_b')!.points[0]).toMatchObject({ x: 3, y: 1 })
    const weld = shapes.get('sh_a')!.points[1].weld
    expect(weld).toBeTruthy()
    expect(shapes.get('sh_b')!.points[0].weld).toBe(weld)
    // Moving the welded point moves the other shape's too.
    click(canvas, at(2, 2))
    drag(canvas, at(3, 1), at(3, 0))
    shapes = await saved(backend, user)
    expect(shapes.get('sh_b')!.points[0]).toMatchObject({ x: 3, y: 0 })
    // Unweld lets it go.
    click(canvas, at(3, 0))
    await user.click(bar().getByRole('button', { name: 'Unweld' }))
    shapes = await saved(backend, user)
    expect(shapes.get('sh_a')!.points[1].weld ?? null).toBeNull()
  })

  it('right-clicks: a point is made a curve, a drawn shape is made a place, a place\u2019s outline opens its details, a right drag pans', async () => {
    const details = vi.fn(), adopted = vi.fn()
    const outline = region('sh_o', [pt(5, 4), pt(7, 4), pt(7, 5), pt(5, 5)], { outlineOf: 'map_b', mapIds: ['map_b'], name: 'Port Veyra' })
    const { backend, canvas, user } = await open([SQUARE, outline], { onPlaceDetails: details, onPlaceMade: adopted })
    click(canvas, at(2, 2))
    click(canvas, at(1, 1, { button: 2 }))
    expect((await saved(backend, user)).get('sh_a')!.points[0].smooth).toBe(true)
    // On the outline of a place: its details.
    click(canvas, at(6, 4.5, { button: 2 }))
    expect(details).toHaveBeenLastCalledWith('map_b')
    // A right drag pans: no menu.
    drag(canvas, at(2, 2, { button: 2 }), at(3, 3, { button: 2 }))
    expect(screen.queryByRole('dialog', { name: 'Make a place of this shape' })).toBeNull()
    // On a drawn shape: making a place of it, named and at a level below the map's.
    click(canvas, at(2, 2.5, { button: 2 }))
    const menu = within(await screen.findByRole('dialog', { name: 'Make a place of this shape' }))
    expect(menu.getByRole('combobox', { name: 'Level of the new place' })).toHaveValue('national')
    await user.type(menu.getByRole('textbox', { name: 'Name of the new place' }), 'The Fen')
    await user.click(menu.getByRole('button', { name: 'Make the place' }))
    await waitFor(() => expect(details).toHaveBeenCalledTimes(2))
    const made = details.mock.calls[1][0] as string
    expect(backend.maps.get(made)).toMatchObject({ title: 'The Fen', parentId: 'map_a' })
    expect(backend.maps.get('map_a')!.shapes.find(s => s.id === 'sh_a')).toMatchObject({ outlineOf: made, name: 'The Fen' })
    expect(backend.of('POST').some(c => c.endsWith('/maps/map_a/shapes/sh_a/place'))).toBe(true)
    // The place as the plot holds it is handed over, to be taken into the tree at once.
    expect(adopted).toHaveBeenCalledWith(expect.objectContaining({ id: `pm-${made}`, kind: 'place', mapId: made, title: 'The Fen' }))
  })
})
