import type { Arrangement } from './columns'

// The tiles of an open shelf, and how a project's are arranged until the writer moves them (useArrangement.ts keeps each project's as it was left).
export type ShelfTileId = 'settings' | 'outline' | 'plot' | 'draft' | 'scratch'
export const SHELF_TILES: readonly ShelfTileId[] = ['settings', 'outline', 'plot', 'draft', 'scratch']

export const FIRST_ARRANGEMENT: Arrangement = { cols: [{ w: 0.6, tiles: ['outline'] }, { w: 1.6, tiles: ['draft'] }, { w: 0.6, tiles: ['plot'] }] }
