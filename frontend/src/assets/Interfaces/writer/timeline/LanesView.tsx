import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import type { PlotNode, TimeEra, TimeMoment, TimeSystem } from '../../../../api/types'
import { TIMELINE_MAX_ERAS } from '../../../../api/types'
import { formatMoment, positionOf } from '../../../../lib/calendar'
import { setKv } from '../../../../settings/settingsStore'
import { accentColorCss, stripeColorCss } from '../../../../theme/bookColors'
import { OutlineIcon, PlusIcon } from '../../../icons'
import { requestShelf } from '../bookcase/shelfRequests'
import { ELEMENT_LABEL } from '../plotElements'
import { nodeLabel } from '../plotTree'
import { settingPlaces } from '../settingLevels'
import { DeleteControl } from '../shared'
import { useStoredState } from '../storage'
import { TimePicker } from '../TimePicker'
import { momentKey } from '../storyTime'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { levelNear, momentOfPlace, ticksOf, zoomLevels, type ZoomLevel } from './lanes'
import { KIND_SAYS } from './MomentPane'
import { NO_FILTER, filterItems, placeOn, type TimeFilter, type TimeGroup, type TimeItem } from './timelineItems'

// The Timeline's lanes (Setting and Timeline ST10; docs/requirements/setting-timeline-v1.md, The views, Eras, Before ST10): one horizontal line of time,
// a lane for the scenes and one for each calendar, everything at its moment as a dot (dots at one place stack up the lane) and a span as a bar; eras as
// bands down every lane, with their names in a row of their own. The scale goes level by level through the first calendar's units (each lane's ruler
// marks its own calendar's at about that size). Filters keep an element, the scenes, a plotline, a place, a character, a book or an era. A dot opens its
// moment; an era is drawn by dragging across the eras' row (then named), its ends dragged, or made with + Era.

const UNIT_PX = 84
const DOT = 10
const STEP = 12
const HEAD = 24
const BAR = 7
const ERAS_H = 30
const MAX_WIDTH = 3_000_000
export const TIMELINE_ZOOM = 'scriblr.writer.bookcase.timelineZoom'
export const TIMELINE_FILTER = 'scriblr.writer.bookcase.timelineFilter'
export const OUTLINE_VIEW = 'scriblr.writer.bookcase.outlineView'

// Each group's colour (the dots are the lifted stripe colour, which reads on the shelf's ground for every hue).
const GROUP_HUE: Record<TimeGroup, number> = { scenes: 210, character: 0, items: 40, setting: 120, timeline: 240, style: 280, conflict: 330, theme: 180, custom: 60 }
const GROUP_SAYS: Record<TimeGroup, string> = { scenes: 'Scenes', character: 'Cast', items: 'Items', setting: 'Setting', timeline: 'Timeline', style: 'Style', conflict: 'Conflict', theme: 'Theme', custom: 'My plots' }
const GROUPS: TimeGroup[] = ['scenes', 'character', 'items', 'setting', 'style', 'conflict', 'theme', 'custom']
const ERA_HUES = [30, 200, 300, 110, 0, 250, 160, 60]

const newEraId = () => `era_${Math.random().toString(36).slice(2, 8)}`

interface Lane { id: string; name: string; system: TimeSystem | null; items: TimeItem[] }
interface Laid { item: TimeItem; x: number; x2: number | null; row: number }

// Dots stacked where they would touch; spans packed into rows of bars.
function lay(items: TimeItem[], x: (p: number) => number, systems: TimeSystem[]): { dots: Laid[]; bars: Laid[]; stack: number; rows: number } {
  const dots: Laid[] = []
  const bars: Laid[] = []
  const heights = new Map<number, number>()
  const rowEnds: number[] = []
  const placed = items.map(item => ({ item, ...placeOn(systems, item) })).filter(p => Number.isFinite(p.a)).sort((p, q) => p.a - q.a)
  for (const p of placed) {
    const x1 = x(p.a)
    if (p.item.end && Number.isFinite(p.b)) {
      const x2 = x(p.b)
      let row = rowEnds.findIndex(end => end < x1 - 4)
      if (row < 0) { row = rowEnds.length; rowEnds.push(x2) } else rowEnds[row] = x2
      bars.push({ item: p.item, x: x1, x2, row })
      continue
    }
    const bucket = Math.round(x1 / (DOT + 2))
    const row = heights.get(bucket) ?? 0
    heights.set(bucket, row + 1)
    dots.push({ item: p.item, x: x1, x2: null, row })
  }
  return { dots, bars, stack: Math.max(0, ...heights.values()), rows: rowEnds.length }
}

export default function LanesView({ w, items, chosen, onMoment, onPick }: {
  w: WriterWorkspace
  items: TimeItem[]
  // The moment chosen (its key), drawn as such.
  chosen: string | null
  onMoment: (key: string) => void
  onPick: (id: string) => void
}) {
  const systems = useMemo(() => w.activeProject?.settings.timeSystems ?? [], [w.activeProject?.settings.timeSystems])
  const primary = systems[0] ?? null
  const levels = useMemo(() => (primary ? zoomLevels(systems, primary) : []), [systems, primary])
  const [zoomId, setZoomId] = useStoredState<string>(TIMELINE_ZOOM, '')
  const level: ZoomLevel | null = levels.find(l => l.id === zoomId) ?? levels.find(l => l.every === 1 && l.unit === 0) ?? levels[0] ?? null
  const [filter, setFilter] = useStoredState<TimeFilter>(TIMELINE_FILTER, NO_FILTER)
  const f = useMemo(() => ({ ...NO_FILTER, ...filter }), [filter])
  const timelineNode = w.plotNodeById.get('el-timeline')
  const eras = useMemo(() => timelineNode?.eras ?? [], [timelineNode?.eras])
  const shown = useMemo(() => filterItems(items, f, { systems, plot: w.plotNodes, eras }), [items, f, systems, w.plotNodes, eras])

  // ---- the line: where it starts and how many pixels an hour is ----
  const scroll = useRef<HTMLDivElement | null>(null)
  const [view, setView] = useState({ left: 0, width: 800 })
  const scale = level ? UNIT_PX / level.length : 1
  const pos = (m: TimeMoment | null | undefined) => (m ? positionOf(systems, m) : NaN)
  const era = f.era ? eras.find(e => e.id === f.era) : undefined
  const extent = useMemo(() => {
    const at = [
      ...shown.flatMap(it => { const p = placeOn(systems, it); return [p.a, p.b] }),
      ...(era ? [] : eras.flatMap(e => [positionOf(systems, e.start), e.end ? positionOf(systems, e.end) : NaN])),
      ...(era ? [positionOf(systems, era.start), era.end ? positionOf(systems, era.end) : NaN] : []),
    ].filter(Number.isFinite)
    return at.length ? { lo: Math.min(...at), hi: Math.max(...at) } : null
  }, [shown, eras, era, systems])
  const pad = level ? level.length * 2 : 0
  const d0 = extent ? extent.lo - pad : 0
  const span = extent ? Math.max(extent.hi + pad - d0, view.width / scale) : view.width / scale
  const width = Math.min(MAX_WIDTH, span * scale)
  const x = (p: number) => (p - d0) * scale
  const placeAt = (px: number) => d0 + px / scale

  // The scale changed: the middle of what was shown stays in the middle.
  const middle = useRef<number | null>(null)
  const zoom = (id: string) => {
    const el = scroll.current
    if (el) middle.current = placeAt(el.scrollLeft + el.clientWidth / 2)
    setZoomId(id)
  }
  useLayoutEffect(() => {
    const el = scroll.current
    if (!el || middle.current === null) return
    el.scrollLeft = Math.max(0, x(middle.current) - el.clientWidth / 2)
    middle.current = null
  })
  // At first, the chosen moment (or the first thing) in view.
  const started = useRef(false)
  useEffect(() => {
    const el = scroll.current
    if (!el || started.current || !extent) return
    started.current = true
    const target = chosen ? shown.find(it => momentKey(it.moment) === chosen) : undefined
    const p = target ? placeOn(systems, target).a : extent.lo
    el.scrollLeft = Math.max(0, x(p) - 48)
  })
  useEffect(() => {
    const el = scroll.current
    if (!el) return
    const read = () => setView({ left: el.scrollLeft, width: el.clientWidth || 800 })
    read()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read)
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])

  // ---- the lanes: the scenes, then each calendar that has something ----
  const lanes: Lane[] = useMemo(() => {
    const scenes = shown.filter(it => it.group === 'scenes')
    const rest = shown.filter(it => it.group !== 'scenes')
    const used = new Set([...rest.map(it => it.moment.system), ...(primary ? [primary.id] : [])])
    return [
      { id: 'scenes', name: 'Scenes', system: primary, items: scenes },
      ...systems.filter(s => used.has(s.id)).map(s => ({ id: s.id, name: s.name || 'A calendar', system: s, items: rest.filter(it => it.moment.system === s.id) })),
    ]
  }, [shown, systems, primary])
  const from = placeAt(view.left - 200), to = placeAt(view.left + view.width + 200)

  // ---- eras: drawn by dragging across their row, their ends dragged ----
  const [drag, setDrag] = useState<{ kind: 'new' | 'start' | 'end'; id: string | null; a: number; b: number } | null>(null)
  const [naming, setNaming] = useState<string | null>(null)
  const putEras = (next: TimeEra[]) => w.setTimelineEras(next.slice(0, TIMELINE_MAX_ERAS))
  const eraSystem = (e: TimeEra | null) => (e ? systems.find(s => s.id === e.start.system) : undefined) ?? primary
  const onErasDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!primary || e.button !== 0 || (e.target as HTMLElement).closest('button, input')) return
    const box = e.currentTarget.getBoundingClientRect()
    const p = placeAt(e.clientX - box.left)
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setDrag({ kind: 'new', id: null, a: p, b: p })
  }
  const onEdgeDown = (e: PointerEvent, era: TimeEra, kind: 'start' | 'end') => {
    e.stopPropagation()
    ;(e.currentTarget.parentElement?.parentElement as HTMLElement | null)?.setPointerCapture?.(e.pointerId)
    setDrag({ kind, id: era.id, a: pos(era.start), b: era.end ? pos(era.end) : pos(era.start) })
  }
  const onErasMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag) return
    const p = placeAt(e.clientX - e.currentTarget.getBoundingClientRect().left)
    setDrag(d => (!d ? d : d.kind === 'start' ? { ...d, a: p } : { ...d, b: p }))
  }
  const onErasUp = () => {
    if (!drag) return
    const d = drag
    setDrag(null)
    const lo = Math.min(d.a, d.b), hi = Math.max(d.a, d.b)
    if (d.kind === 'new') {
      if ((hi - lo) * scale < 6 || !primary) return
      const start = momentOfPlace(systems, primary, lo, level), end = momentOfPlace(systems, primary, hi, level)
      if (!start) return
      const id = newEraId()
      putEras([...eras, { id, name: '', start, end, hue: ERA_HUES[eras.length % ERA_HUES.length] }])
      setNaming(id)
      return
    }
    const target = eras.find(x => x.id === d.id)
    const s = eraSystem(target ?? null)
    if (!target || !s) return
    const start = momentOfPlace(systems, s, lo, level), end = momentOfPlace(systems, s, hi, level)
    if (start) putEras(eras.map(x => (x.id === target.id ? { ...x, start, end } : x)))
  }
  const eraBox = (e: TimeEra) => {
    const live = drag && drag.id === e.id ? drag : null
    const a = live ? Math.min(live.a, live.b) : pos(e.start)
    const b = live ? Math.max(live.a, live.b) : e.end ? pos(e.end) : d0 + span
    return { left: x(a), width: Math.max(4, x(b) - x(a)) }
  }
  const erasInOrder = [...eras].sort((p, q) => pos(p.start) - pos(q.start))

  // ---- the filters' choices ----
  const groupsHere = GROUPS.filter(g => items.some(it => it.group === g))
  const lines = [...new Set(items.map(it => it.line).filter((l): l is string => !!l))].map(id => w.plotNodeById.get(id)).filter((n): n is PlotNode => !!n && n.kind !== 'place')
  const places = settingPlaces(w.plotNodes)
  const people = w.plotNodes.filter(n => n.characterId)
  const books = w.outlineNodes.filter(n => n.kind === 'book')
  const set = (patch: Partial<TimeFilter>) => setFilter({ ...f, ...patch })
  const filtering = f.groups.length > 0 || !!(f.line || f.place || f.character || f.book || f.era)

  if (!primary || !level) return <p className="bkSoft">Set up a calendar first, in Time systems.</p>
  return (
    <div className="tlLanes">
      <div className="bkRow bkRow--wrap">
        <div className="bkSeg bkSeg--wrap" role="group" aria-label="The scale">
          {levels.map(l => <button key={l.id} type="button" aria-pressed={l.id === level.id} onClick={() => zoom(l.id)}>{l.label}</button>)}
        </div>
        <button type="button" className="bkBtn" onClick={() => { putEras([...eras, { id: newEraId(), name: 'New era', start: momentOfPlace(systems, primary, placeAt(view.left + view.width / 3), level)!, end: momentOfPlace(systems, primary, placeAt(view.left + (2 * view.width) / 3), level), hue: ERA_HUES[eras.length % ERA_HUES.length] }]) }} disabled={eras.length >= TIMELINE_MAX_ERAS}><PlusIcon size={13} /> Era</button>
      </div>
      <div className="tlFilters" role="group" aria-label="Filters">
        {groupsHere.map(g => (
          <button key={g} type="button" className="bkChip tlGroup" style={{ '--dot': stripeColorCss(GROUP_HUE[g]) } as CSSProperties} aria-pressed={f.groups.includes(g)}
            onClick={() => set({ groups: f.groups.includes(g) ? f.groups.filter(x => x !== g) : [...f.groups, g] })}
          >{GROUP_SAYS[g]}</button>
        ))}
        <select aria-label="Only a plotline" value={f.line ?? ''} onChange={e => set({ line: e.target.value || null })}><option value="">Any plotline</option>{lines.map(n => <option key={n.id} value={n.id}>{nodeLabel(n)}</option>)}</select>
        <select aria-label="Only a place" value={f.place ?? ''} onChange={e => set({ place: e.target.value || null })}><option value="">Any place</option>{places.map(n => <option key={n.id} value={n.id}>{nodeLabel(n)}</option>)}</select>
        <select aria-label="Only a character" value={f.character ?? ''} onChange={e => set({ character: e.target.value || null })}><option value="">Any character</option>{people.map(n => <option key={n.id} value={n.characterId!}>{nodeLabel(n)}</option>)}</select>
        <select aria-label="Only a book" value={f.book ?? ''} onChange={e => set({ book: e.target.value || null })}><option value="">Any book</option>{books.map(n => <option key={n.id} value={n.id}>{n.title.trim() || 'An untitled book'}</option>)}</select>
        <select aria-label="Only an era" value={f.era ?? ''} onChange={e => set({ era: e.target.value || null })}><option value="">Any era</option>{erasInOrder.map(e => <option key={e.id} value={e.id}>{e.name || 'An unnamed era'}</option>)}</select>
        {filtering && <button type="button" className="bkBtn" onClick={() => setFilter(NO_FILTER)}>Show everything</button>}
      </div>
      {!extent && <p className="bkSoft">{items.length ? 'Nothing that the filters keep has a time.' : 'Nothing has a time yet: give a scene, a plotpoint, a Time field or a span one.'}</p>}
      <div className="tlScroll" ref={scroll} onScroll={e => setView({ left: e.currentTarget.scrollLeft, width: e.currentTarget.clientWidth })}>
        <div className="tlTrack" style={{ width }}>
          <div
            className="tlEras" role="group" aria-label="Eras: drag across to draw one" style={{ height: ERAS_H }}
            onPointerDown={onErasDown} onPointerMove={onErasMove} onPointerUp={onErasUp} onPointerCancel={() => setDrag(null)}
          >
            {erasInOrder.map(e => {
              const b = eraBox(e)
              return (
                <span key={e.id} className="tlEra" style={{ left: b.left, width: b.width, '--c': accentColorCss(e.hue ?? 30) } as CSSProperties} title={`${e.name || 'An unnamed era'}: ${formatMoment(systems, e.start)} to ${e.end ? formatMoment(systems, e.end) : 'now'}`}>
                  <span className="tlEdge" role="presentation" onPointerDown={ev => onEdgeDown(ev, e, 'start')} />
                  <span className="tlEraName">{e.name || 'An unnamed era'}</span>
                  <span className="tlEdge tlEdge--end" role="presentation" onPointerDown={ev => onEdgeDown(ev, e, 'end')} />
                </span>
              )
            })}
            {eras.length === 0 && !drag && <span className="tlErasHint">Drag across here to draw an era</span>}
            {drag?.kind === 'new' && <span className="tlEra tlEra--ghost" style={{ left: x(Math.min(drag.a, drag.b)), width: Math.abs(x(drag.b) - x(drag.a)) }} />}
          </div>
          {lanes.map(lane => {
            const s = lane.system ?? primary
            const near = s === primary ? level : levelNear(zoomLevels(systems, s), level.length)
            const ticks = near ? ticksOf(systems, s, near, from, to) : []
            const laid = lay(lane.items, x, systems)
            const height = HEAD + laid.rows * (BAR + 3) + (laid.stack + 1) * STEP + 8
            return (
              <div key={lane.id} className="tlLane" role="group" aria-label={`Lane: ${lane.name}`} style={{ height }}>
                {ticks.map(t => <span key={t.at} className={`tlTick${t.major ? ' tlTick--major' : ''}`} style={{ left: x(t.at) }}><span>{t.label}</span></span>)}
                <span className="tlLaneName">
                  {lane.name}
                  {lane.id === 'scenes' && (
                    <button type="button" className="bkIcon" aria-label="The chapters in story order, in the Outline" title="The chapters in story order, in the Outline" onClick={() => { setKv(OUTLINE_VIEW, 'time'); requestShelf({ tile: 'outline' }) }}><OutlineIcon size={13} /></button>
                  )}
                </span>
                {laid.bars.map(b => (
                  <button
                    key={b.item.id} type="button" className="tlBar" style={{ left: b.x, width: Math.max(6, (b.x2 ?? b.x) - b.x), top: HEAD + b.row * (BAR + 3), '--dot': stripeColorCss(GROUP_HUE[b.item.group]) } as CSSProperties}
                    aria-label={`${KIND_SAYS[b.item.kind]}: ${b.item.label}, ${formatMoment(systems, b.item.moment)}${b.item.end ? ` to ${formatMoment(systems, b.item.end)}` : ''}`}
                    title={`${b.item.label}: ${formatMoment(systems, b.item.moment)}${b.item.end ? ` to ${formatMoment(systems, b.item.end)}` : ''}`}
                    onClick={() => onMoment(momentKey(b.item.moment))}
                  />
                ))}
                {laid.dots.map(d => {
                  const key = momentKey(d.item.moment)
                  return (
                    <button
                      key={d.item.id} type="button" className={`tlDot${key === chosen ? ' tlDot--on' : ''}`}
                      style={{ left: d.x - DOT / 2, top: HEAD + laid.rows * (BAR + 3) + d.row * STEP, '--dot': stripeColorCss(GROUP_HUE[d.item.group]) } as CSSProperties}
                      aria-label={`${KIND_SAYS[d.item.kind]}: ${d.item.label}, ${formatMoment(systems, d.item.moment)}`} title={`${d.item.label}: ${formatMoment(systems, d.item.moment)}`}
                      onClick={() => onMoment(key)} onDoubleClick={() => ('plot' in d.item.open ? onPick(d.item.open.plot) : undefined)}
                    />
                  )
                })}
              </div>
            )
          })}
          {erasInOrder.map(e => { const b = eraBox(e); return <span key={e.id} className="tlBand" style={{ left: b.left, width: b.width, top: ERAS_H, '--c': accentColorCss(e.hue ?? 30) } as CSSProperties} /> })}
        </div>
      </div>
      {erasInOrder.length > 0 && (
        <div className="tlEraList" role="group" aria-label="Eras, in time order">
          <span className="bkLab">Eras</span>
          {erasInOrder.map(e => {
            const put = (patch: Partial<TimeEra>) => putEras(eras.map(x => (x.id === e.id ? { ...x, ...patch } : x)))
            const s = eraSystem(e)
            return (
              <div key={e.id} className="tlEraRow" role="group" aria-label={e.name || 'An unnamed era'}>
                <input type="range" className="tlHue" min={0} max={360} value={e.hue ?? 30} aria-label={`Colour of ${e.name || 'the era'}`} style={{ '--c': accentColorCss(e.hue ?? 30) } as CSSProperties} onChange={ev => put({ hue: Number(ev.target.value) })} />
                <input className="tlEraNameField" value={e.name} placeholder="Name the era" aria-label="Name of the era" maxLength={80} autoFocus={naming === e.id} onFocus={() => setNaming(null)} onChange={ev => put({ name: ev.target.value })} />
                <TimePicker systems={s ? [s] : systems} value={e.start} label={`Start of ${e.name || 'the era'}`} onChange={m => { if (m) put({ start: m }) }} />
                <span className="bkSoft">to</span>
                <TimePicker systems={s ? [s] : systems} value={e.end ?? null} label={`End of ${e.name || 'the era'}`} placeholder="Still" onChange={m => put({ end: m })} />
                <DeleteControl tone="dark" message={`Take ${e.name || 'the era'} away?`} onConfirm={() => putEras(eras.filter(x => x.id !== e.id))} />
              </div>
            )
          })}
        </div>
      )}
      <p className="bkSoft">{ELEMENT_LABEL.timeline} shows everything with a time. A dot opens its moment; double-click one of the plot to open it there.</p>
    </div>
  )
}
