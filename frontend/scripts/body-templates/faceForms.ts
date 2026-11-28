import type { ModelAxis, ModelContent, ModelForm, ModelLook, ModelPoint, ModelShape } from '../../src/api/types'
import { formMorphKey } from '../../src/assets/Interfaces/admin/characters/engine/forms'

// Slice 9f-3: the starter forms of every body template, as blend axes (their moves are keys on the template's own shapes, so they follow the body sliders and turn with
// the head), read off each template's own face: the eyes (Almond, the template's own, Round, Hooded, Monolid), the eyebrows (Natural, Fine, Heavy), the nose (Straight,
// Button, Aquiline, which shows at the side too) and the mouth (Natural, Thin, Full, Wide, Bow). And the hairstyles, as a body part: one Hair object hung from the head,
// a back layer behind the head and a front layer over the face, its styles (Crop, Bob, Long, Curls) a swap axis whose forms own their locks.

type V = [number, number]
type Moves = V[]
const r2 = (v: number) => Math.round(v * 100) / 100
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const boxOf = (pts: ModelPoint[]) => {
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y)
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (Math.min(...ys) + Math.max(...ys)) / 2 }
}

// A form of an axis: its name, and for each shape how each point moves (from the point and the shape's box); a look for some shapes.
interface FormSpec { id: string; name: string; moves: Record<string, (p: ModelPoint, s: ModelShape) => V>; side?: Record<string, (p: ModelPoint, s: ModelShape, forward: number) => V>; looks?: ModelLook[] }
interface AxisSpec { object: string; id: string; name: string; base: string; forms: FormSpec[] }

function axisOn(c: ModelContent, spec: AxisSpec): ModelContent {
  const o = c.objects.find(x => x.id === spec.object)
  if (!o) return c
  const byId = new Map(c.shapes.map(s => [s.id, s]))
  const keys = new Map<string, Record<string, Moves>>()
  const head = byId.get('head')
  for (const f of spec.forms) {
    const k = formMorphKey(spec.object, spec.id, f.id)
    for (const [sid, move] of Object.entries(f.moves)) {
      const s = byId.get(sid)
      if (!s || !o.shapes.includes(sid)) continue
      const m = s.pts.map(p => move(p, s)).map(([dx, dy]): V => [r2(dx), r2(dy)])
      if (m.every(([dx, dy]) => Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01)) continue
      const own = keys.get(sid) ?? {}
      own[k] = m
      // the moves at the side: each angle the shape is drawn at, forward being the way the face looks there
      for (const a of s.turn?.angles ?? []) {
        const side = f.side?.[sid]
        if (!side || a.pts.length !== s.pts.length || a.tilt !== 0) continue
        const there = head?.turn?.angles.find(x => x.at === a.at && x.tilt === 0)
        const mid = (list: ModelPoint[]) => list.reduce((t, p) => t + p.x, 0) / Math.max(1, list.length)
        const forward = there ? Math.sign(mid(a.pts) - mid(there.pts)) || 1 : 1
        own[`${k}.a${a.at}`] = a.pts.map((p, i) => { const [dx, dy] = side({ ...s.pts[i], x: p.x, y: p.y }, { ...s, pts: a.pts }, forward); return [r2(dx), r2(dy)] as V })
      }
      keys.set(sid, own)
    }
  }
  const options: ModelForm[] = [{ id: spec.base, name: spec.forms.length ? baseName(spec) : 'Base', ovr: [] }, ...spec.forms.map(f => ({ id: f.id, name: f.name, ovr: [], looks: f.looks ?? [] }))]
  const axis: ModelAxis = { id: spec.id, name: spec.name, kind: 'blend', initial: spec.base, roll: 100, options }
  return {
    ...c,
    shapes: c.shapes.map(s => (keys.has(s.id) ? { ...s, morphs: { ...(s.morphs ?? {}), ...keys.get(s.id) } } : s)),
    objects: c.objects.map(x => (x.id === spec.object ? { ...x, axes: [...(x.axes ?? []).filter(a => a.id !== spec.id), axis] } : x)),
  }
}
const BASE_NAMES: Record<string, string> = { almond: 'Almond', natural: 'Natural', straight: 'Straight', natmouth: 'Natural' }
const baseName = (spec: AxisSpec) => BASE_NAMES[spec.base] ?? 'Base'

export function withFaceForms(given: ModelContent): ModelContent {
  const byId = new Map(given.shapes.map(s => [s.id, s]))
  const need = (id: string) => byId.get(id)
  const sclera = need('scleraL'), lid = need('lidupL'), low = need('lidlowL'), brow = need('browL'), upper = need('lipUc'), lower = need('lipLc')
  if (!sclera || !lid || !low || !brow || !upper || !lower) return given
  const eye = boxOf(sclera.pts), h = eye.y1 - eye.y0
  // across the eye from its inner corner (by the nose) to its outer one
  const outer = (p: ModelPoint) => clamp01((p.x - eye.x0) / ((eye.x1 - eye.x0) || 1))
  const lidBox = boxOf(lid.pts), lowBox = boxOf(low.pts)
  // down the upper lid, from the crease (0) to the lashes (1); up the lower lid from its foot (0) to the lashes (1)
  const down = (p: ModelPoint) => clamp01((p.y - lidBox.y0) / ((lidBox.y1 - lidBox.y0) || 1))
  const up = (p: ModelPoint) => clamp01((lowBox.y1 - p.y) / ((lowBox.y1 - lowBox.y0) || 1))
  const open = (k: number) => ({
    scleraL: (p: ModelPoint): V => [-(p.x - eye.cx) * 0.06 * k, (p.y - eye.cy) * 0.6 * k],
    tearductL: (p: ModelPoint): V => [0, (p.y - eye.cy) * 0.6 * k],
    lidupL: (p: ModelPoint): V => [-(p.x - eye.cx) * 0.06 * k, -0.3 * h * k * (0.35 + 0.65 * down(p))],
    lidlowL: (p: ModelPoint): V => [-(p.x - eye.cx) * 0.06 * k, 0.3 * h * k * up(p)],
    irisL: (p: ModelPoint): V => [0, -0.04 * h * k],
    pupilL: (p: ModelPoint): V => [0, -0.04 * h * k],
  })
  let c = axisOn(given, { object: 'o_eyes', id: 'shape', name: 'Shape', base: 'almond', forms: [
    { id: 'round', name: 'Round', moves: open(1) },
    { id: 'hooded', name: 'Hooded', moves: {
      // the fold of the lid comes down over the lashes, more at the outer corner, and the crease is hidden under it
      lidupL: p => [0, 0.32 * h * (0.55 + 0.45 * outer(p)) * (0.6 + 0.4 * down(p))],
    } },
    { id: 'monolid', name: 'Monolid', moves: {
      // no crease: the lid's top edge comes down to lie along the lashes, and the outer corner sits a little higher
      lidupL: p => [0, 0.85 * (lidBox.y1 - lidBox.y0) * (1 - down(p)) - 0.12 * h * outer(p)],
      scleraL: p => [0, -0.12 * h * outer(p)],
      lidlowL: p => [0, -0.06 * h * outer(p)],
    } },
  ] })
  const b = boxOf(brow.pts)
  c = axisOn(c, { object: 'o_brows', id: 'weight', name: 'Weight', base: 'natural', forms: [
    { id: 'fine', name: 'Fine', moves: { browL: p => [0, -(p.y - b.cy) * 0.45] } },
    { id: 'heavy', name: 'Heavy', moves: { browL: p => [(p.x - b.cx) * 0.06, (p.y - b.cy) * 0.6 + 0.12 * (b.y1 - b.y0)] } },
  ] })
  // the nose from the bridge's top to the septum's foot, and its middle
  const nose = ['bridge', 'tip', 'septum', 'cartilageL', 'nostrilL', 'noseholeL'].map(need).filter((s): s is ModelShape => !!s)
  const all = boxOf(nose.flatMap(s => s.pts)), axis = given.axis ?? 100, len = all.y1 - all.y0
  const lowerNose = (p: ModelPoint) => clamp01((p.y - (all.y0 + 0.35 * len)) / (0.65 * len || 1))
  const button = (p: ModelPoint): V => [(p.x - axis) * 0.12 * lowerNose(p), -0.14 * len * lowerNose(p)]
  const aquiline = (p: ModelPoint): V => [-(p.x - axis) * 0.12 * (1 - lowerNose(p)), 0.07 * len * lowerNose(p)]
  // at the side, the bridge stands out in a bump a third of the way down and the tip hooks down
  const bump = (p: ModelPoint, s: ModelShape, forward: number): V => {
    const mid = boxOf(s.pts).cx, t = (p.y - all.y0) / (len || 1), hump = Math.max(0, 1 - Math.abs(t - 0.38) / 0.22)
    const front = forward * (p.x - mid) > 0 ? 1 : 0.3
    return [forward * 0.09 * len * hump * front, 0.07 * len * lowerNose(p)]
  }
  const fromEach = (f: (p: ModelPoint) => V) => Object.fromEntries(nose.map(s => [s.id, f]))
  c = axisOn(c, { object: 'o_nose', id: 'shape', name: 'Shape', base: 'straight', forms: [
    { id: 'button', name: 'Button', moves: fromEach(button) },
    { id: 'aquiline', name: 'Aquiline', moves: fromEach(aquiline), side: Object.fromEntries(nose.map(s => [s.id, bump])) },
  ] })
  // the mouth about the line between the lips
  const line = (boxOf(upper.pts).y1 + boxOf(lower.pts).y0) / 2
  const mouth = ['lipUc', 'lipLc', 'lipUsL', 'lipLsL']
  const each = (f: (p: ModelPoint) => V) => Object.fromEntries(mouth.map(id => [id, f]))
  const middle = (p: ModelPoint) => Math.max(0, 1 - Math.abs(p.x - axis) / 3)
  c = axisOn(c, { object: 'o_mouth', id: 'shape', name: 'Shape', base: 'natmouth', forms: [
    { id: 'thin', name: 'Thin', moves: each(p => [0, -(p.y - line) * 0.4]) },
    { id: 'full', name: 'Full', moves: each(p => [0, (p.y - line) * 0.4]) },
    { id: 'wide', name: 'Wide', moves: each(p => [(p.x - axis) * 0.18, -(p.y - line) * 0.1]) },
    { id: 'bow', name: 'Bow', moves: each(p => [-(p.x - axis) * 0.08, p.y < line ? -0.9 * middle(p) : 0.4 * middle(p)]) },
  ] })
  return c
}

// ---- the hairstyles: a body part in the average man's units (56 a head, the crown at y = 10, the middle at x = 100) ----

const pt = ([x, y]: V, m: ModelPoint['m'] = 'c'): ModelPoint => ({ x, y, m, hi: null, ho: null })
const mirror = (list: V[]): V[] => list.map(([x, y]): V => [200 - x, y])
// a bumpy outline round a middle: n bumps, from r out to r + depth
const curls = (cx: number, cy: number, rx: number, ry: number, n: number, depth: number, from = 0, to = 360): V[] =>
  Array.from({ length: 2 * n + 1 }, (_, k) => {
    const a = ((from + ((to - from) * k) / (2 * n)) * Math.PI) / 180, r = k % 2 ? 1 : 1 + depth
    return [r2(cx + Math.cos(a) * rx * r), r2(cy + Math.sin(a) * ry * r)] as V
  })

// The layers: the back one behind every part of the body (and before it from behind), the front one over the face (and behind the head from behind).
// (a crop covers the head from behind too)
const BACK = { z: 1, zBack: 99 }, FRONT = { z: 98, zBack: 1 }, CAP = { z: 98, zBack: 99 }
// How a lock turns with the head (it has no outlines drawn at the sides): `depth` how far its middle stands toward the viewer from the head's middle, `thick` how deep it is for
// its width. The back masses sit behind the middle, round; a fringe is a thin sheet at the forehead; a side lock a thin sheet at the side of the head.
type Turning = { depth: number; thick: number }
const MASS: Turning = { depth: -10, thick: 0.6 }, SHEET: Turning = { depth: 14, thick: 0.3 }, SIDE: Turning = { depth: 0, thick: 0.3 }, CAPPED: Turning = { depth: 0, thick: 1 }
function lock(id: string, name: string, list: V[], layer: typeof BACK, turning: Turning, sharp: number[] = [], tone = 0): ModelShape {
  return {
    id, name, closed: true, ...layer, op: 1, view: 'both', half: 0, template: null, outline: 0.6, slot: 'k_hair', gray: null, ...(tone ? { tone } : {}),
    turn: { depth: turning.depth, thick: turning.thick, dz: [], angles: [], seen: null }, pts: list.map((p, i) => pt(p, sharp.includes(i) ? 's' : 'c')),
  }
}

export interface HairPart { id: string; name: string; hint: string; layer: 'hair'; parent: string; shapes: ModelShape[]; axes: ModelAxis[] }
export function hairPart(): HairPart {
  const sideBob: V[] = [[119.5, 24], [122.5, 36], [123, 50], [121.5, 58], [119, 57.5], [118.5, 46], [118, 34]]
  const sideLong: V[] = [[119.5, 24], [123, 40], [124, 60], [124.5, 78], [121, 79], [120.5, 60], [119, 40]]
  const shapes: ModelShape[] = [
    lock('crop', 'Crop', [[81, 31], [80.5, 20], [86, 12], [100, 8.6], [114, 12], [119.5, 20], [119, 31], [117.5, 26], [112, 18.5], [100, 16.2], [88, 18.5], [82.5, 26]], CAP, CAPPED, [0, 6]),
    lock('bobBack', 'Back of the bob', [[100, 7.5], [113, 9.5], [121.5, 18], [124, 32], [124.5, 46], [125.5, 57], [113, 59.5], [100, 60], [87, 59.5], [74.5, 57], [75.5, 46], [76, 32], [78.5, 18], [87, 9.5]], BACK, MASS, [5, 9], -1),
    lock('bobFringe', 'Fringe', [[80.5, 30], [81, 19], [88, 11], [100, 8.5], [112, 11], [119, 19], [119.5, 30], [116.5, 24], [110, 20.5], [104, 21.5], [100, 24], [94, 22], [86, 24]], FRONT, SHEET, [0, 6]),
    lock('bobSideL', 'Side lock (left)', sideBob, FRONT, SIDE, [3]),
    lock('bobSideR', 'Side lock (right)', mirror(sideBob), FRONT, SIDE, [3]),
    lock('longBack', 'Back of the long hair', [[100, 7.5], [113, 9.5], [121.5, 18], [124.5, 34], [126, 55], [128, 80], [129, 96], [115, 99], [100, 100], [85, 99], [71, 96], [72, 80], [74, 55], [75.5, 34], [78.5, 18], [87, 9.5]], BACK, MASS, [6, 10], -1),
    lock('longParting', 'Parted hair', [[80.5, 31], [81, 19], [88, 11], [100, 8.5], [112, 11], [119, 19], [119.5, 31], [116, 22], [109, 15.5], [101, 13.5], [99, 13.5], [91, 15.5], [84, 22]], FRONT, SHEET, [0, 6]),
    lock('longSideL', 'Long lock (left)', sideLong, FRONT, SIDE, [3]),
    lock('longSideR', 'Long lock (right)', mirror(sideLong), FRONT, SIDE, [3]),
    lock('curlsBack', 'Curls behind', curls(100, 31, 27, 28, 14, 0.09), BACK, { depth: -8, thick: 0.6 }, [], -1),
    lock('curlsFront', 'Curls over the brow', [[80, 31], ...curls(100, 28, 20, 20, 7, 0.12, 180, 360).slice(1, -1), [120, 31], [116, 25], [111, 22.5], [105, 24.5], [100, 22.5], [95, 24.5], [89, 22.5], [84, 25]], FRONT, { depth: 12, thick: 0.4 }, [0, 14]),
  ]
  const style: ModelAxis = { id: 'style', name: 'Style', initial: 'bob', roll: 100, options: [
    { id: 'crop', name: 'Crop', ovr: [], own: ['crop'] },
    { id: 'bob', name: 'Bob', ovr: [], own: ['bobBack', 'bobFringe', 'bobSideL', 'bobSideR'] },
    { id: 'long', name: 'Long', ovr: [], own: ['longBack', 'longParting', 'longSideL', 'longSideR'] },
    { id: 'curls', name: 'Curls', ovr: [], own: ['curlsBack', 'curlsFront'] },
  ] }
  return { id: 'hairstyles', name: 'Hairstyles', hint: 'Crop, Bob, Long, Curls', layer: 'hair', parent: 'head', shapes, axes: [style] }
}
