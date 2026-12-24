import type { TimeMoment, TimeSystem } from '../../../../api/types'
import { choicesOf, positionOf, precisionIndex, sampleValues, startOf, type Values } from '../../../../lib/calendar'
import { plural } from '../TimeSystemEditor'

// The Timeline's lanes (Setting and Timeline ST10): one line of time for the whole project (base hours, lib/calendar.ts), drawn at a scale chosen level
// by level from a calendar's units (the millennia, centuries and decades of its largest unit, then each unit down to its precision), with each lane's
// ruler marking its own calendar's units at about that size. What is here is pure: the levels, the moment at a place on the line, and the ticks.

export interface ZoomLevel { id: string; label: string; unit: number; every: number; length: number }

const pos = (systems: TimeSystem[], s: TimeSystem, values: Values): number => positionOf(systems, { system: s.id, values })

// How long one of unit `i` is (base hours), about: measured at an ordinary moment of the calendar.
export function unitLength(systems: TimeSystem[], s: TimeSystem, i: number): number {
  const u = s.units[i]
  if (!u) return NaN
  const sample = sampleValues(s)
  const prefix: Values = {}
  for (let k = 0; k < i; k += 1) prefix[s.units[k].id] = sample[s.units[k].id]
  const first = i === 0 ? sample[u.id] ?? startOf(u) : startOf(u)
  const a = pos(systems, s, { ...prefix, [u.id]: first }), b = pos(systems, s, { ...prefix, [u.id]: first + 1 })
  return b - a
}

const MULTIPLES: Array<[number, string]> = [[1000, 'Millennia'], [100, 'Centuries'], [10, 'Decades']]

// The levels a calendar zooms through, the largest first.
export function zoomLevels(systems: TimeSystem[], s: TimeSystem): ZoomLevel[] {
  const out: ZoomLevel[] = []
  const top = s.units[0]
  if (!top) return out
  const yearly = /^years?$/i.test(top.label.trim())
  const topLength = unitLength(systems, s, 0)
  if (top.kind !== 'named') {
    for (const [k, name] of MULTIPLES) out.push({ id: `top${k}`, label: yearly ? name : `${k} ${plural(top.label)}`, unit: 0, every: k, length: topLength * k })
  }
  for (let i = 0; i <= precisionIndex(s); i += 1) {
    out.push({ id: s.units[i].id, label: plural(s.units[i].label || 'Unit'), unit: i, every: 1, length: unitLength(systems, s, i) })
  }
  return out.filter(l => Number.isFinite(l.length) && l.length > 0)
}

// The level of another calendar nearest in size to a length (so each lane's ruler marks about the same span).
export function levelNear(levels: ZoomLevel[], length: number): ZoomLevel | null {
  let best: ZoomLevel | null = null
  for (const l of levels) if (!best || Math.abs(Math.log(l.length / length)) < Math.abs(Math.log(best.length / length))) best = l
  return best
}

// The moment of a calendar at or before a place on the line, down to unit `depth` (null when the calendar cannot be placed).
export function momentAt(systems: TimeSystem[], s: TimeSystem, at: number, depth: number): Values | null {
  if (!s.units.length || !Number.isFinite(at)) return null
  const top = s.units[0]
  const len = unitLength(systems, s, 0)
  const origin = pos(systems, s, { [top.id]: startOf(top) })
  if (!Number.isFinite(origin) || !(len > 0)) return null
  // The largest unit: estimated from its length, then stepped to the one the place is in.
  let v = startOf(top) + Math.floor((at - origin) / len)
  for (let guard = 0; guard < 64 && pos(systems, s, { [top.id]: v }) > at; guard += 1) v -= 1
  for (let guard = 0; guard < 64 && pos(systems, s, { [top.id]: v + 1 }) <= at; guard += 1) v += 1
  const out: Values = { [top.id]: v }
  for (let i = 1; i <= Math.min(depth, s.units.length - 1); i += 1) {
    const u = s.units[i]
    const c = choicesOf(s, i, out)
    if (!c) break
    let lo = 'names' in c ? 0 : c.from, hi = 'names' in c ? c.names.length - 1 : c.to
    if (hi < lo) break
    // The last of them that starts at or before the place.
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2)
      if (pos(systems, s, { ...out, [u.id]: mid }) <= at) lo = mid
      else hi = mid - 1
    }
    out[u.id] = lo
  }
  return out
}

// The next one of unit `i` after a moment (the units above carried on when it runs past the last of them).
export function nextOf(s: TimeSystem, values: Values, i: number, step = 1): Values | null {
  const out: Values = {}
  for (let k = 0; k <= i; k += 1) out[s.units[k].id] = values[s.units[k].id]
  let k = i
  out[s.units[k].id] += step
  while (k > 0) {
    const c = choicesOf(s, k, out)
    const last = !c ? Infinity : 'names' in c ? c.names.length - 1 : c.to
    if (out[s.units[k].id] <= last) break
    out[s.units[k].id] = startOf(s.units[k])
    k -= 1
    out[s.units[k].id] += 1
  }
  return out
}

export interface Tick { at: number; values: Values; label: string; major: boolean }

// A unit's value as a ruler writes it: a name short, a number as it is; the largest unit "1884" for years, else "Age 3".
export function valueText(s: TimeSystem, i: number, v: number, short: boolean): string {
  const u = s.units[i]
  if (u.kind === 'named') { const n = u.names[v] ?? `${u.label} ${v + 1}`; return short ? n.slice(0, 3) : n }
  return i === 0 && !/^years?$/i.test(u.label.trim()) ? `${u.label} ${v}` : String(v)
}

// The ticks of a calendar's ruler between two places on the line, at a level (at most `max` of them). A tick where the unit above changes is major and
// says it too ("Oct" then "1885" under a month's ticks).
export function ticksOf(systems: TimeSystem[], s: TimeSystem, level: ZoomLevel, from: number, to: number, max = 400): Tick[] {
  const i = level.unit
  const start = momentAt(systems, s, from, i)
  if (!start) return []
  let v: Values | null = start
  if (level.every > 1) {
    const top = s.units[0].id
    v = { [top]: Math.floor(start[top] / level.every) * level.every }
  }
  const out: Tick[] = []
  let before: number | null = null
  for (let guard = 0; v && guard < max * 2 && out.length < max; guard += 1) {
    const at = pos(systems, s, v)
    if (!Number.isFinite(at) || at > to) break
    const above = i > 0 ? v[s.units[i - 1].id] : null
    const major = i === 0 ? v[s.units[0].id] % (level.every * 10) === 0 : above !== before
    if (at >= from) {
      const own = valueText(s, i, v[s.units[i].id], i > 0)
      out.push({ at, values: v, major, label: major && i > 0 ? `${own} ${valueText(s, i - 1, above!, true)}` : own })
    }
    before = above
    v = nextOf(s, v, i, level.every)
  }
  return out
}

// A moment's values cut to a unit (a moment made by dragging on the line, given down to the level shown, or the calendar's precision when finer).
export function momentOfPlace(systems: TimeSystem[], s: TimeSystem, at: number, level: ZoomLevel | null): TimeMoment | null {
  const depth = Math.min(precisionIndex(s), level ? level.unit : precisionIndex(s))
  const v = momentAt(systems, s, at, precisionIndex(s))
  if (!v) return null
  // Units below the level shown start at their first.
  for (let i = depth + 1; i <= precisionIndex(s); i += 1) v[s.units[i].id] = startOf(s.units[i])
  return { system: s.id, values: v }
}
