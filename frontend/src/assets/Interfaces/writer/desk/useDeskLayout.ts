import { useMemo } from 'react'
import { getKv, setKv } from '../../../../settings/settingsStore'
import type { ShelfTileId } from '../bookcase/arrangements'
import { useStoredState } from '../storage'
import type { Side } from './deskFrame'
import { readLayout, withTab, withTile, withWidth, type DeskLayout } from './deskLayout'

// One project's desk, kept as it was left: the tab on each side and the sides' widths.

const keyOf = (projectId: string) => `scriblr.writer.desk.layout.${projectId}`

// A tile's tab shown on a project's desk before the project is opened (a shelf's title opens the Project tab, its Plot bar the Plot).
export function rememberTab(projectId: string, tile: ShelfTileId): void {
  setKv(keyOf(projectId), withTile(readLayout(getKv(keyOf(projectId))), tile))
}

export function useDeskLayout(projectId: string) {
  const [stored, setStored] = useStoredState<unknown>(keyOf(projectId), null)
  const value = useMemo<DeskLayout>(() => readLayout(stored), [stored])
  return {
    value,
    setTab: (side: Side, tab: string) => setStored(withTab(value, side, tab)),
    setWidth: (side: Side, w: number) => setStored(withWidth(value, side, w)),
    showTile: (tile: ShelfTileId) => setStored(withTile(value, tile)),
  }
}
export type DeskLayoutTool = ReturnType<typeof useDeskLayout>

// The project that was open when the Writer was last left (none: the bookcase was showing), so that the Writer opens where the writing stopped.
export const LAST_OPEN_KEY = 'scriblr.writer.desk.open'
