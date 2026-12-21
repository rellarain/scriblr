import { useMemo } from 'react'
import { getKv, setKv } from '../../../../settings/settingsStore'
import { useStoredState } from '../storage'
import { FIRST_ARRANGEMENT, SHELF_TILES, type ShelfTileId } from './arrangements'
import { hideTile, readArrangement, showTile, type Arrangement } from './columns'

// The arrangement of one project's tiles, kept per project, and the arrangements the writer has saved (for every project).

const keyOf = (projectId: string) => `scriblr.writer.bookcase.tiles.${projectId}`
const MINE = 'scriblr.writer.bookcase.arrangements'
export interface SavedArrangement { name: string; value: Arrangement }

const read = (value: unknown): Arrangement => readArrangement(value, SHELF_TILES) ?? FIRST_ARRANGEMENT

// A tile shown in a project's arrangement before its shelf is drawn (a mini shelf's title opens Project settings, a spine the Outline).
export function rememberTile(projectId: string, tile: ShelfTileId): void {
  setKv(keyOf(projectId), showTile(read(getKv(keyOf(projectId))), tile))
}

// `last`: the tile last worked in; a tile shown again goes beside it.
export function useArrangement(projectId: string, last?: ShelfTileId) {
  const [stored, setStored] = useStoredState<unknown>(keyOf(projectId), null)
  const [mine, setMine] = useStoredState<SavedArrangement[]>(MINE, [])
  const value = useMemo(() => read(stored), [stored])
  return {
    value,
    mine,
    set: (next: Arrangement) => setStored(next),
    show: (id: ShelfTileId) => setStored(showTile(value, id, last)),
    hide: (id: string) => setStored(hideTile(value, id)),
    keep: () => {
      let n = mine.length + 1
      while (mine.some(m => m.name === `Mine ${n}`)) n += 1
      setMine([...mine, { name: `Mine ${n}`, value }])
      return `Mine ${n}`
    },
    forget: (name: string) => setMine(mine.filter(m => m.name !== name)),
  }
}
export type ArrangementTool = ReturnType<typeof useArrangement>
