import type { FoldCause, ModelContent, ModelFoldEdit, ModelGarment, ModelPoint } from '../../../../../api/types'
import { rampShadow } from './colour'
import { reflectList } from './geometry'
import { poseOf } from './pivots'
import type { Solved } from './rig'
import { STANDARD_RAMP } from './standardColours'

// Folds (slice 9f-5): the creases a garment shows, placed automatically from the garment as it is drawn now (posed, turned, hanging), by cause: where a joint bends
// (zigzags in the crook, a half-lock past 100°, spirals down the limb past 40°), where cloth hangs (pipe folds rising from a hem), where it is pulled tight (lines from a
// button, more the tighter the fit) and where it is gathered (under a belt, stacked at a trouser hem, above a cuff). Each fold has an id (its cause, its shape, what made
// it, its number), so the admin's changes stay with it: a kept fold holds its line while the pose stays near the one it was kept in, a moved one keeps its offset on the
// cloth, a deleted one stays out. They are placed again at each angle. Pure.

type V = [number, number]
// what kind of line a fold is, and where it comes from (for its name in the list)
export type FoldKind = 'zigzag' | 'halfLock' | 'spiral' | 'pipe' | 'tension' | 'gather' | 'inert'
export const FOLD_KIND_NAMES: Record<FoldKind, string> = { zigzag: 'Zigzag', halfLock: 'Half-lock', spiral: 'Spiral', pipe: 'Pipe', tension: 'Tension', gather: 'Gather', inert: 'Inert' }
export interface Fold {
  id: string
  cause: FoldCause
  kind: FoldKind
  where: string
  shape: string
  // the line, in canvas space, and its path
  pts: V[]
  d: string
  // stroke width (canvas units) and how strongly it shows
  w: number
  alpha: number
  colour: string
  kept: boolean
  moved: boolean
}

const r2 = (v: number) => Math.round(v * 100) / 100
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1]]
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1]]
const mulV = (a: V, k: number): V => [a[0] * k, a[1] * k]
const len = (a: V) => Math.hypot(a[0], a[1])
const unit = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l] }
const perp = (a: V): V => [-a[1], a[0]]
const turn = (a: V, deg: number): V => { const t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t); return [a[0] * c - a[1] * s, a[0] * s + a[1] * c] }
const centroid = (ps: V[]): V => (ps.length ? mulV(ps.reduce((s, p) => add(s, p), [0, 0] as V), 1 / ps.length) : [0, 0])
// A fold's path: a soft curve through its points.
export function foldPath(pts: V[]): string {
  if (pts.length < 2) return ''
  if (pts.length === 2) return `M${r2(pts[0][0])} ${r2(pts[0][1])}L${r2(pts[1][0])} ${r2(pts[1][1])}`
  let d = `M${r2(pts[0][0])} ${r2(pts[0][1])}`
  for (let k = 1; k + 1 < pts.length; k += 2) d += `Q${r2(pts[k][0])} ${r2(pts[k][1])} ${r2(pts[k + 1][0])} ${r2(pts[k + 1][1])}`
  if (pts.length % 2 === 0) d += `L${r2(pts[pts.length - 1][0])} ${r2(pts[pts.length - 1][1])}`
  return d
}
// A bowed line from a to b (its middle pushed `bow` of its length to one side).
const bowed = (a: V, b: V, bow: number): V[] => { const m = mulV(add(a, b), 0.5); return [a, add(m, mulV(perp(unit(sub(b, a))), bow * len(sub(b, a)))), b] }

// The scale of a matrix (the square root of the area it scales by).
const scaleOf = (m: readonly number[]) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1

interface Part { shape: string; role: string; rest: ModelPoint[]; at: V[] }

// The folds of every garment drawn, by shape; `fillOf` is the colour each shape is painted (its folds are a shade of it).
export function garmentFolds(c: ModelContent, solved: Solved, fillOf: (shapeId: string) => string | undefined, opts: { auto?: boolean } = {}): Map<string, Fold[]> {
  const out = new Map<string, Fold[]>()
  const garments = c.objects.filter(o => o.garment?.folds)
  if (!garments.length) return out
  const shapes = new Map(c.shapes.map(s => [s.id, s]))
  const axis = c.axis ?? 100
  const U = (c.guide?.head ?? 56) * scaleOf(solved.global)
  const pose = poseOf(c)
  // a belt that is shown
  const belt = c.objects.find(o => o.garment?.part === 'waist' && o.garment.parts.some(p => p.role === 'band' && solved.shapes[p.shape]?.visible))
  const beltBand = belt?.garment?.parts.find(p => p.role === 'band' && !shapes.get(p.shape)?.mirrorOf)
  const beltAt = beltBand ? solved.shapes[beltBand.shape]?.at : undefined
  for (const o of garments) {
    const g = o.garment!
    const parts: Part[] = []
    for (const p of g.parts) {
      const s = shapes.get(p.shape), r = solved.shapes[p.shape]
      if (!s || !r?.visible || !r.at) continue
      const orig = s.mirrorOf ? shapes.get(s.mirrorOf) : s
      if (!orig) continue
      const rest = s.mirrorOf ? reflectList(orig.pts, axis) : orig.pts
      if (rest.length !== r.at.length) continue
      parts.push({ shape: p.shape, role: p.role, rest, at: r.at })
    }
    const auto = placeFolds(c, g, parts, U, pose, beltAt)
    const edits = new Map((g.edits ?? []).map(e => [e.id, e]))
    for (const f of auto) {
      const e = opts.auto ? undefined : edits.get(f.id)
      if (e?.deleted) continue
      const fill = fillOf(f.shape) ?? '#888888'
      let pts = f.pts, kept = false, moved = false
      if (e?.keep && e.pts && e.pts.length >= 2) {
        // held while the pose stays near the one it was kept in: while the fold placed now lies near the kept line
        const near = len(sub(centroid(e.pts as V[]), centroid(f.pts))) < 0.5 * U
        if (near) { pts = e.pts.map(p => [p[0], p[1]] as V); kept = true }
      }
      if (!kept && (e?.dx || e?.dy)) { pts = pts.map(p => [p[0] + (e!.dx ?? 0), p[1] + (e!.dy ?? 0)] as V); moved = true }
      const fold: Fold = { ...f, pts, d: foldPath(pts), colour: rampShadow(fill, STANDARD_RAMP, 1.5), w: r2(U * (0.012 + (0.02 * g.depth) / 100)), alpha: r2(0.3 + (0.6 * g.depth) / 100), kept, moved }
      out.set(f.shape, [...(out.get(f.shape) ?? []), fold])
    }
  }
  return out
}

type Auto = Pick<Fold, 'id' | 'cause' | 'kind' | 'where' | 'shape' | 'pts'>

function placeFolds(c: ModelContent, g: ModelGarment, parts: Part[], U: number, pose: ReturnType<typeof poseOf>, beltAt: V[] | undefined): Auto[] {
  const folds: Auto[] = []
  const on = (cause: FoldCause) => g.causes.includes(cause)
  const push = (cause: FoldCause, shape: string, key: string, where: string, list: Array<{ kind: FoldKind; pts: V[] }>) => list.forEach((f, k) => folds.push({ id: `${cause}:${shape}:${key}:${k}`.slice(0, 80), cause, kind: f.kind, where, shape, pts: f.pts }))

  // bends at the elbows and the knees
  if (on('bend')) {
    for (const j of pose.joints.values()) {
      if (j.kind !== 'elbow' && j.kind !== 'knee') continue
      const bend = Math.abs(j.turn)
      if (bend < 12) continue
      for (const p of parts) {
        if ((j.kind === 'elbow' && p.role !== 'sleeve') || (j.kind === 'knee' && p.role !== 'leg')) continue
        // the joint is on this piece (at rest)
        const near = p.rest.map((q, i) => ({ i, d: Math.hypot(q.x - j.at[0], q.y - j.at[1]) })).sort((a, b) => a.d - b.d)
        if (!near.length || near[0].d > 0.6 * U) continue
        const close = near.filter(n => n.d < 0.32 * U).map(n => n.i)
        const upper = p.rest.map((q, i) => (q.y < j.at[1] - 0.45 * U ? i : -1)).filter(i => i >= 0)
        const lower = p.rest.map((q, i) => (q.y > j.at[1] + 0.45 * U ? i : -1)).filter(i => i >= 0)
        if (close.length < 2 || !upper.length || !lower.length) continue
        const B = centroid(close.map(i => p.at[i])), A = centroid(upper.map(i => p.at[i])), C = centroid(lower.map(i => p.at[i]))
        const crook = unit(add(unit(sub(A, B)), unit(sub(C, B))))
        const inner = close.map(i => p.at[i]).reduce((b, q) => ((q[0] - B[0]) * crook[0] + (q[1] - B[1]) * crook[1] > (b[0] - B[0]) * crook[0] + (b[1] - B[1]) * crook[1] ? q : b))
        const r = Math.max(0.05 * U, len(sub(inner, B)))
        const across = perp(crook)
        const n = Math.min(5, 2 + Math.floor(bend / 30))
        const lines: Array<{ kind: FoldKind; pts: V[] }> = []
        for (let k = 0; k < n; k++) {
          const t = (k - (n - 1) / 2) / Math.max(1, n - 1)
          const start = add(inner, mulV(across, t * 1.3 * r))
          const dir = turn(mulV(crook, -1), k % 2 ? 24 : -24)
          lines.push({ kind: 'zigzag', pts: bowed(start, add(start, mulV(dir, r * (0.85 - 0.3 * Math.abs(t)))), k % 2 ? 0.12 : -0.12) })
        }
        // a half-lock: the crook folds over on itself
        if (bend >= 100) lines.push({ kind: 'halfLock', pts: bowed(add(inner, mulV(crook, -0.1 * r)), add(inner, mulV(crook, -1.7 * r)), 0.18) })
        // spirals round the lower part of the limb
        if (bend > 40) {
          const down = sub(C, B)
          for (const s of [0.3, 0.5]) lines.push({ kind: 'spiral', pts: bowed(add(add(B, mulV(down, s)), mulV(across, 0.6 * r)), add(add(B, mulV(down, s + 0.18)), mulV(across, -0.5 * r)), 0.1) })
        }
        push('bend', p.shape, j.id, `the ${j.twin ? 'right' : 'left'} ${j.kind}`, lines)
      }
    }
  }
  // hanging: pipe folds rising from a hem that hangs
  if (on('hang')) {
    const spacing = ((4 + g.stiffness * 0.14) * U) / 56
    for (const p of parts) {
      const hem = p.rest.map((q, i) => ((q.w ?? 0) >= 0.75 ? i : -1)).filter(i => i >= 0)
      const top = p.rest.map((q, i) => (!q.w ? i : -1)).filter(i => i >= 0)
      if (hem.length < 2 || !top.length) continue
      const T = centroid(top.map(i => p.at[i]))
      const lines: Array<{ kind: FoldKind; pts: V[] }> = []
      for (let a = 0; a < hem.length && lines.length < 14; a++) {
        const i = hem[a], j = (i + 1) % p.rest.length
        if (!hem.includes(j)) continue
        const P = p.at[i], Q = p.at[j], seg = len(sub(Q, P))
        const steps = Math.floor(seg / spacing)
        for (let s = 1; s <= steps && lines.length < 14; s++) {
          const H = add(P, mulV(sub(Q, P), s / (steps + 1)))
          const up = sub(T, H)
          lines.push({ kind: 'pipe', pts: bowed(H, add(H, mulV(up, s % 2 ? 0.34 : 0.22)), s % 2 ? 0.05 : -0.05) })
        }
      }
      push('hang', p.shape, 'hem', 'the hem', lines)
    }
  }
  // pulled tight: lines from the button, more the tighter the fit
  if (on('pull')) {
    const count = g.fit === 'tight' ? 4 : g.fit === 'fitted' ? 3 : g.fit === 'regular' ? 2 : 0
    const button = parts.find(p => p.role === 'button1')
    const body = parts.find(p => p.role === 'body')
    if (count && button && body) {
      const B = centroid(button.at), reach = 0.3 * U * (g.fit === 'tight' ? 1.25 : 1)
      const dirs: V[] = [[-1, -0.55], [1, -0.55], [-1, 0.45], [1, 0.45]].slice(0, count) as V[]
      push('pull', body.shape, 'button', 'the button', dirs.map((d, k) => { const u = unit(d), s = add(B, mulV(u, 0.07 * U)); return { kind: 'tension' as const, pts: bowed(s, add(s, mulV(u, reach)), k % 2 ? 0.08 : -0.08) } }))
    }
  }
  // gathered: under a belt, stacked at a long trouser hem, above a cuff
  if (on('gather')) {
    if (beltAt && beltAt.length && (g.part === 'bottom' || g.part === 'full')) {
      const below = Math.max(...beltAt.map(q => q[1]))
      const xs = beltAt.map(q => q[0]), x0 = Math.min(...xs), x1 = Math.max(...xs)
      for (const p of parts.filter(q => q.role === 'seat' || q.role === 'skirt')) {
        const lines: Array<{ kind: FoldKind; pts: V[] }> = []
        const n = 6
        for (let k = 0; k < n; k++) { const x = x0 + ((x1 - x0) * (k + 0.5)) / n; lines.push({ kind: 'gather', pts: bowed([x, below + 0.01 * U], [x + (k % 2 ? 0.02 : -0.02) * U, below + 0.16 * U], 0.1) }) }
        push('gather', p.shape, 'belt', 'under the belt', lines)
      }
    }
    for (const p of parts.filter(q => q.role === 'leg')) {
      const ys = p.at.map(q => q[1]), bottom = Math.max(...ys)
      const floor = c.guide?.lines.find(l => l.name === 'Soles')?.y
      // only a leg that reaches near the feet stacks at its hem
      const restBottom = Math.max(...p.rest.map(q => q.y))
      if (floor === undefined || restBottom < floor - 0.6 * (c.guide?.head ?? 56)) continue
      const low = p.at.filter(q => q[1] > bottom - 0.06 * U), lx = low.map(q => q[0])
      if (low.length < 2) continue
      const a = Math.min(...lx), b = Math.max(...lx)
      push('gather', p.shape, 'hem', 'the trouser hem', [0.16, 0.3].map(dy => ({ kind: 'inert' as const, pts: bowed([a + 0.15 * (b - a), bottom - dy * U], [b - 0.15 * (b - a), bottom - dy * U], -0.12) })))
    }
    for (const cuff of parts.filter(q => q.role === 'cuffs')) {
      const sleeve = parts.find(q => q.role === 'sleeve' && (shapesSide(c, q.shape) === shapesSide(c, cuff.shape)))
      if (!sleeve) continue
      const C = centroid(cuff.at), S = centroid(sleeve.at), up = unit(sub(S, C)), across = perp(up)
      const w = Math.max(...cuff.at.map(q => Math.abs((q[0] - C[0]) * across[0] + (q[1] - C[1]) * across[1])))
      push('gather', sleeve.shape, 'cuff', 'the cuffs', [0.2, 0.32].map(t => { const m = add(C, mulV(up, t * U)); return { kind: 'inert' as const, pts: bowed(add(m, mulV(across, -0.6 * w)), add(m, mulV(across, 0.6 * w)), 0.12) } }))
    }
  }
  return folds
}

// Which side a shape is on: a twin's or an original's.
const shapesSide = (c: ModelContent, id: string): 'twin' | 'original' => (c.shapes.find(s => s.id === id)?.mirrorOf ? 'twin' : 'original')

// ---- the list in the Folds section ----

export type FoldStatus = 'auto' | 'kept' | 'moved' | 'deleted'
export interface FoldRow { id: string; cause: FoldCause; name: string; where: string; status: FoldStatus }
// The folds of a garment as it is drawn now, each named (its kind and number) with what has been done to it; the deleted ones too, so they can be brought back.
export function foldRows(c: ModelContent, solved: Solved, objectId: string): FoldRow[] {
  const o = c.objects.find(x => x.id === objectId)
  if (!o?.garment?.folds) return []
  const only: ModelContent = { ...c, objects: c.objects.map(x => (x.id === objectId || !x.garment ? x : { ...x, garment: { ...x.garment, folds: false } })) }
  const auto = [...garmentFolds(only, solved, () => undefined, { auto: true }).values()].flat()
  const now = new Map([...garmentFolds(only, solved, () => undefined).values()].flat().map(f => [f.id, f]))
  const edits = new Map((o.garment.edits ?? []).map(e => [e.id, e]))
  const count = new Map<FoldKind, number>()
  return auto.map(f => {
    const n = (count.get(f.kind) ?? 0) + 1
    count.set(f.kind, n)
    const shown = now.get(f.id), e = edits.get(f.id)
    const status: FoldStatus = e?.deleted ? 'deleted' : shown?.kept ? 'kept' : shown?.moved ? 'moved' : 'auto'
    return { id: f.id, cause: f.cause, name: `${FOLD_KIND_NAMES[f.kind]} ${n}`, where: f.where, status }
  })
}
// The fold as it is drawn now (its line with the admin's changes), or null.
export function foldNow(c: ModelContent, solved: Solved, id: string): Fold | null {
  for (const list of garmentFolds(c, solved, () => undefined).values()) { const f = list.find(x => x.id === id); if (f) return f }
  return null
}

// ---- the admin's changes ----

export const MAX_EDITS = 64
const withEdit = (g: ModelGarment, id: string, change: (e: ModelFoldEdit) => ModelFoldEdit | null): ModelGarment => {
  const old = (g.edits ?? []).find(e => e.id === id) ?? { id }
  const next = change(old)
  const rest = (g.edits ?? []).filter(e => e.id !== id)
  return { ...g, edits: (next ? [...rest, next] : rest).slice(-MAX_EDITS) }
}
const roundPts = (pts: V[]): Array<[number, number]> => pts.slice(0, 16).map(p => [r2(p[0]), r2(p[1])])
// Keep a fold as it is drawn now (its line held while the pose stays near).
export const keepFold = (g: ModelGarment, f: Pick<Fold, 'id' | 'pts'>): ModelGarment => withEdit(g, f.id, e => ({ id: e.id, keep: true, pts: roundPts(f.pts) }))
// Move a fold by an offset on the cloth (added to any move it has).
export const moveFold = (g: ModelGarment, id: string, dx: number, dy: number): ModelGarment =>
  withEdit(g, id, e => ({ id: e.id, dx: r2(Math.max(-500, Math.min(500, (e.dx ?? 0) + dx))), dy: r2(Math.max(-500, Math.min(500, (e.dy ?? 0) + dy))) }))
// Leave a fold out.
export const deleteFold = (g: ModelGarment, id: string): ModelGarment => withEdit(g, id, e => ({ id: e.id, deleted: true }))
// Bring back a fold that was left out (or undo a keep or a move).
export const restoreFold = (g: ModelGarment, id: string): ModelGarment => withEdit(g, id, () => null)
// Every fold automatic again.
export const automaticFolds = (g: ModelGarment): ModelGarment => ({ ...g, edits: [] })
export const foldCauseOf = (id: string): FoldCause | null => { const k = id.split(':')[0]; return k === 'bend' || k === 'hang' || k === 'pull' || k === 'gather' ? k : null }
