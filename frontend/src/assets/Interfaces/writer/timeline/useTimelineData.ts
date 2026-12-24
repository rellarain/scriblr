import { useEffect, useMemo, useState } from 'react'
import type { MapDoc } from '../../../../api/types'
import { useCast } from '../characters/castStore'
import { storyPoints } from '../characters/story'
import { useItemStore } from '../items/itemStore'
import { cachedMap, useMapList } from '../maps/placeOutlines'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { momentsOf, timelineItems, type Moment, type TimeItem } from './timelineItems'

// What the Timeline shows (ST10): every item with a time, from the outline and the plot (always there), the maps, the cast and the items (read as they
// come), and the moments they are at.
export function useTimelineData(w: WriterWorkspace): { items: TimeItem[]; moments: Moment[]; ready: boolean } {
  const projectId = w.activeProjectId
  const { cast, ready: castReady } = useCast(projectId)
  const { items: things, ready: itemsReady } = useItemStore(projectId)
  const list = useMapList(projectId)
  const [maps, setMaps] = useState<MapDoc[] | null>(null)
  useEffect(() => {
    if (!projectId || !list) { setMaps(list ? [] : null); return }
    let live = true
    Promise.all(list.map(m => cachedMap(projectId, m.id).catch(() => null))).then(docs => { if (live) setMaps(docs.filter((d): d is MapDoc => !!d)) })
    return () => { live = false }
  }, [projectId, list])
  const systems = w.activeProject?.settings.timeSystems
  const points = useMemo(() => storyPoints(w.outlineNodes), [w.outlineNodes])
  const items = useMemo(
    () => timelineItems({ outline: w.outlineNodes, plot: w.plotNodes, maps: maps ?? [], cast, items: things }, points),
    // (The calendars change where things are, so they are read again with them.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [w.outlineNodes, w.plotNodes, maps, cast, things, points, systems],
  )
  const moments = useMemo(() => momentsOf(items, systems ?? []), [items, systems])
  return { items, moments, ready: maps !== null && castReady && itemsReady }
}
