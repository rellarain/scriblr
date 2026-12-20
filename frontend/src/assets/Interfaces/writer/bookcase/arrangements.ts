import type { Arrangement } from './columns'

// The tiles of an open shelf and the arrangements every writer has (their own are kept beside them, useArrangement.ts).
export type ShelfTileId = 'settings' | 'outline' | 'plot' | 'draft' | 'scratch'
export const SHELF_TILES: readonly ShelfTileId[] = ['settings', 'outline', 'plot', 'draft', 'scratch']

const MODES: Arrangement['modes'] = { settings: 'max', outline: 'max', plot: 'max', draft: 'max', scratch: 'mini' }
export const ARRANGEMENTS: ReadonlyArray<{ name: string; value: Arrangement }> = [
  { name: 'Plotting', value: { cols: [{ w: 1.15, tiles: ['plot'] }, { w: 1, tiles: ['outline'] }], modes: MODES } },
  { name: 'Outlining', value: { cols: [{ w: 1, tiles: ['outline'] }, { px: 290, tiles: ['plot'] }], modes: { ...MODES, plot: 'mini' } } },
  { name: 'Drafting', value: { cols: [{ px: 250, tiles: ['outline'] }, { w: 1, tiles: ['draft'] }, { px: 250, tiles: ['plot'] }], modes: { ...MODES, outline: 'mini', plot: 'mini' } } },
  { name: 'Reading', value: { cols: [{ w: 1, tiles: ['draft'] }, { px: 270, tiles: ['scratch'] }], modes: MODES } },
]
export const FIRST_ARRANGEMENT = ARRANGEMENTS[2].value
