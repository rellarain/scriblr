import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { getMap, listMaps, listOutlines } from '../../../../api/mapsApi'
import type { MapDoc, MapOutlines, MapShape, MapSummary, PlaceOutline } from '../../../../api/types'
import { hasUnderground } from './mapFloors'
import type { AboveLand } from './mapHeights'
import { inheritFrom, type Inherited } from './mapInherit'
import { flatten, type Rect } from './mapShapes'

// Every map of the open project at a glance (ST4): its size and level, and the outline of each place on it. Read once for the project, and again
// whenever a map is saved (refreshOutlines): the Setting tree draws a place's outline beside its name, and a map draws the places inside its places faint.

export interface OutlinesView {
  // A map's row, by the map's id.
  byMap: Map<string, MapOutlines>
  // A place's outline on the map it is in, by the place's own map id.
  ofPlace: Map<string, PlaceOutline>
}

const EMPTY: OutlinesView = { byMap: new Map(), ofPlace: new Map() }
let projectId: string | null = null
let view: OutlinesView = EMPTY
let asked = 0
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
const tell = () => listeners.forEach(fn => fn())

export function outlinesView(got: MapOutlines[]): OutlinesView {
  const rows = Array.isArray(got) ? got : []
  const byMap = new Map(rows.map(r => [r.mapId, r]))
  const ofPlace = new Map<string, PlaceOutline>()
  for (const r of rows) for (const o of r.outlines) ofPlace.set(o.mapId, o)
  return { byMap, ofPlace }
}

// Read the outlines of a project again (a map was saved, a place was made or moved). A later read wins over one still on its way.
export async function refreshOutlines(id: string | null): Promise<void> {
  if (!id) return
  docs.clear()
  lists.clear()
  const mine = ++asked
  if (projectId !== id) { projectId = id; view = EMPTY; tell() }
  try {
    const rows = await listOutlines(id)
    if (mine !== asked || projectId !== id) return
    view = outlinesView(rows)
    tell()
  } catch {
    // Nothing to draw: the tree and the map show no outlines until the next read.
  }
}

// The project's outlines, read when another project is open or `key` changes (the places and their maps); several readers of one key read them once.
let readFor = ''
export function useOutlines(id: string | null, key = ''): OutlinesView {
  const current = useSyncExternalStore(subscribe, () => view)
  useEffect(() => {
    const wanted = `${id ?? ''}\n${key}`
    if (!id || (readFor === wanted && projectId === id)) return
    readFor = wanted
    void refreshOutlines(id)
  }, [id, key])
  return projectId === id ? current : EMPTY
}

export function __resetOutlinesForTests() {
  projectId = null; view = EMPTY; asked = 0; readFor = ''
  listeners.clear()
  docs.clear()
  lists.clear()
}

// A map read whole for a popup's picture of it, kept until a map is saved (the outlines are read again then).
const docs = new Map<string, Promise<MapDoc>>()
export function cachedMap(id: string, mapId: string): Promise<MapDoc> {
  const key = `${id}/${mapId}`
  let doc = docs.get(key)
  if (!doc) {
    doc = getMap(id, mapId)
    docs.set(key, doc)
    doc.catch(() => docs.delete(key))
  }
  return doc
}

// An outline as a polyline in its own bounds, and those bounds.
export function outlineRing(o: Pick<PlaceOutline, 'type' | 'points'>): { ring: Array<[number, number]>; box: Rect } {
  const ring = flatten(o, 6).map(s => [s.x, s.y] as [number, number])
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1])
  return { ring, box: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) } }
}

// An outline as an SVG path fitted (its shape kept, centred) in a box `size` across: the thumbnail of a place beside its name.
export function thumbPath(o: Pick<PlaceOutline, 'type' | 'points'>, size: number, pad = 1.5): string {
  const { ring, box } = outlineRing(o)
  if (ring.length < 2) return ''
  const w = Math.max(1e-6, box.x1 - box.x0), h = Math.max(1e-6, box.y1 - box.y0)
  const k = (size - pad * 2) / Math.max(w, h)
  const ox = (size - w * k) / 2, oy = (size - h * k) / 2
  const at = ([x, y]: [number, number]) => `${round(ox + (x - box.x0) * k)} ${round(oy + (y - box.y0) * k)}`
  return `M${ring.map(at).join('L')}${o.type === 'line' ? '' : 'Z'}`
}
const round = (n: number) => Math.round(n * 10) / 10

// Where a place's own map sits inside its outline on the map it is in (until ST5 joins the two): the map's rectangle, its shape kept, fitted and centred
// in the outline's bounds. A point (x, y) of the place's map is at (x0 + x * k, y0 + y * k) on the map it is in.
export function placeFrame(o: Pick<PlaceOutline, 'type' | 'points'>, width: number, height: number): { x0: number; y0: number; k: number } {
  const { box } = outlineRing(o)
  const w = box.x1 - box.x0, h = box.y1 - box.y0
  const k = Math.min(w / Math.max(1, width), h / Math.max(1, height))
  return { x0: box.x0 + (w - width * k) / 2, y0: box.y0 + (h - height * k) / 2, k }
}

// What a place's map takes from the map it is inside (ST5), read live: the map above is read again whenever a map is saved. Worked out again only when
// what it depends on changes (not at every edit of the map's own shapes, so its heights are not worked out again for nothing).
export function useInherited(projectId: string | null, doc: MapDoc | null): Inherited | null {
  const parentId = doc?.parentId ?? null
  const outlines = useOutlines(projectId)
  // ST8: the map above and the maps above it, nearest first (each pinned on the next), so the land comes down the whole chain.
  const [chain, setChain] = useState<MapDoc[] | null>(null)
  useEffect(() => {
    if (!projectId || !parentId) { setChain(null); return }
    let live = true
    readChain(projectId, parentId).then(c => { if (live) setChain(c) }, () => { if (live) setChain(null) })
    return () => { live = false }
  }, [projectId, parentId, outlines])
  const parent = chain?.[0] ?? null
  const key = doc ? [
    doc.id, doc.parentId, JSON.stringify(doc.frame ?? null), doc.level, doc.units, doc.layers.map(l => `${l.id}:${l.kind}`).join(','),
    doc.shapes.flatMap(s => (s.refines ? [s.refines] : [])).sort().join(','),
  ].join('|') : ''
  const latest = useRef(doc)
  latest.current = doc
  // (`key` stands for the parts of the map that matter, read through `latest`.)
  return useMemo(() => {
    if (!chain || !parent || !latest.current || parent.id !== latest.current.parentId) return null
    let above: AboveLand | null = null
    for (let i = chain.length - 1; i >= 1; i--) above = inheritFrom(chain[i], chain[i - 1], above)?.above ?? null
    return inheritFrom(parent, latest.current, above)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chain, parent, key])
}

// A map and the maps it is pinned inside, nearest first: up to eight maps, stopping where one is not pinned on the next, cannot be read, or at a loop.
async function readChain(projectId: string, firstId: string): Promise<MapDoc[]> {
  const chain: MapDoc[] = []
  let id: string | null = firstId
  while (id && chain.length < 8 && !chain.some(m => m.id === id)) {
    let doc: MapDoc
    try { doc = await cachedMap(projectId, id) } catch (e) { if (!chain.length) throw e; break }
    chain.push(doc)
    id = doc.frame && doc.frame.parent === doc.parentId ? doc.parentId ?? null : null
  }
  return chain
}

// ST6: the project's maps, floors and the maps below maps among them (the Plot's place map switches floors with it), read again when a map is saved.
const lists = new Map<string, Promise<MapSummary[]>>()
export function cachedList(id: string): Promise<MapSummary[]> {
  let list = lists.get(id)
  if (!list) {
    list = listMaps(id).then(rows => (Array.isArray(rows) ? rows : []))
    lists.set(id, list)
    list.catch(() => lists.delete(id))
  }
  return list
}
export function useMapList(projectId: string | null): MapSummary[] | null {
  const outlines = useOutlines(projectId)
  const [list, setList] = useState<MapSummary[] | null>(null)
  useEffect(() => {
    if (!projectId) { setList(null); return }
    let live = true
    cachedList(projectId).then(rows => { if (live) setList(rows) }, () => { if (live) setList(null) })
    return () => { live = false }
  }, [projectId, outlines])
  return list
}

// ST6: what a map shows of the maps over and under it. On the map below a map (its underground, or a building's basement), the map above as a faint
// guide (`ghost`); on a map of land with a map below it, that map's tunnels, caves and entrances (`below`).
export function useStackShapes(projectId: string | null, doc: Pick<MapDoc, 'id' | 'level' | 'parentId' | 'floor'> | null, maps: MapSummary[] | null): { ghost: MapShape[] | null; below: MapShape[] | null } {
  const outlines = useOutlines(projectId)
  const aboveId = doc?.floor && doc.floor.order < 0 ? doc.parentId : null
  const belowId = doc && !doc.floor && hasUnderground(doc.level) ? maps?.find(m => m.parentId === doc.id && m.floor && m.floor.order < 0 && !m.versionOf)?.id ?? null : null
  const [got, setGot] = useState<{ ghost: MapShape[] | null; below: MapShape[] | null }>({ ghost: null, below: null })
  useEffect(() => {
    if (!projectId || (!aboveId && !belowId)) { setGot(g => (g.ghost || g.below ? { ghost: null, below: null } : g)); return }
    let live = true
    Promise.all([aboveId ? cachedMap(projectId, aboveId) : null, belowId ? cachedMap(projectId, belowId) : null]).then(
      ([a, b]) => { if (live) setGot({ ghost: a?.shapes ?? null, below: b?.shapes ?? null }) },
      () => { if (live) setGot({ ghost: null, below: null }) },
    )
    return () => { live = false }
  }, [projectId, aboveId, belowId, outlines])
  return got
}
