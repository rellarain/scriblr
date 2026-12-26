import { useEffect, useState } from 'react'
import type { ShelfTileId } from '../bookcase/arrangements'
import { isNarrow, type Side, type Wide } from './deskFrame'
import { PLACE_OF } from './deskLayout'
import { useDeskLayout } from './useDeskLayout'

// An open project's desk as the shelf works it: what is kept (each side's tab and width), and what lasts only while it is open (a side widened over
// the Draft, a folded side slid back as a drawer). `show` is how anything asks for a part: a side's tab comes forward (as a drawer when the desk is
// folded), and the Draft is uncovered.
export function useDeskState(projectId: string, width: number, fold: boolean) {
  const layout = useDeskLayout(projectId)
  const [wide, setWide] = useState<Record<Side, Wide>>({ left: null, right: null })
  const [slid, setSlid] = useState<Side | null>(null)
  const folded = fold || isNarrow(width)
  // With room for three sections again, nothing is slid out: a drawer is not kept for the next time the desk folds.
  useEffect(() => { if (!folded) setSlid(null) }, [folded])
  return {
    layout: layout.value,
    wide,
    folded,
    drawer: folded ? slid : null,
    setTab: layout.setTab,
    setWidth: layout.setWidth,
    setWide: (side: Side, to: Wide) => setWide(prev => ({ ...prev, [side]: to })),
    setDrawer: setSlid,
    show: (tile: ShelfTileId) => {
      const place = PLACE_OF[tile]
      if (place.side === 'centre') { setSlid(null); setWide({ left: null, right: null }); return }
      layout.showTile(tile)
      if (folded) setSlid(place.side)
    },
  }
}
export type DeskTool = ReturnType<typeof useDeskState>
