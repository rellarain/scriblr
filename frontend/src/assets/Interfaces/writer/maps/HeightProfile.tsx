import { useEffect, useRef, useState } from 'react'
import type { MapUnits } from '../../../../api/types'
import { niceStep } from './mapContours'
import { formatHeight } from './mapUnits'
import { formatDistance } from './mapView'

// The height profile of the Measure tool's path (Setting and Timeline ST8): under the map, a small chart of the land's height along the path, from its
// first point to the pointer. One series, so no legend: a 2px line in the accent over a faint wash, recessive axes, and a crosshair that finds the
// nearest sample (pointer or arrow keys) and reads its distance and height. The lowest and highest heights and the length are written under it too.

export interface ProfileSample { d: number; h: number }
const SAMPLES = 120

// The land's height at evenly spaced points along a path (in cells; `d` is the distance from its start, in cells).
export function profileOf(path: Array<[number, number]>, heightAt: (x: number, y: number) => number, n = SAMPLES): ProfileSample[] {
  if (path.length < 2) return []
  const lengths = [0]
  for (let i = 1; i < path.length; i += 1) lengths.push(lengths[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
  const total = lengths[lengths.length - 1]
  if (!(total > 0)) return []
  const out: ProfileSample[] = []
  let piece = 1
  for (let k = 0; k <= n; k += 1) {
    const d = (total * k) / n
    while (piece < path.length - 1 && lengths[piece] < d) piece += 1
    const a = path[piece - 1], b = path[piece]
    const span = lengths[piece] - lengths[piece - 1]
    const t = span > 0 ? (d - lengths[piece - 1]) / span : 0
    out.push({ d, h: heightAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) })
  }
  return out
}

// Round heights for the axis between the lowest and highest (three or four of them).
function ticksOf(lo: number, hi: number): number[] {
  const step = niceStep((hi - lo) / 3)
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 100) / 100)
  return out
}

const HEIGHT = 132
const M = { left: 52, right: 12, top: 10, bottom: 22 }

export function HeightProfile({ path, heightAt, cellSize, unit, units }: {
  path: Array<[number, number]>
  heightAt: (x: number, y: number) => number
  // The map's scale: a cell's size in `unit` (km, mi, m …), and its height units.
  cellSize: number
  unit: string
  units: MapUnits | undefined
}) {
  const box = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(480)
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const measure = () => { const w = Math.round(el.getBoundingClientRect().width); if (w > 0) setWidth(w) }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const samples = profileOf(path, heightAt)
  if (samples.length < 2) return null
  const heights = samples.map(s => s.h)
  const lowest = Math.min(...heights), highest = Math.max(...heights)
  const pad = highest - lowest < 1 ? 1 : (highest - lowest) * 0.08
  const lo = lowest - pad, hi = highest + pad
  const total = samples[samples.length - 1].d
  const plotW = Math.max(40, width - M.left - M.right), plotH = HEIGHT - M.top - M.bottom
  const xOf = (d: number) => M.left + (d / total) * plotW
  const yOf = (h: number) => M.top + (1 - (h - lo) / (hi - lo)) * plotH
  const line = samples.map((s, i) => `${i === 0 ? 'M' : 'L'}${xOf(s.d).toFixed(1)} ${yOf(s.h).toFixed(1)}`).join('')
  const area = `${line}L${xOf(total).toFixed(1)} ${M.top + plotH}L${M.left} ${M.top + plotH}Z`
  const dist = (cells: number) => formatDistance(cells * cellSize, unit)
  const ticks = ticksOf(lo, hi)
  const hovered = at !== null ? samples[Math.min(samples.length - 1, Math.max(0, at))] : null
  const summary = `Lowest ${formatHeight(lowest, units)} · highest ${formatHeight(highest, units)} · ${dist(total)} long`

  function pointTo(clientX: number) {
    const r = box.current?.getBoundingClientRect()
    if (!r) return
    const f = (clientX - r.left - M.left) / plotW
    setAt(Math.round(Math.min(1, Math.max(0, f)) * (samples.length - 1)))
  }
  function onKey(e: React.KeyboardEvent) {
    const n = samples.length - 1
    const by = e.shiftKey ? 10 : 1
    if (e.key === 'ArrowRight') { e.preventDefault(); setAt(a => Math.min(n, (a ?? -by) + by)) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); setAt(a => Math.max(0, (a ?? n + by) - by)) }
    else if (e.key === 'Home') { e.preventDefault(); setAt(0) }
    else if (e.key === 'End') { e.preventDefault(); setAt(n) }
    else if (e.key === 'Escape') setAt(null)
  }

  return (
    <figure className="mapProfile" aria-label="Height profile">
      <div className="mapProfilePlot" ref={box}>
        <svg
          width={width} height={HEIGHT} role="img" tabIndex={0}
          aria-label={`The land's height along the path. ${summary}.${hovered ? ` At ${dist(hovered.d)}: ${formatHeight(hovered.h, units)}.` : ''}`}
          onPointerMove={e => pointTo(e.clientX)} onPointerLeave={() => setAt(null)} onKeyDown={onKey} onBlur={() => setAt(null)}
        >
          {ticks.map(v => (
            <g key={v}>
              <line className="mapProfileGrid" x1={M.left} x2={M.left + plotW} y1={yOf(v)} y2={yOf(v)} />
              <text className="mapProfileTick" x={M.left - 6} y={yOf(v)} textAnchor="end" dominantBaseline="middle">{formatHeight(v, units)}</text>
            </g>
          ))}
          <line className="mapProfileAxis" x1={M.left} x2={M.left + plotW} y1={M.top + plotH} y2={M.top + plotH} />
          <text className="mapProfileTick" x={M.left} y={HEIGHT - 6} textAnchor="start">{dist(0)}</text>
          <text className="mapProfileTick" x={M.left + plotW} y={HEIGHT - 6} textAnchor="end">{dist(total)}</text>
          <path className="mapProfileArea" d={area} />
          <path className="mapProfileLine" d={line} />
          {hovered && (
            <g>
              <line className="mapProfileCross" x1={xOf(hovered.d)} x2={xOf(hovered.d)} y1={M.top} y2={M.top + plotH} />
              <circle className="mapProfileDot" cx={xOf(hovered.d)} cy={yOf(hovered.h)} r={4} />
            </g>
          )}
        </svg>
        {hovered && (
          <p className="mapProfileTip" role="status" style={{ left: Math.min(width - 150, Math.max(0, xOf(hovered.d) + 8)), top: M.top }}>
            {dist(hovered.d)} · <b>{formatHeight(hovered.h, units)}</b>
          </p>
        )}
      </div>
      <figcaption className="mapProfileNote">{summary}</figcaption>
    </figure>
  )
}
