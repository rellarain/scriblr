import type { TimeLeap, TimeMoment, TimeSystem, TimeUnit } from '../api/types'

// Calendars (Setting and Timeline ST9; docs/requirements/setting-timeline-v1.md, Time systems). A system's units go from the largest to the smallest;
// each but the smallest holds so many of the next (`holds`; a named unit's names each their own number, `lengths`), and leap rules give a unit more
// in some of its instances (the Gregorian February a day every 4 years, not every 100, though every 400). A moment is one value per unit (a named
// unit's an index into its names). From these the engine counts how many of any unit lie between the epoch (the largest unit's 0) and a moment, so
// moments of one system are ordered, and, through each system's length in the project's base unit and its anchor to another system, moments of any
// two systems are compared. Weekdays are a cycle of names over a unit, counted from one known moment. A moment is written and read in the system's
// pattern: `{day}/{month:#}/{year}`, `{weekday}, {month} {day}, {year}`, `{hour:12} {hour:ampm}`.
//
// The count a leap rule goes by (`per`) is the unit's value with the values of the units above it in front of it, as digits of their `holds`
// (a year 1884 in millennia, centuries, decades and years is 1884), so the units above a leap-counted one are taken as even.

export type Values = Record<string, number>

const mod = (a: number, n: number) => ((a % n) + n) % n
const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b))
const lcm = (a: number, b: number) => (a / gcd(a, b)) * b
const MAX_PERIOD = 200_000

// The number a unit's count starts at (a named unit counts its names from 0).
export const startOf = (u: TimeUnit): number => (u.kind === 'named' ? 0 : u.start ?? 1)
const holdsOf = (u: TimeUnit): number => Math.max(1, u.holds ?? 1)

// The index of the smallest unit a moment is told apart by (the system's precision, or its smallest).
export function precisionIndex(s: TimeSystem): number {
  const i = s.precision ? s.units.findIndex(u => u.id === s.precision) : -1
  return i >= 0 ? i : s.units.length - 1
}
// The units a moment is given in, largest first, down to the precision.
export const unitsOf = (s: TimeSystem): TimeUnit[] => s.units.slice(0, precisionIndex(s) + 1)

function isLeap(rule: TimeLeap, n: number): boolean {
  if (mod(n, rule.every) !== 0) return false
  if (rule.skip && mod(n, rule.skip) === 0) return !!rule.keep && mod(n, rule.keep) === 0
  return true
}
const periodOf = (rule: TimeLeap): number => [rule.every, rule.skip, rule.keep].reduce<number>((p, x) => (x ? lcm(p, x) : p), 1)

// The value of a unit at index `i` of a context (values from the largest down), its start when the context has none.
const at = (s: TimeSystem, ctx: number[], i: number) => (i < ctx.length ? ctx[i] : startOf(s.units[i]))

// The count a leap rule goes by: the value of unit `p` with the values above it in front, as digits of their holds (see the notes above).
function ordinal(s: TimeSystem, ctx: number[], p: number): number {
  let n = at(s, ctx, 0)
  for (let j = 1; j <= p; j += 1) n = n * holdsOf(s.units[j - 1]) + (at(s, ctx, j) - startOf(s.units[j]))
  return n
}

interface Prepared {
  s: TimeSystem
  index: Map<string, number>
  rules: Array<{ rule: TimeLeap; unit: number; per: number; period: number }>
  memo: Map<string, number>
  tables: Map<number, { table: number[]; total: number; period: number }>
}
const PREPARED = new WeakMap<TimeSystem, Prepared>()
function prepare(s: TimeSystem): Prepared {
  let p = PREPARED.get(s)
  if (!p) {
    const index = new Map(s.units.map((u, i) => [u.id, i]))
    const rules = (s.leaps ?? []).flatMap(rule => {
      const unit = index.get(rule.unit), per = index.get(rule.per)
      return unit === undefined || per === undefined || per > unit ? [] : [{ rule, unit, per, period: periodOf(rule) }]
    })
    p = { s, index, rules, memo: new Map(), tables: new Map() }
    PREPARED.set(s, p)
  }
  return p
}

// How many of the next smaller unit an instance of unit `i` holds (its context: the values of the units 0..i).
export function countIn(s: TimeSystem, i: number, ctx: number[]): number {
  const P = prepare(s)
  const u = s.units[i], next = s.units[i + 1]
  if (!next) return 0
  if (next.kind === 'named') return Math.max(1, next.names.length)
  let n = u.kind === 'named' ? u.lengths?.[at(s, ctx, i)] ?? holdsOf(u) : holdsOf(u)
  for (const r of P.rules) {
    if (r.unit !== i) continue
    if (r.rule.name !== null && r.rule.name !== undefined && r.rule.name !== at(s, ctx, i)) continue
    if (isLeap(r.rule, ordinal(s, ctx, r.per))) n += r.rule.add
  }
  return Math.max(1, n)
}

// How many instances of unit `d` lie in an instance of unit `i` (i <= d).
function lenOf(P: Prepared, i: number, ctx: number[], d: number): number {
  if (i === d) return 1
  const s = P.s
  // What it depends on: its own name, the leap rules decided above it, and (for those decided below it) its count modulo their period.
  const u = s.units[i]
  let key = `${i}>${d}|${u.kind === 'named' ? at(s, ctx, i) : ''}|`
  for (const r of P.rules) {
    if (r.unit < i) continue
    key += r.per < i ? (isLeap(r.rule, ordinal(s, ctx, r.per)) ? '1' : '0') : `${mod(ordinal(s, ctx, i), r.period)}`
    key += ','
  }
  const hit = P.memo.get(key)
  if (hit !== undefined) return hit
  const n = countIn(s, i, ctx)
  const first = startOf(s.units[i + 1])
  let total = 0
  const child = ctx.slice(0, i + 1)
  for (let k = 0; k < n; k += 1) { child[i + 1] = first + k; total += lenOf(P, i + 1, child, d) }
  if (P.memo.size > 50_000) P.memo.clear()
  P.memo.set(key, total)
  return total
}

// The instances of unit `d` in the largest unit's values from 0 up to (not including) `v` (negative before 0).
function beforeTop(P: Prepared, v: number, d: number): number {
  const s = P.s
  if (v === 0) return 0
  const top = s.units[0]
  if (top.kind === 'named') {
    let t = 0
    for (let y = 0; y < v; y += 1) t += lenOf(P, 0, [y], d)
    return t
  }
  const period = P.rules.reduce((p, r) => lcm(p, r.period), 1)
  if (period > MAX_PERIOD) {
    // (Rules too far apart to tabulate: counted one by one, as far as it goes.)
    let t = 0
    const [a, b] = v > 0 ? [0, v] : [v, 0]
    for (let y = a; y < b; y += 1) t += lenOf(P, 0, [y], d)
    return v > 0 ? t : -t
  }
  let tab = P.tables.get(d)
  if (!tab) {
    const table = Array.from({ length: period }, (_, r) => lenOf(P, 0, [r], d))
    tab = { table, total: table.reduce((a, b) => a + b, 0), period }
    P.tables.set(d, tab)
  }
  const { table, total } = tab
  const prefix = (n: number) => { let t = 0; for (let r = 0; r < n; r += 1) t += table[r]; return t } // the first n of a period
  // The sum of the lengths of the values from a (inclusive) to b (exclusive), with a <= b.
  const span = (a: number, b: number) => {
    const fullA = Math.floor(a / period), fullB = Math.floor(b / period)
    return (fullB - fullA) * total - prefix(mod(a, period)) + prefix(mod(b, period))
  }
  return v > 0 ? span(0, v) : -span(v, 0)
}

// The instances of unit index `d` from the epoch to the moment `values` (down to `d`; units it has not got are their start).
export function countTo(s: TimeSystem, values: Values, d: number): number {
  const P = prepare(s)
  const ctx = s.units.slice(0, d + 1).map((u, i) => (typeof values[u.id] === 'number' ? values[u.id] : startOf(u)))
  let t = beforeTop(P, ctx[0], d)
  for (let i = 1; i <= d; i += 1) {
    const first = startOf(s.units[i])
    const parent = ctx.slice(0, i)
    // (A value far past what its unit can take is counted only so far.)
    for (let w = first; w < Math.min(ctx[i], first + 100_000); w += 1) { parent[i] = w; t += lenOf(P, i, parent, d) }
  }
  return t
}

// ---- comparing systems ----

// Where a moment is, in the project's base unit from the first system's epoch: its count of the smallest unit, times the system's length, moved by
// its anchor (following anchors to the system that has none). NaN when its system is gone or the anchors go round.
export function positionOf(systems: TimeSystem[], m: TimeMoment | null | undefined): number {
  if (!m) return NaN
  const s = systems.find(x => x.id === m.system)
  if (!s || s.units.length === 0) return NaN
  return countTo(s, m.values, s.units.length - 1) * (s.baseLength ?? 1) + offsetOf(systems, s, new Set())
}
function offsetOf(systems: TimeSystem[], s: TimeSystem, seen: Set<string>): number {
  const a = s.anchor
  if (!a || seen.has(s.id)) return seen.has(s.id) ? NaN : 0
  const other = systems.find(x => x.id === a.system)
  if (!other || other.id === s.id || other.units.length === 0) return 0
  seen.add(s.id)
  const there = countTo(other, a.equals, other.units.length - 1) * (other.baseLength ?? 1) + offsetOf(systems, other, seen)
  return there - countTo(s, a.at, s.units.length - 1) * (s.baseLength ?? 1)
}

// Two moments in order (any systems): earlier first; one that cannot be placed after any that can.
export function compareMoments(systems: TimeSystem[], a: TimeMoment | null | undefined, b: TimeMoment | null | undefined): number {
  const x = positionOf(systems, a), y = positionOf(systems, b)
  const nx = Number.isNaN(x), ny = Number.isNaN(y)
  if (nx || ny) return nx === ny ? 0 : nx ? 1 : -1
  return x === y ? 0 : x < y ? -1 : 1
}

// Whether a moment is given (some value in a system).
export const hasMoment = (m: TimeMoment | null | undefined): m is TimeMoment => !!m && Object.values(m.values ?? {}).some(v => typeof v === 'number')

// ---- the selector: what each unit can be ----

// The values unit `i` can take given the values above it: a named unit's names, or the numbers from its start (none for the largest unit: any).
export function choicesOf(s: TimeSystem, i: number, values: Values): { names: string[] } | { from: number; to: number } | null {
  const u = s.units[i]
  if (!u) return null
  if (u.kind === 'named') return { names: u.names }
  if (i === 0) return null
  const ctx = s.units.slice(0, i).map((x, k) => (typeof values[x.id] === 'number' ? values[x.id] : startOf(s.units[k])))
  const n = countIn(s, i - 1, ctx)
  return { from: startOf(u), to: startOf(u) + n - 1 }
}

// A moment's values kept inside what each unit can take (a day 31 in a month of 30 becomes 30), down to the precision; units past it dropped.
export function fitValues(s: TimeSystem, values: Values): Values {
  const out: Values = {}
  for (let i = 0; i <= precisionIndex(s); i += 1) {
    const u = s.units[i]
    const v = values[u.id]
    if (typeof v !== 'number') break
    const c = choicesOf(s, i, out)
    out[u.id] = !c ? v : 'names' in c ? Math.max(0, Math.min(c.names.length - 1, v)) : Math.max(c.from, Math.min(c.to, v))
  }
  return out
}
// Whether every unit down to the precision has a value.
export const isComplete = (s: TimeSystem, values: Values): boolean => unitsOf(s).every(u => typeof values[u.id] === 'number')

// ---- weekdays ----

// The weekday of a moment (its index in the cycle's names), when the system has a cycle and the moment reaches its unit.
export function weekdayOf(s: TimeSystem, values: Values): number | null {
  const c = s.cycle
  if (!c || c.names.length === 0) return null
  const d = s.units.findIndex(u => u.id === c.unit)
  if (d < 0 || !s.units.slice(0, d + 1).every(u => typeof values[u.id] === 'number')) return null
  return mod(countTo(s, values, d) - countTo(s, c.at, d) + c.index, c.names.length)
}

// ---- writing and reading a moment ----

const TOKEN = /\{([A-Za-z0-9_-]+)(?::([^}]*))?\}/g
const hour12 = (v: number) => (mod(v, 12) === 0 ? 12 : mod(v, 12))
const pad = (v: number, width: number) => (v < 0 ? `-${String(-v).padStart(width, '0')}` : String(v).padStart(width, '0'))
const abbr = (name: string) => name.slice(0, 3)

// The pattern a system writes its moments in: its own, or one made from its units (a calendar of years, months and days as "October 12, 1884",
// with its weekday in front and its time of day after when it reaches them; anything else each unit in order, "Week 3, Day 2").
export function patternOf(s: TimeSystem): string {
  if (s.pattern && s.pattern.trim()) return s.pattern
  const units = unitsOf(s)
  const ids = units.map(u => u.id)
  const weekday = s.cycle && ids.includes(s.cycle.unit) ? '{weekday}, ' : ''
  if (ids[0] === 'year' && ids[1] === 'month' && s.units[1]?.kind === 'named') {
    let p = ids.includes('day') ? `${weekday}{month} {day}, {year}` : ids.includes('month') ? '{month} {year}' : '{year}'
    if (ids.includes('hour')) p += ids.includes('minute') ? ' · {hour:12}:{minute:00} {hour:ampm}' : ' · {hour:12} {hour:ampm}'
    return p
  }
  return weekday + units.map(u => (u.kind === 'named' ? `{${u.id}}` : `${u.label} {${u.id}}`)).join(', ')
}

// A moment written in its system's pattern. Units the moment has not got are left out with what is around them.
export function formatValues(s: TimeSystem, values: Values, pattern = patternOf(s)): string {
  const byId = new Map(s.units.map(u => [u.id, u]))
  // A unit the moment has not got is left out with the piece after it (so "October 1884" stays clean when the day is missing); the piece before a
  // written unit is kept.
  let out = ''
  let pending = ''
  let wrote = false
  let last = 0
  let lastOk = true
  for (const m of pattern.matchAll(TOKEN)) {
    const literal = pattern.slice(last, m.index)
    if (lastOk || !wrote) pending = wrote ? literal : pending + literal
    const [, id, opt = ''] = m
    let text: string | null = null
    if (id === 'weekday') {
      const w = weekdayOf(s, values)
      text = w === null ? null : opt === 'abbr' ? abbr(s.cycle!.names[w]) : s.cycle!.names[w]
    } else {
      const u = byId.get(id)
      const v = u ? values[id] : undefined
      if (u && typeof v === 'number') {
        if (opt === 'ampm') text = mod(v, 24) < 12 ? 'AM' : 'PM'
        else if (opt === '12h' || opt === '12') text = String(hour12(v))
        else if (u.kind === 'named' && opt !== '#') text = opt === 'abbr' ? abbr(u.names[v] ?? '') : u.names[v] ?? `${u.label} ${v + 1}`
        else if (u.kind === 'named') text = String(v + 1)
        else text = /^0+$/.test(opt) ? pad(v, opt.length) : String(v)
      }
    }
    if (text !== null) {
      out += (wrote ? pending : pending.replace(/^[\s,·/-]+/, '')) + text
      wrote = true
      pending = ''
    } else if (!wrote) {
      pending = ''
    }
    lastOk = text !== null
    last = m.index! + m[0].length
  }
  if (lastOk && wrote) out += pattern.slice(last)
  return out.replace(/\s{2,}/g, ' ').replace(/^[\s,·/-]+|[\s,·/-]+$/g, '').trim()
}

// A moment as text (its system's name when there are several, or when the system is gone).
export function formatMoment(systems: TimeSystem[], m: TimeMoment | null | undefined): string {
  if (!hasMoment(m)) return ''
  const s = systems.find(x => x.id === m.system)
  if (!s) return 'A time in a calendar that is gone'
  return formatValues(s, m.values)
}

const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// A moment typed in the system's pattern, read: its values, or what is wrong with it. The weekday can be left out.
export function parseValues(s: TimeSystem, text: string, pattern = patternOf(s)): { values: Values } | { problem: string } {
  const first = parseIn(s, text, pattern)
  if ('values' in first || !pattern.includes('{weekday')) return first
  const without = pattern.replace(/\{weekday(:[^}]*)?\}[\s,]*/g, '')
  const second = parseIn(s, text, without)
  return 'values' in second || !second.problem.startsWith('Write it as') ? second : first
}

function parseIn(s: TimeSystem, text: string, pattern: string): { values: Values } | { problem: string } {
  const byId = new Map(s.units.map(u => [u.id, u]))
  const reads: Array<(t: string, out: Values, ampm: { pm?: boolean }) => string | null> = []
  let re = ''
  let last = 0
  const tokens = [...pattern.matchAll(TOKEN)]
  tokens.forEach((m, k) => {
    const literal = pattern.slice(last, m.index)
    re += literal.split(/\s+/).map(escape).join('\\s+').replace(/(,|·|\/|-|:)/g, '\\s*$1\\s*')
    const [, id, opt = ''] = m
    const glued = k > 0 && tokens[k - 1].index! + tokens[k - 1][0].length === m.index
    const u = byId.get(id)
    if (id === 'weekday') {
      const names = s.cycle?.names ?? []
      re += `(${[...names, ...names.map(abbr)].map(escape).join('|') || '[A-Za-z]+'})`
      reads.push(() => null)
    } else if (u && opt === 'ampm') {
      re += '(AM|PM|am|pm|a\\.m\\.|p\\.m\\.)'
      reads.push((t, _out, ap) => { ap.pm = /^p/i.test(t); return null })
    } else if (u && u.kind === 'named' && opt !== '#') {
      const names = u.names
      re += `(${[...names, ...names.map(abbr)].sort((a, b) => b.length - a.length).map(escape).join('|')})`
      reads.push((t, out) => {
        const i = names.findIndex(n => n.toLowerCase() === t.toLowerCase())
        const j = i >= 0 ? i : names.findIndex(n => abbr(n).toLowerCase() === t.toLowerCase())
        if (j < 0) return `"${t}" is no ${u.label.toLowerCase()}`
        out[u.id] = j
        return null
      })
    } else if (u) {
      // A number glued to the one before it (a year in millennia, centuries, decades and years: 1990) takes as many digits as its largest value.
      const c = choicesOf(s, s.units.indexOf(u), {})
      const width = c && 'to' in c ? String(Math.max(Math.abs(c.to), 1)).length : 0
      re += glued && width ? `(\\d{${width}})` : '(-?\\d+)'
      reads.push((t, out) => {
        const v = parseInt(t, 10)
        out[u.id] = u.kind === 'named' ? v - 1 : v
        return null
      })
    } else {
      re += '(.*?)'
      reads.push(() => null)
    }
    last = m.index! + m[0].length
  })
  re += pattern.slice(last).split(/\s+/).map(escape).join('\\s+')
  const m = new RegExp(`^\\s*${re}\\s*$`, 'i').exec(text)
  if (!m) return { problem: `Write it as ${formatValues(s, sampleValues(s), pattern)}` }
  const out: Values = {}
  const ap: { pm?: boolean } = {}
  for (let k = 0; k < reads.length; k += 1) {
    const problem = reads[k](m[k + 1] ?? '', out, ap)
    if (problem) return { problem }
  }
  // A 12-hour clock: the hour with AM or PM.
  const hourTok = tokens.find(t => t[2] === '12h' || t[2] === '12')
  if (hourTok && typeof out[hourTok[1]] === 'number' && ap.pm !== undefined) out[hourTok[1]] = mod(out[hourTok[1]], 12) + (ap.pm ? 12 : 0)
  // Every value inside what its unit can take.
  for (let i = 0; i < s.units.length; i += 1) {
    const u = s.units[i]
    if (typeof out[u.id] !== 'number') continue
    const c = choicesOf(s, i, out)
    if (c && 'names' in c && (out[u.id] < 0 || out[u.id] >= c.names.length)) return { problem: `There is no ${u.label.toLowerCase()} ${out[u.id] + 1}` }
    if (c && 'from' in c && (out[u.id] < c.from || out[u.id] > c.to)) return { problem: `${u.label} goes from ${c.from} to ${c.to} there` }
  }
  if (!isComplete(s, out)) return { problem: `Give it down to the ${unitsOf(s).slice(-1)[0]?.label.toLowerCase() ?? 'last unit'}` }
  return { values: fitValues(s, out) }
}

// A moment to show how a system's moments read: the start of each unit, a little way in.
export function sampleValues(s: TimeSystem): Values {
  const out: Values = {}
  for (let i = 0; i < s.units.length; i += 1) {
    const u = s.units[i]
    const c = choicesOf(s, i, out)
    out[u.id] = !c ? (u.id === 'year' ? 1884 : 12) : 'names' in c ? Math.min(9, c.names.length - 1) : Math.min(c.to, c.from + (i === s.units.length - 1 ? 0 : 11))
  }
  return out
}
