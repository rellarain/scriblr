import { useMemo } from 'react'
import { getKv, setKv } from '../../../../settings/settingsStore'
import { useStoredState } from '../storage'
import { FIRST_ARRANGEMENT, SHELF_TILES, type ShelfTileId } from './arrangements'
import { hideTile, openAtMax, readArrangement, setMode, showTile, type Arrangement, type TileMode } from './columns'

// The arrangement of one project's tiles, kept per project, and the arrangements the writer has saved (for every project).

const keyOf = (projectId: string) => `scriblr.writer.bookcase.tiles.${projectId}`
const MINE = 'scriblr.writer.bookcase.arrangements'
export interface SavedArrangement { name: string; value: Arrangement }

const read = (value: unknown): Arrangement => readArrangement(value, SHELF_TILES) ?? FIRST_ARRANGEMENT

// A tile opened at max in a project's arrangement before its shelf is drawn (a mini shelf's title opens Project settings, a spine the Outline).
export function rememberTile(projectId: string, tile: ShelfTileId, width: number): void {
  setKv(keyOf(projectId), openAtMax(read(getKv(keyOf(projectId))), tile, width))
}

// `last`: the tile last worked in, the last to go when another needs its room.
export function useArrangement(projectId: string, width: number, last?: ShelfTileId) {
  const [stored, setStored] = useStoredState<unknown>(keyOf(projectId), null)
  const [mine, setMine] = useStoredState<SavedArrangement[]>(MINE, [])
  const value = useMemo(() => read(stored), [stored])
  return {
    value,
    mine,
    set: (next: Arrangement) => setStored(next),
    show: (id: ShelfTileId) => setStored(showTile(value, id, width, last)),
    // Opened at max, whatever it was.
    open: (id: ShelfTileId) => setStored(openAtMax(value, id, width, last)),
    hide: (id: string) => setStored(hideTile(value, id)),
    mode: (id: string, mode: TileMode) => setStored(setMode(value, id, mode, width)),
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
