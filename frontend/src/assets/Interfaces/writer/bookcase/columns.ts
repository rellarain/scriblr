// How the open shelf's tiles are arranged (the Writer as a bookcase): columns of tiles, each column a share of the width and each tile a share of its
// column's height. Every tile works at any size (what is in it lays itself out for the room it has), so nothing here is a mode: a column is never
// narrower than TILE_MIN, and a shelf with no room for that many columns puts the last ones over one another. Pure rules; ShelfTiles.tsx draws them.

export interface TileColumn {
  tiles: string[]
  // Its share of the width beside the other columns (1 until it is dragged).
  w?: number
  // Each tile's share of the column's height (1 until it is dragged).
  h?: Record<string, number>
}
export interface Arrangement { cols: TileColumn[] }

// The narrowest a column is drawn.
export const TILE_MIN = 240
export const TILE_GAP = 8

export interface PlacedTile { id: string; x: number; y: number; w: number; h: number }
// A strip between two columns ('col', with the widths they are drawn at) or two tiles of one ('row'), dragged to resize them. `unit` is how many pixels
// one share of height is.
export type TileDivider =
  | { dir: 'col'; key: string; x: number; y: number; w: number; h: number; left: number; right: number; lw: number; rw: number }
  | { dir: 'row'; key: string; x: number; y: number; w: number; h: number; col: number; above: string; below: string; unit: number }

const share = (c: TileColumn) => c.w ?? 1

// The arrangement as a narrow shelf has it: more columns than fit at TILE_MIN each go over one another, the narrowest pair first.
export function fitColumns(a: Arrangement, width: number): Arrangement {
  let cols = a.cols.filter(c => c.tiles.length > 0)
  const fits = Math.max(1, Math.floor((width + TILE_GAP) / (TILE_MIN + TILE_GAP)))
  if (cols.length <= fits) return a
  while (cols.length > fits) {
    let at = 0
    for (let i = 1; i < cols.length - 1; i += 1) if (share(cols[i]) + share(cols[i + 1]) < share(cols[at]) + share(cols[at + 1])) at = i
    const [into, from] = [cols[at], cols[at + 1]]
    const joined: TileColumn = { ...into, w: Math.max(share(into), share(from)), tiles: [...into.tiles, ...from.tiles], h: { ...into.h, ...from.h } }
    cols = [...cols.slice(0, at), joined, ...cols.slice(at + 2)]
  }
  return { ...a, cols }
}

// Each column's width: its share of the room, none under TILE_MIN while the room allows.
function widths(cols: TileColumn[], room: number): number[] {
  const floor = Math.min(TILE_MIN, room / Math.max(1, cols.length))
  const pinned = new Set<number>()
  let out: number[] = []
  for (let pass = 0; pass <= cols.length; pass += 1) {
    const left = room - floor * pinned.size
    const shares = cols.reduce((m, c, i) => m + (pinned.has(i) ? 0 : share(c)), 0)
    out = cols.map((c, i) => (pinned.has(i) ? floor : (left * share(c)) / (shares || 1)))
    const under = out.findIndex((w, i) => !pinned.has(i) && w < floor - 0.01)
    if (under < 0) break
    pinned.add(under)
  }
  return out
}

export function placeTiles(a: Arrangement, width: number, height: number): { tiles: PlacedTile[]; dividers: TileDivider[] } {
  const cols = a.cols.map((c, at) => ({ c, at })).filter(x => x.c.tiles.length > 0)
  const room = Math.max(0, width - TILE_GAP * Math.max(0, cols.length - 1))
  const each = widths(cols.map(x => x.c), room)
  const tiles: PlacedTile[] = []
  const dividers: TileDivider[] = []
  let x = 0
  cols.forEach(({ c, at }, i) => {
    const w = each[i]
    const parts = c.tiles.map(t => c.h?.[t] ?? 1)
    const rowUnit = (height - TILE_GAP * (c.tiles.length - 1)) / parts.reduce((m, n) => m + n, 0)
    let y = 0
    c.tiles.forEach((id, j) => {
      const h = rowUnit * parts[j]
      tiles.push({ id, x, y, w, h })
      if (j < c.tiles.length - 1) dividers.push({ dir: 'row', key: `row-${id}`, x, y: y + h, w, h: TILE_GAP, col: at, above: id, below: c.tiles[j + 1], unit: rowUnit })
      y += h + TILE_GAP
    })
    if (i < cols.length - 1) dividers.push({ dir: 'col', key: `col-${c.tiles[0]}`, x: x + w, y: 0, w: TILE_GAP, h: height, left: at, right: cols[i + 1].at, lw: w, rw: each[i + 1] })
    x += w + TILE_GAP
  })
  return { tiles, dividers }
}

export const isShown = (a: Arrangement, id: string) => a.cols.some(c => c.tiles.includes(id))

// The arrangement with a tile put away.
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

// A hidden tile shown again: a column of its own beside the one with the tile last worked in (`near`), or at the end.
export function showTile(a: Arrangement, id: string, near?: string): Arrangement {
  if (isShown(a, id)) return a
  const at = near ? a.cols.findIndex(c => c.tiles.includes(near)) : -1
  const cols = a.cols.slice()
  cols.splice(at < 0 ? cols.length : at + 1, 0, { w: 1, tiles: [id] })
  return { ...a, cols }
}

// A divider moved by so many pixels: the two columns as wide as they were drawn plus and less that (neither under TILE_MIN), as their shares; or the two
// tiles' heights.
export function moveDivider(a: Arrangement, d: TileDivider, by: number): Arrangement {
  const cols = a.cols.map(c => ({ ...c }))
  if (d.dir === 'row') {
    const c = cols[d.col], part = by / d.unit
    c.h = { ...c.h, [d.above]: Math.max(0.15, (c.h?.[d.above] ?? 1) + part), [d.below]: Math.max(0.15, (c.h?.[d.below] ?? 1) - part) }
  } else {
    const left = cols[d.left], right = cols[d.right], both = d.lw + d.rw
    if (both < 2 * TILE_MIN) return a
    const lw = Math.max(TILE_MIN, Math.min(both - TILE_MIN, d.lw + by))
    const total = share(left) + share(right)
    left.w = (total * lw) / both
    right.w = total - left.w
  }
  return { ...a, cols }
}

// A stored arrangement made safe to use: only known tiles, each once, in columns that have some. Null when there is nothing left of it. (One kept
// before tiles had no modes has a fixed width on its narrow columns: those become a narrow share.)
export function readArrangement(value: unknown, known: readonly string[]): Arrangement | null {
  const v = value as { cols?: Array<TileColumn & { px?: number }> } | null | undefined
  if (!v || !Array.isArray(v.cols)) return null
  const seen = new Set<string>()
  const cols: TileColumn[] = []
  for (const c of v.cols) {
    if (!c || !Array.isArray(c.tiles)) continue
    const tiles = c.tiles.filter(t => known.includes(t) && !seen.has(t) && (seen.add(t), true))
    if (!tiles.length) continue
    const w = typeof c.w === 'number' && c.w > 0 ? c.w : typeof c.px === 'number' ? 0.5 : undefined
    cols.push({ tiles, ...(w !== undefined ? { w } : {}), ...(c.h ? { h: c.h } : {}) })
  }
  return { cols }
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
