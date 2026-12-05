import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MapDoc, MapShape } from '../../../../api/types'
import { newMap } from '../../../../designSystem/mockMaps'
import { mapsBackend } from '../../../../test/mapsBackend'
import MapsConsole from './MapsConsole'

// jsdom has no canvas: the canvas draws nothing here, but drawing a route and picking read the map as it is.
beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null) })

const pt = (x: number, y: number) => ({ x, y, smooth: false, hx: null, hy: null })
const area = (id: string, name: string, x: number): MapShape => ({
  id, layerId: 'shapes', type: 'region', points: [pt(x, 2), pt(x + 2, 2), pt(x + 2, 4), pt(x, 4)], style: 'solid', color: null, width: 0.25, fill: null, opacity: 0.4, pattern: 'solid', name, mapIds: [],
})
const world = (): MapDoc => {
  const doc = newMap('map_a', { title: 'Known World', level: 'regional', width: 8, height: 6, cellSize: 10, unit: 'km' }, 0)
  return { ...doc, pace: 30, shapes: [area('port', 'Port Veyra', 0), area('mill', 'Millford', 6)] } as MapDoc
}
async function open() {
  const backend = mapsBackend([world()])
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => (
    String(url).endsWith('/characters/all') ? { ok: true, status: 200, statusText: 'OK', json: async () => [], text: async () => '[]' } : backend.fetch(url, init)
  )))
  render(<MapsConsole projectId="p1" />)
  await screen.findByRole('heading', { name: 'Maps', level: 2 })
  return backend
}
const save = () => screen.getByRole('button', { name: 'Save' })
const puts = (b: ReturnType<typeof mapsBackend>) => b.fetch.mock.calls.filter(c => (c[1] as RequestInit | undefined)?.method === 'PUT')
const lastPut = (b: ReturnType<typeof mapsBackend>) => JSON.parse((puts(b).at(-1)![1] as RequestInit).body as string) as MapDoc
const at = (x: number, y: number) => ({ clientX: 144 + 64 * x, clientY: 68 + 64 * y, button: 0 })
const pointer = (el: Element, type: 'pointerdown' | 'pointerup', init: MouseEventInit) => fireEvent(el, new MouseEvent(type, { bubbles: true, cancelable: true, ...init }))

describe('routes and travel (M4)', () => {
  it('plans a route from one place to another, with how long it takes each way, and turns a way on', async () => {
    const user = userEvent.setup()
    const backend = await open()
    const canvas = await screen.findByRole('img', { name: /Known World/ })
    const routes = () => within(screen.getByRole('region', { name: 'Routes' }))
    expect(routes().getByText(/Plan a route with the route tool/)).toBeInTheDocument()
    expect(routes().getByText(/A day's travel: on foot 30 km, by cart 40 km, on horseback 60 km, by ship 120 km/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Plan a route' }))
    // From inside Port Veyra (1, 3) east to inside Millford (7, 3): 6 cells of 10 km.
    pointer(canvas, 'pointerdown', at(1, 3))
    pointer(canvas, 'pointerdown', at(7, 3))
    fireEvent.keyDown(canvas, { key: 'Enter' })
    const route = () => within(routes().getByRole('group', { name: 'Route Port Veyra to Millford' }))
    expect(route().getByText('60 km')).toBeInTheDocument()
    const times = () => within(route().getByRole('group', { name: 'How long it takes' }))
    expect(times().getByRole('button', { name: /On foot/ })).toHaveTextContent('On foot2 days')
    expect(times().getByRole('button', { name: /By cart/ })).toHaveTextContent('By cart1.5 days')
    expect(times().getByRole('button', { name: /By ship/ })).toHaveAttribute('aria-pressed', 'false')
    expect(times().getByRole('button', { name: /By ship/ })).toHaveTextContent('not by water')
    await user.click(times().getByRole('button', { name: /By ship/ }))
    expect(times().getByRole('button', { name: /By ship/ })).toHaveTextContent('By ship12 hours')
    // A way of its own on the Map panel.
    const cart = screen.getByRole('spinbutton', { name: 'How far a traveller goes in a day by cart' })
    await user.clear(cart)
    await user.type(cart, '60')
    await user.tab()
    expect(times().getByRole('button', { name: /By cart/ })).toHaveTextContent('By cart1 day')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    const saved = lastPut(backend)
    expect(saved.travel).toEqual({ cart: 60 })
    expect(saved.shapes[2]).toMatchObject({ type: 'line', name: 'Port Veyra to Millford', style: 'dashed', route: { start: 'port', end: 'mill', modes: ['foot', 'cart', 'horse', 'ship'] } })
  })
})
