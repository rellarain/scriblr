import { useMemo } from 'react'
import { getKv, setKv } from '../../../../settings/settingsStore'
import { useStoredState } from '../storage'
import { FIRST_ARRANGEMENT, SHELF_TILES, type ShelfTileId } from './arrangements'
import { hideTile, readArrangement, showTile, type Arrangement } from './columns'

// The arrangement of one project's tiles, kept per project as it was left.

const keyOf = (projectId: string) => `scriblr.writer.bookcase.tiles.${projectId}`

const read = (value: unknown): Arrangement => readArrangement(value, SHELF_TILES) ?? FIRST_ARRANGEMENT

// A tile shown in a project's arrangement before its shelf is drawn (a mini shelf's title opens Project settings, a spine the Outline).
export function rememberTile(projectId: string, tile: ShelfTileId): void {
  setKv(keyOf(projectId), showTile(read(getKv(keyOf(projectId))), tile))
}

// `last`: the tile last worked in; a tile shown again goes beside it.
export function useArrangement(projectId: string, last?: ShelfTileId) {
  const [stored, setStored] = useStoredState<unknown>(keyOf(projectId), null)
  const value = useMemo(() => read(stored), [stored])
  return {
    value,
    set: (next: Arrangement) => setStored(next),
    show: (id: ShelfTileId) => setStored(showTile(value, id, last)),
    hide: (id: string) => setStored(hideTile(value, id)),
  }
}
export type ArrangementTool = ReturnType<typeof useArrangement>
