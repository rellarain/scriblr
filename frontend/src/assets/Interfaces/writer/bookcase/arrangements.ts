import type { Arrangement } from './columns'

// The tiles of an open shelf and the arrangements every writer has (their own are kept beside them, useArrangement.ts). An arrangement says only which
// tiles are out, in which columns, and how wide each is beside the others: every tile works at any width.
export type ShelfTileId = 'settings' | 'outline' | 'plot' | 'draft' | 'scratch'
export const SHELF_TILES: readonly ShelfTileId[] = ['settings', 'outline', 'plot', 'draft', 'scratch']

export const ARRANGEMENTS: ReadonlyArray<{ name: string; value: Arrangement }> = [
  { name: 'Plotting', value: { cols: [{ w: 1.15, tiles: ['plot'] }, { w: 1, tiles: ['outline'] }] } },
  { name: 'Outlining', value: { cols: [{ w: 1.4, tiles: ['outline'] }, { w: 0.8, tiles: ['plot'] }] } },
  { name: 'Drafting', value: { cols: [{ w: 0.6, tiles: ['outline'] }, { w: 1.6, tiles: ['draft'] }, { w: 0.6, tiles: ['plot'] }] } },
  { name: 'Reading', value: { cols: [{ w: 1.8, tiles: ['draft'] }, { w: 0.6, tiles: ['scratch'] }] } },
]
export const FIRST_ARRANGEMENT = ARRANGEMENTS[2].value
