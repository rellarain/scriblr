import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MapDoc, MapShape } from '../../../../api/types'
import { pointerEvent } from '../../../../test/tileDrag'
import { MapViewer, type ViewerPlace } from './MapViewer'
import { fitView } from './mapView'

// The map read, not changed (Scrollable mode, ST4). In jsdom every box is at 0, 0 and the viewer takes its fallback size, 800 by 520.

beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null) })

const doc = (over: Partial<MapDoc> = {}): MapDoc => ({
  schemaVersion: 2, id: 'map_kesh', title: 'Kesh', level: 'continental', mapFormat: 3, base: { biome: 'saltwater', height: -200 }, units: 'metric',
  parentId: null, order: 0, width: 40, height: 30, cellSize: 2, unit: 'km', pace: null,
  layers: [{ id: 'terrain', name: 'Biomes', kind: 'terrain', visible: true, locked: false }, { id: 'shapes', name: 'Regions and lines', kind: 'shapes', visible: true, locked: false }],
  labels: [], shapes: [], scaleBar: true, compass: true, legend: false, updatedAt: 'x', ...over,
})
const square = (id: string, x0: number, y0: number, x1: number, y1: number): MapShape => ({
  id, layerId: 'shapes', type: 'region', name: '', mapIds: [], outlineOf: `map_${id}`, width: 0.2,
  points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => ({ x, y, smooth: false, hx: null, hy: null })),
} as unknown as MapShape)
const place = (id: string, shape: MapShape, scenes = 0): ViewerPlace => ({ id, title: id, shape, hue: 'red', scenes, inner: [] })

// A point of the map (in squares) where the viewer draws it.
const view = fitView(40, 30, 800, 520)
const at = (x: number, y: number) => ({ clientX: view.x + x * view.zoom, clientY: view.y + y * view.zoom })
const canvas = () => screen.getByRole('img', { name: /Kesh, a map 40 by 30 squares/ })
const send = (type: string, x: number, y: number) => act(() => { fireEvent(canvas(), pointerEvent(type, at(x, y))) })

function show(places: ViewerPlace[]) {
  const onOpen = vi.fn(), onMenu = vi.fn()
  render(<MapViewer doc={doc()} biomes={new Map()} places={places} popup={p => <p>About {p.title}</p>} onOpen={onOpen} onMenu={onMenu} />)
  return { onOpen, onMenu }
}

describe('the map read (ST4)', () => {
  it('says what it is and how many places are on it', () => {
    show([place('vale', square('vale', 2, 2, 12, 10))])
    expect(canvas()).toHaveAccessibleName('Kesh, a map 40 by 30 squares, with 1 place on it')
  })

  it('shows a place\u2019s popup while it is pointed at, the smallest place first', () => {
    show([place('vale', square('vale', 2, 2, 20, 16)), place('inn', square('inn', 4, 4, 8, 8))])
    send('pointermove', 30, 25)
    expect(screen.queryByText(/^About/)).not.toBeInTheDocument()
    send('pointermove', 6, 6)
    expect(screen.getByText('About inn')).toBeInTheDocument()
    send('pointermove', 15, 12)
    expect(screen.getByText('About vale')).toBeInTheDocument()
  })

  it('opens a place that is clicked, but not one the map was dragged over', () => {
    const { onOpen } = show([place('vale', square('vale', 2, 2, 12, 10))])
    send('pointerdown', 5, 5)
    send('pointerup', 5, 5)
    expect(onOpen).toHaveBeenCalledWith('vale')
    onOpen.mockClear()
    send('pointerdown', 5, 5)
    send('pointermove', 9, 9)
    send('pointerup', 9, 9)
    expect(onOpen).not.toHaveBeenCalled()
    // A click on the map where there is no place opens nothing.
    send('pointerdown', 30, 25)
    send('pointerup', 30, 25)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('opens the details of a place right-clicked, and the map\u2019s own elsewhere', () => {
    const { onMenu } = show([place('vale', square('vale', 2, 2, 12, 10))])
    fireEvent.contextMenu(canvas(), at(5, 5))
    expect(onMenu).toHaveBeenLastCalledWith('vale')
    fireEvent.contextMenu(canvas(), at(30, 25))
    expect(onMenu).toHaveBeenLastCalledWith(null)
  })

  it('shows the places beside it (ST5), past its edge, and opens them', () => {
    const { onOpen } = show([place('vale', square('vale', 2, 2, 12, 10)), { ...place('fens', square('fens', 40, 4, 52, 20)), neighbour: true }])
    expect(canvas()).toHaveAccessibleName('Kesh, a map 40 by 30 squares, with 1 place on it, 1 beside it')
    send('pointermove', 44, 10)
    expect(screen.getByText('About fens')).toBeInTheDocument()
    send('pointerdown', 44, 10)
    send('pointerup', 44, 10)
    expect(onOpen).toHaveBeenCalledWith('fens')
  })

  it('names the rooms a door joins while it is pointed at, and opens the map it leads to (ST6)', () => {
    const corner = (x: number, y: number) => ({ x, y, smooth: false, hx: null, hy: null })
    const room = (id: string, name: string, x0: number, x1: number, openings: MapShape['openings'] = []): MapShape => ({
      id, layerId: 'terrain', type: 'biome', biome: 'wood', name, points: [corner(x0, 4), corner(x1, 4), corner(x1, 12), corner(x0, 12)], style: 'solid', color: null,
      width: 0.25, fill: null, opacity: 1, pattern: 'solid', wall: { material: 'stone', height: 3, thickness: 0.3 }, openings,
    })
    const hall = room('bio_hall', 'Hall', 4, 12, [{ id: 'o1', seg: 1, t: 0.5, width: 2, kind: 'door', flip: false, state: 'locked', mapId: 'map_cellar' }])
    const onOpenMap = vi.fn(), onOpen = vi.fn()
    render(<MapViewer doc={doc({ shapes: [hall, room('bio_k', 'Kitchen', 12, 20)] })} biomes={new Map()} places={[]} onOpen={onOpen} onMenu={vi.fn()} onOpenMap={onOpenMap} mapTitle={() => 'the Cellar'} />)
    send('pointermove', 12, 8)
    expect(screen.getByRole('status')).toHaveTextContent('Door between Hall and Kitchen, locked, opens the Cellar')
    send('pointerdown', 12, 8)
    send('pointerup', 12, 8)
    expect(onOpenMap).toHaveBeenCalledWith('map_cellar')
    send('pointermove', 30, 25)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('says what a river is and its pace where it is pointed at, and what is at a road\u2019s crossing of it (ST7)', () => {
    const pt = (x: number, y: number) => ({ x, y, smooth: false, hx: null, hy: null })
    const river: MapShape = {
      id: 'shp_rv', layerId: 'shapes', type: 'line', points: [pt(2, 15), pt(38, 15)], style: 'solid', color: '#3b6ea5', width: 1, fill: null, opacity: 1, pattern: 'solid',
      name: 'The Tarrow', river: { source: 0.6, mouth: 1, stretches: [{ id: 'a', start: 0, end: 0.5, pace: 'slow', speed: 2 }] },
    }
    const road: MapShape = {
      id: 'shp_rd', layerId: 'shapes', type: 'line', points: [pt(30, 5), pt(30, 25)], style: 'road', color: '#6b4a2b', width: 0.3, fill: null, opacity: 1, pattern: 'solid',
      name: 'Moor track', road: { surface: 'dirt', crossings: [{ river: 'shp_rv', n: 0, kind: 'ford' }] },
    }
    render(<MapViewer doc={doc({ shapes: [river, road] })} biomes={new Map()} places={[]} onOpen={vi.fn()} onMenu={vi.fn()} />)
    send('pointermove', 10, 15)
    expect(screen.getByRole('status')).toHaveTextContent('The Tarrow, slow here, 2 km/h')
    send('pointermove', 30, 15)
    expect(screen.getByRole('status')).toHaveTextContent('Ford over The Tarrow, on Moor track')
    send('pointermove', 10, 25)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('zooms and fits from its buttons', () => {
    show([])
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    fireEvent.click(screen.getByRole('button', { name: 'Fit the map in view' }))
    expect(canvas()).toBeInTheDocument()
  })
})
