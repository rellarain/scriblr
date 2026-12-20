// How the open shelf's tiles are arranged (the Writer as a bookcase): columns of tiles. A column whose tiles are all mini keeps a fixed width; the others
// share what is left. A tile is mini when the writer says so, or by itself when its column is too narrow for it at max. Pure rules; ShelfTiles.tsx
// draws them.

export type TileMode = 'mini' | 'max'
export interface TileColumn {
  tiles: string[]
  // Its share of the width beside the other wide columns, and the width of a column of minis (both have a default).
  w?: number
  px?: number
  // Each tile's share of the column's height (1 until it is dragged).
  h?: Record<string, number>
}
export interface Arrangement { cols: TileColumn[]; modes: Record<string, TileMode> }

export const MINI_WIDTH = 272
export const MINI_RANGE = { min: 220, max: 520 }
// Narrower than this, a tile at max is shown mini.
export const MAX_NEEDS = 400
export const TILE_GAP = 8

export interface PlacedTile { id: string; x: number; y: number; w: number; h: number; mode: TileMode; auto: boolean }
// A strip between two columns ('col') or two tiles of one ('row'), dragged to resize them. `unit` is how many pixels one share is.
export type TileDivider =
  | { dir: 'col'; key: string; x: number; y: number; w: number; h: number; left: number; right: number; unit: number }
  | { dir: 'row'; key: string; x: number; y: number; w: number; h: number; col: number; above: string; below: string; unit: number }

const isMini = (a: Arrangement, c: TileColumn) => c.tiles.every(t => a.modes[t] === 'mini')

// The arrangement as a narrow shelf has it: more columns than can each be a mini's width go over one another, the minis first.
export function fitColumns(a: Arrangement, width: number): Arrangement {
  let cols = a.cols.filter(c => c.tiles.length > 0)
  const fits = Math.max(1, Math.floor((width + TILE_GAP) / (MINI_RANGE.min + TILE_GAP)))
  if (cols.length <= fits) return a
  while (cols.length > fits) {
    const minis = cols.filter(c => isMini(a, c))
    const [into, from] = minis.length > 1 ? minis.slice(-2) : cols.slice(-2)
    cols = cols.filter(c => c !== from).map(c => (c === into ? { ...into, tiles: [...into.tiles, ...from.tiles], h: { ...into.h, ...from.h } } : c))
  }
  return { ...a, cols }
}

export function placeTiles(a: Arrangement, width: number, height: number): { tiles: PlacedTile[]; dividers: TileDivider[] } {
  const cols = a.cols.map((c, at) => ({ c, at })).filter(x => x.c.tiles.length > 0)
  const room = Math.max(0, width - TILE_GAP * Math.max(0, cols.length - 1))
  const allMini = cols.length > 0 && cols.every(x => isMini(a, x.c))
  // The fixed columns leave the others at least a mini's width.
  const wanted = cols.map(x => (allMini ? Math.min(360, room / cols.length) : isMini(a, x.c) ? x.c.px ?? MINI_WIDTH : 0))
  const sum = wanted.reduce((m, n) => m + n, 0)
  const most = Math.max(0, room - MINI_RANGE.min * wanted.filter(n => n === 0).length)
  const fixed = sum > most ? wanted.map(n => (n * most) / sum) : wanted
  const free = Math.max(0, room - fixed.reduce((m, n) => m + n, 0))
  const shares = cols.reduce((m, x, i) => m + (wanted[i] ? 0 : x.c.w ?? 1), 0)
  const tiles: PlacedTile[] = []
  const dividers: TileDivider[] = []
  let x = 0
  cols.forEach(({ c, at }, i) => {
    const w = wanted[i] ? fixed[i] : (free * (c.w ?? 1)) / shares
    const parts = c.tiles.map(t => c.h?.[t] ?? 1)
    const unit = (height - TILE_GAP * (c.tiles.length - 1)) / parts.reduce((m, n) => m + n, 0)
    let y = 0
    c.tiles.forEach((id, j) => {
      const h = unit * parts[j]
      const asked = a.modes[id] ?? 'max'
      const narrow = w < MAX_NEEDS
      tiles.push({ id, x, y, w, h, mode: asked === 'mini' || narrow ? 'mini' : 'max', auto: asked !== 'mini' && narrow })
      if (j < c.tiles.length - 1) dividers.push({ dir: 'row', key: `row-${id}`, x, y: y + h, w, h: TILE_GAP, col: at, above: id, below: c.tiles[j + 1], unit })
      y += h + TILE_GAP
    })
    if (i < cols.length - 1) dividers.push({ dir: 'col', key: `col-${c.tiles[0]}`, x: x + w, y: 0, w: TILE_GAP, h: height, left: at, right: cols[i + 1].at, unit: free / (shares || 1) })
    x += w + TILE_GAP
  })
  return { tiles, dividers }
}

export const isShown = (a: Arrangement, id: string) => a.cols.some(c => c.tiles.includes(id))

// The arrangement with a tile put away (its mode is kept for when it is back).
export const hideTile = (a: Arrangement, id: string): Arrangement =>
  ({ ...a, cols: a.cols.map(c => ({ ...c, tiles: c.tiles.filter(t => t !== id) })).filter(c => c.tiles.length > 0) })

export type Side = 'left' | 'right' | 'top' | 'bottom'
// Which side of a tile a point is over (0 to 1 across and down it): the outer parts of its width beside it, else over or under it.
export const sideAt = (fx: number, fy: number): Side => (fx < 0.28 ? 'left' : fx > 0.72 ? 'right' : fy < 0.5 ? 'top' : 'bottom')

// A tile put beside, over or under another.
export function putBeside(a: Arrangement, id: string, target: string, side: Side): Arrangement {
  if (id === target) return a
  const rest = hideTile(a, id)
  const at = rest.cols.findIndex(c => c.tiles.includes(target))
  if (at < 0) return { ...rest, cols: [...rest.cols, { w: 1, tiles: [id] }] }
  const cols = rest.cols.slice()
  if (side === 'left' || side === 'right') cols.splice(side === 'left' ? at : at + 1, 0, { w: 1, tiles: [id] })
  else {
    const tiles = cols[at].tiles.slice()
    tiles.splice(tiles.indexOf(target) + (side === 'top' ? 0 : 1), 0, id)
    cols[at] = { ...cols[at], tiles }
  }
  return { ...rest, cols }
}

// Room for a tile at max: the other tiles go mini first, then the columns furthest from it close, until it is wide enough. The one with the tile that was being
// worked in (`keep`) is the last to close.
export function openAtMax(a: Arrangement, id: string, width: number, keep?: string): Arrangement {
  let next: Arrangement = { cols: isShown(a, id) ? a.cols : [...a.cols, { w: 1, tiles: [id] }], modes: { ...a.modes, [id]: 'max' } }
  const narrow = () => { const t = placeTiles(next, width, 600).tiles.find(p => p.id === id); return !t || t.w < MAX_NEEDS }
  if (narrow()) {
    const modes = { ...next.modes }
    for (const c of next.cols) for (const t of c.tiles) if (t !== id) modes[t] = 'mini'
    next = { ...next, modes }
  }
  while (narrow() && next.cols.length > 1) {
    const at = next.cols.findIndex(c => c.tiles.includes(id))
    const others = next.cols.map((c, i) => ({ i, kept: keep !== undefined && c.tiles.includes(keep), far: Math.abs(i - at) })).filter(c => c.i !== at)
    const gone = others.sort((x, y) => Number(x.kept) - Number(y.kept) || y.far - x.far || y.i - x.i)[0].i
    next = { ...next, cols: next.cols.filter((_, i) => i !== gone) }
  }
  return next
}

// A hidden tile opened as it was: at max it is given room, mini it takes a column of its own at the end.
export const showTile = (a: Arrangement, id: string, width: number, keep?: string): Arrangement =>
  isShown(a, id) ? a : a.modes[id] === 'mini' ? { ...a, cols: [...a.cols, { w: 1, tiles: [id] }] } : openAtMax(a, id, width, keep)

export const setMode = (a: Arrangement, id: string, mode: TileMode, width: number): Arrangement =>
  (mode === 'max' ? openAtMax(a, id, width) : { ...a, modes: { ...a.modes, [id]: 'mini' } })

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
// A divider moved by so many pixels.
export function moveDivider(a: Arrangement, d: TileDivider, by: number): Arrangement {
  const cols = a.cols.map(c => ({ ...c }))
  if (d.dir === 'row') {
    const c = cols[d.col], share = by / d.unit
    c.h = { ...c.h, [d.above]: Math.max(0.15, (c.h?.[d.above] ?? 1) + share), [d.below]: Math.max(0.15, (c.h?.[d.below] ?? 1) - share) }
  } else {
    const left = cols[d.left], right = cols[d.right]
    const width = (c: TileColumn, px: number) => clamp((c.px ?? MINI_WIDTH) + px, MINI_RANGE.min, MINI_RANGE.max)
    if (isMini(a, left)) left.px = width(left, by)
    else if (isMini(a, right)) right.px = width(right, -by)
    else if (d.unit > 0) { left.w = Math.max(0.2, (left.w ?? 1) + by / d.unit); right.w = Math.max(0.2, (right.w ?? 1) - by / d.unit) }
  }
  return { ...a, cols }
}

// A stored arrangement made safe to use: only known tiles, each once, in columns that have some. Null when there is nothing left of it.
export function readArrangement(value: unknown, known: readonly string[]): Arrangement | null {
  const v = value as Partial<Arrangement> | null | undefined
  if (!v || !Array.isArray(v.cols)) return null
  const seen = new Set<string>()
  const cols: TileColumn[] = []
  for (const c of v.cols) {
    if (!c || !Array.isArray(c.tiles)) continue
    const tiles = c.tiles.filter(t => known.includes(t) && !seen.has(t) && (seen.add(t), true))
    if (tiles.length) cols.push({ ...c, tiles })
  }
  const modes = Object.fromEntries(known.map(id => [id, v.modes?.[id] === 'mini' ? 'mini' : 'max'])) as Record<string, TileMode>
  return { cols, modes }
}

// A tile moved by the keyboard: past the column beside it, or past the tile over or under it in its own column (and, from a shared column, out into
// one of its own). The same arrangement when there is nowhere to go.
export function nudgeTile(a: Arrangement, id: string, dir: Side): Arrangement {
  const at = a.cols.findIndex(c => c.tiles.includes(id))
  if (at < 0) return a
  const column = a.cols[at].tiles
  const j = column.indexOf(id)
  if (dir === 'top' || dir === 'bottom') {
    const other = column[j + (dir === 'top' ? -1 : 1)]
    return other ? putBeside(a, id, other, dir) : a
  }
  if (column.length > 1) return putBeside(a, id, column.find(t => t !== id)!, dir)
  const beside = a.cols[at + (dir === 'left' ? -1 : 1)]
  return beside ? putBeside(a, id, beside.tiles[0], dir) : a
}
