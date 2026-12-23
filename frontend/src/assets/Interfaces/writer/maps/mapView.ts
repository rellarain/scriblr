// The map canvas's view: how many screen pixels a cell is, and where the map's top left corner is on the canvas. Pure, so the pointer-to-cell
// maths is tested without a canvas.

export interface MapView { zoom: number; x: number; y: number }

// A map of 2,400 cells a side fits a small pane (ST4): a cell can be a fraction of a pixel.
export const MIN_ZOOM = 0.02
export const MAX_ZOOM = 64
export const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))

// The view that shows the whole map, centred, with a small margin.
export function fitView(mapW: number, mapH: number, viewW: number, viewH: number, margin = 16): MapView {
  const raw = Math.min((viewW - margin * 2) / mapW, (viewH - margin * 2) / mapH)
  // Rounded down to two figures (a whole number of pixels a cell when a cell is several, a fraction of one when it is less).
  const digits = raw >= 1 ? 100 : 10 ** (2 - Math.floor(Math.log10(Math.max(raw, 1e-6))))
  const zoom = clampZoom(Math.floor(raw * digits) / digits)
  return { zoom, x: Math.round((viewW - mapW * zoom) / 2), y: Math.round((viewH - mapH * zoom) / 2) }
}

// The cell under a point of the canvas (null off the map).
export function cellAt(view: MapView, px: number, py: number, mapW: number, mapH: number): [number, number] | null {
  const x = Math.floor((px - view.x) / view.zoom)
  const y = Math.floor((py - view.y) / view.zoom)
  return x >= 0 && y >= 0 && x < mapW && y < mapH ? [x, y] : null
}

// The cell under a point, held on the map (for a drag that goes past the edge).
export function nearestCell(view: MapView, px: number, py: number, mapW: number, mapH: number): [number, number] {
  const x = Math.floor((px - view.x) / view.zoom)
  const y = Math.floor((py - view.y) / view.zoom)
  return [Math.min(mapW - 1, Math.max(0, x)), Math.min(mapH - 1, Math.max(0, y))]
}

// Zoom by a factor with the point (px, py) staying where it is on the screen.
export function zoomAt(view: MapView, factor: number, px: number, py: number): MapView {
  const zoom = clampZoom(view.zoom * factor)
  if (zoom === view.zoom) return view
  const k = zoom / view.zoom
  return { zoom, x: px - (px - view.x) * k, y: py - (py - view.y) * k }
}

// Pan so that some of the map always stays in view (at least `keep` pixels of it).
export function panBy(view: MapView, dx: number, dy: number, mapW: number, mapH: number, viewW: number, viewH: number, keep = 48): MapView {
  const w = mapW * view.zoom, h = mapH * view.zoom
  const x = Math.min(viewW - keep, Math.max(keep - w, view.x + dx))
  const y = Math.min(viewH - keep, Math.max(keep - h, view.y + dy))
  return { ...view, x, y }
}

// Grid lines show only when a cell is big enough for them to read as a grid rather than a smudge.
export const GRID_MIN_ZOOM = 6

// The distance between two cells (centre to centre), in the map's unit.
export function distanceBetween(a: [number, number], b: [number, number], cellSize: number): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]) * cellSize
}

// A distance as short text: "12.5 miles".
export function formatDistance(value: number, unit: string): string {
  const rounded = value >= 100 ? Math.round(value) : Math.round(value * 10) / 10
  return `${rounded} ${unit}`
}

// ---- measuring ----

// The length of the path through some points, in cells.
export function pathLength(points: Array<[number, number]>): number {
  let total = 0
  for (let i = 1; i < points.length; i += 1) total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
  return total
}

// How long a journey of some length takes at a day's travel, as words (hours under a day).
export function travelTime(distance: number, pace: number): string {
  const days = distance / pace
  if (days < 1) {
    const hours = Math.max(1, Math.round(days * 24))
    return `${hours} ${hours === 1 ? 'hour' : 'hours'}`
  }
  const rounded = days >= 10 ? Math.round(days) : Math.round(days * 10) / 10
  return `${rounded} ${rounded === 1 ? 'day' : 'days'}`
}

// What the Measure tool says of a path: its length in the map's unit and, when the map has a day's travel, how long it takes.
export function measureText(cells: number, cellSize: number, unit: string, pace: number | null): string {
  const distance = cells * cellSize
  const length = formatDistance(distance, unit)
  return pace !== null && pace > 0 && distance > 0 ? `${length} · ${travelTime(distance, pace)}` : length
}
