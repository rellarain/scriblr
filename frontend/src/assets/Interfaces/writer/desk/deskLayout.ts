import { LEFT_W, RIGHT_W, SIDE_MAX, SIDE_MIN, type Side } from './deskFrame'

// What a project's desk remembers (the Writer as a desk, D2): the tab each side shows and the sides' widths. The sections themselves do not move.
// Pure rules; useDeskLayout.ts keeps each project's as it was left.

// The parts of an open project, by the ids the bookcase's tiles had: what is remembered and asked for still names them.
export type ShelfTileId = 'settings' | 'outline' | 'plot' | 'draft' | 'scratch'

export type LeftTab = 'project' | 'outline'
export type RightTab = 'plot' | 'notes'
export type DeskTabId = LeftTab | RightTab
export interface DeskLayout { left: LeftTab; right: RightTab; lw: number; rw: number }

export const LEFT_TABS: readonly LeftTab[] = ['project', 'outline']
export const RIGHT_TABS: readonly RightTab[] = ['plot', 'notes']
export const FIRST_LAYOUT: DeskLayout = { left: 'outline', right: 'plot', lw: LEFT_W, rw: RIGHT_W }

// Where each of the bookcase's tiles is on the desk: a side and its tab, or the centre.
export type DeskPlace = { side: Side; tab: DeskTabId } | { side: 'centre' }
export const PLACE_OF: Record<ShelfTileId, DeskPlace> = {
  settings: { side: 'left', tab: 'project' },
  outline: { side: 'left', tab: 'outline' },
  draft: { side: 'centre' },
  plot: { side: 'right', tab: 'plot' },
  scratch: { side: 'right', tab: 'notes' },
}
// The tile a tab is made of (what Undo and Redo act on follows the part last used).
export const TILE_OF: Record<DeskTabId, ShelfTileId> = { project: 'settings', outline: 'outline', plot: 'plot', notes: 'scratch' }

const width = (value: unknown, first: number): number => (typeof value === 'number' && Number.isFinite(value) ? Math.round(Math.max(SIDE_MIN, Math.min(SIDE_MAX, value))) : first)

// A stored layout made safe to use: known tabs, widths within their limits.
export function readLayout(value: unknown): DeskLayout {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<Record<keyof DeskLayout, unknown>>
  return {
    left: LEFT_TABS.includes(v.left as LeftTab) ? (v.left as LeftTab) : FIRST_LAYOUT.left,
    right: RIGHT_TABS.includes(v.right as RightTab) ? (v.right as RightTab) : FIRST_LAYOUT.right,
    lw: width(v.lw, FIRST_LAYOUT.lw),
    rw: width(v.rw, FIRST_LAYOUT.rw),
  }
}

// The layout with a tile's tab shown on its side (the Draft is always there: nothing changes).
export function withTile(layout: DeskLayout, tile: ShelfTileId): DeskLayout {
  const place = PLACE_OF[tile]
  if (place.side === 'centre') return layout
  return place.side === 'left' ? { ...layout, left: place.tab as LeftTab } : { ...layout, right: place.tab as RightTab }
}
// A side's tab chosen (one that is not that side's changes nothing).
export function withTab(layout: DeskLayout, side: Side, tab: string): DeskLayout {
  if (side === 'left') return LEFT_TABS.includes(tab as LeftTab) ? { ...layout, left: tab as LeftTab } : layout
  return RIGHT_TABS.includes(tab as RightTab) ? { ...layout, right: tab as RightTab } : layout
}
export const withWidth = (layout: DeskLayout, side: Side, w: number): DeskLayout => readLayout({ ...layout, [side === 'left' ? 'lw' : 'rw']: w })
