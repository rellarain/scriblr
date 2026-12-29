import type { CharacterLibrary, CreatorEmotion, CreatorEmotionArea, CreatorExpression, CreatorLook, CreatorLookEmotion, CreatorPose, CreatorPoseHand } from '../../../../../api/types'
import { STANDING } from './figure'

// Emotions (R2), pure. Poses and expressions are grouped by emotion, each at a level from 0 to 9 and in a variation from A to Z. A variation's face is its
// own expressions (else variation A's); its body is its poses, which say what they take in: the arms (with the shoulders' tilt, the lean and the shoulders
// raised), the hands, the legs (with the hips' tilt and the shift). The head's own tilt and its nod are the face's.
//
// A level that is not made is worked out between the made ones around it. A face is there at every level: under its lowest made one it is that much of it,
// so level 0 is the emotion's faintest trace and never a calm face; over its highest it stays as that. A variation with a body is offered from its lowest
// made level to its highest.
//
// A look shows an emotion over its stance (its pose): what the variation takes in is the emotion's, the rest stays as the stance has it. A look with no
// emotion draws its pose and its expression as they are.

export type Moves = Record<string, [number, number]>
export interface Face { moves: Moves; tilt: number; nod: number; marks: string[] }
export const LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const
export const VARIATIONS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
export const AREA_NAMES: Record<CreatorEmotionArea, string> = { arms: 'Arms', hands: 'Hands', legs: 'Legs' }

const CENTRE = new Set(['lipUp', 'lipLo', 'noseTip', 'teeth'])
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const r2 = (n: number) => Math.round(n * 100) / 100 || 0
const r3 = (n: number) => Math.round(n * 1000) / 1000 || 0
const r4 = (n: number) => Math.round(n * 10000) / 10000 || 0
const clampLevel = (n: number) => Math.max(0, Math.min(9, Math.round(Number.isFinite(n) ? n : 0)))

// A pose that is not an emotion's is a stance; an expression that is not is a plain face.
export const isStance = (p: CreatorPose): boolean => !p.emotion
export const isPlain = (e: CreatorExpression): boolean => !e.emotion
export const stancesOf = (lib: Pick<CharacterLibrary, 'poses'>): CreatorPose[] => lib.poses.filter(isStance)
type Keyed = { emotion?: string | null; level?: number | null; variation?: string | null }
const keysOf = <T extends Keyed>(list: T[], emotion: string, variation: string): Array<T & { level: number }> =>
  (list.filter(e => e.emotion === emotion && e.variation === variation && typeof e.level === 'number') as Array<T & { level: number }>).sort((a, b) => a.level - b.level)
export const facesOf = (lib: Pick<CharacterLibrary, 'expressions'>, emotion: string, variation: string) => keysOf(lib.expressions, emotion, variation)
export const bodiesOf = (lib: Pick<CharacterLibrary, 'poses'>, emotion: string, variation: string) => keysOf(lib.poses, emotion, variation)

type Lib = Pick<CharacterLibrary, 'poses' | 'expressions' | 'emotions'>
// An emotion's variations, in order: A (the face) first whether or not it is made yet.
export function variationsOf(lib: Lib, emotion: string): string[] {
  const made = new Set<string>(['A'])
  for (const e of [...lib.expressions, ...lib.poses]) if (e.emotion === emotion && e.variation) made.add(e.variation)
  return [...made].sort()
}
// The levels a variation is offered at: with a body, from its lowest made level to its highest; a face alone at every level.
export function rangeOf(lib: Lib, emotion: string, variation: string): [number, number] | null {
  const levels = bodiesOf(lib, emotion, variation).map(b => b.level)
  if (levels.length > 0) return [levels[0], levels[levels.length - 1]]
  return variation === 'A' || facesOf(lib, emotion, variation).length > 0 ? [0, 9] : null
}
export const offeredAt = (lib: Lib, emotion: string, level: number): string[] =>
  variationsOf(lib, emotion).filter(v => { const g = rangeOf(lib, emotion, v); return !!g && level >= g[0] && level <= g[1] })
export const areasOf = (lib: Lib, emotion: string, variation: string): CreatorEmotionArea[] => {
  const all = new Set(bodiesOf(lib, emotion, variation).flatMap(b => b.areas ?? []))
  return (['arms', 'hands', 'legs'] as CreatorEmotionArea[]).filter(a => all.has(a))
}
// An emotion's word at a level: its first to level 2, its second to 6, its third above.
export const wordOf = (emotion: Pick<CreatorEmotion, 'words' | 'name'> | undefined, level: number): string =>
  (emotion?.words?.[level <= 2 ? 0 : level <= 6 ? 1 : 2] || emotion?.name || '').toLowerCase()

// ---- the face at a level ----
// Every move said for each side (a move for both sides is mirrored; where the eyes look is the same way on the page for both eyes).
function sided(m: Moves): Moves {
  const out: Moves = {}
  for (const [key, v] of Object.entries(m)) {
    const [id, side] = key.split('.')
    if (side) continue
    if (CENTRE.has(id)) { out[id] = v; continue }
    out[`${id}.R`] = v
    out[`${id}.L`] = id === 'gaze' ? [-v[0] || 0, v[1]] : v
  }
  for (const [key, v] of Object.entries(m)) if (key.includes('.')) out[key] = v
  return out
}
export function blendMoves(a: Moves, b: Moves, t: number): Moves {
  const A = sided(a), B = sided(b), out: Moves = {}
  for (const key of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const p = A[key] ?? [0, 0], q = B[key] ?? [0, 0], v: [number, number] = [r4(lerp(p[0], q[0], t)), r4(lerp(p[1], q[1], t))]
    if (v[0] !== 0 || v[1] !== 0) out[key] = v
  }
  return out
}
const faceOf = (e?: CreatorExpression): Face => ({ moves: e?.moves ?? {}, tilt: e?.tilt ?? 0, nod: e?.nod ?? 0, marks: e?.marks ?? [] })
export function blendFace(a: Face, b: Face, t: number): Face {
  return { moves: blendMoves(a.moves, b.moves, t), tilt: r2(lerp(a.tilt, b.tilt, t)), nod: r4(lerp(a.nod, b.nod, t)), marks: t >= 0.5 ? b.marks : a.marks }
}
// A variation's face at a level: its own made faces, else variation A's; worked out between the made levels around it.
export function faceAt(lib: Lib, pick: CreatorLookEmotion): Face {
  let keys = facesOf(lib, pick.id, pick.variation)
  if (keys.length === 0) keys = facesOf(lib, pick.id, 'A')
  if (keys.length === 0) return faceOf()
  const L = clampLevel(pick.level)
  const at = keys.find(k => k.level === L)
  if (at) return faceOf(at)
  const below = [...keys].reverse().find(k => k.level < L), above = keys.find(k => k.level > L)
  if (!above) return faceOf(below)
  // Under the lowest made level: that much of it, counted from a calm face one step under level 0.
  if (!below) return blendFace(faceOf(), faceOf(above), (L + 1) / (above.level + 1))
  return blendFace(faceOf(below), faceOf(above), (L - below.level) / (above.level - below.level))
}

// ---- the body at a level ----
const JOINTS = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'] as const
const ARM = new Set<string>(['shoulder', 'elbow', 'wrist'])
const ARM_MOVES = ['shoulders', 'lean', 'raise'] as const, LEG_MOVES = ['hips', 'shift'] as const
type Nums = Record<string, number>
export function blendPose(a: CreatorPose, b: CreatorPose, t: number): CreatorPose {
  const angles: Nums = {}, reach: Nums = {}, torso: Nums = {}
  const A = a.angles as Nums, B = b.angles as Nums, RA = (a.reach ?? {}) as Nums, RB = (b.reach ?? {}) as Nums, TA = (a.torso ?? {}) as Nums, TB = (b.torso ?? {}) as Nums
  for (const j of JOINTS) for (const S of ['R', 'L']) {
    const key = `${j}${S}`
    // (A joint one of them leaves out hangs as the average body's does.)
    if (A[key] !== undefined || B[key] !== undefined) angles[key] = r2(lerp(A[key] ?? STANDING[j], B[key] ?? STANDING[j], t))
    if (RA[key] !== undefined || RB[key] !== undefined) reach[key] = r3(lerp(RA[key] ?? 1, RB[key] ?? 1, t))
  }
  for (const m of [...ARM_MOVES, ...LEG_MOVES]) { const v = r2(lerp(TA[m] ?? 0, TB[m] ?? 0, t)); if (v !== 0) torso[m] = v }
  // The hands and what is in front are the nearer made level's; a hand of the same shape at both turns between them.
  const near = t >= 0.5 ? b : a
  const hands: Partial<Record<'L' | 'R', CreatorPoseHand>> = {}
  for (const S of ['R', 'L'] as const) {
    const p = a.hands?.[S], q = b.hands?.[S], n = near.hands?.[S]
    if (!n) continue
    hands[S] = p && q && p.shape === q.shape
      ? { ...n, ...(p.turn != null && q.turn != null ? { turn: r2(lerp(p.turn, q.turn, t)) } : {}), ...(p.tip != null && q.tip != null ? { tip: r2(lerp(p.tip, q.tip, t)) } : {}) }
      : n
  }
  const areas = (['arms', 'hands', 'legs'] as CreatorEmotionArea[]).filter(x => (a.areas ?? []).includes(x) || (b.areas ?? []).includes(x))
  return { ...near, angles: angles as CreatorPose['angles'], reach: reach as CreatorPose['reach'], torso: torso as CreatorPose['torso'], hands, areas }
}
// A variation's body at a level (none: it has no body, or the level is outside its made levels).
export function bodyAt(lib: Lib, pick: CreatorLookEmotion): CreatorPose | null {
  const keys = bodiesOf(lib, pick.id, pick.variation)
  if (keys.length === 0) return null
  const L = clampLevel(pick.level)
  if (L < keys[0].level || L > keys[keys.length - 1].level) return null
  const at = keys.find(k => k.level === L)
  if (at) return at
  const below = [...keys].reverse().find(k => k.level < L)!, above = keys.find(k => k.level > L)!
  return blendPose(below, above, (L - below.level) / (above.level - below.level))
}

// ---- a look's emotion ----
// The expressions of the starter set before R2, as the nearest of the emotions: a look that names one the library no longer has is read as that emotion.
const BEFORE: Record<string, [string, number]> = { happy: ['happy', 5], sad: ['sad', 5], angry: ['angry', 5], surprised: ['shocked', 5], afraid: ['scared', 5], disgusted: ['disgusted', 5], thinking: ['pensive', 5] }
// The variation of a pick as it can be shown: its own where that is offered at the level, else the face alone.
export function pickIn(lib: Lib, id: string, level: number, variation: string): CreatorLookEmotion {
  const L = clampLevel(level)
  return { id, level: L, variation: offeredAt(lib, id, L).includes(variation) ? variation : 'A' }
}
// The emotion a look shows (none: it draws its pose and its expression).
export function emotionOf(lib: Lib, look: Pick<CreatorLook, 'expression' | 'emotion'>): CreatorLookEmotion | null {
  const e = look.emotion
  if (e) return lib.emotions.some(x => x.id === e.id) ? pickIn(lib, e.id, e.level, e.variation) : null
  const was = BEFORE[look.expression]
  if (was && !lib.expressions.some(x => x.id === look.expression) && lib.emotions.some(x => x.id === was[0])) return { id: was[0], level: was[1], variation: 'A' }
  return null
}

// A pose with the head tilted further by the face's own tilt (the head follows the shoulders and the lean unless its pose says its own).
function withHead(pose: CreatorPose | undefined, tilt: number): CreatorPose | undefined {
  if (tilt === 0) return pose
  const p: CreatorPose = pose ?? { id: 'standing', name: 'Standing', angles: {} }
  const t = (p.torso ?? {}) as Nums
  return { ...p, torso: { ...t, head: r2((t.head ?? -(t.shoulders ?? 0) * 0.35 + (t.lean ?? 0) * 0.5) + tilt) } as CreatorPose['torso'] }
}
export interface Posed { pose: CreatorPose | undefined; moves: Moves; nod: number; marks: string[] }
// How a look stands and what its face does: its stance with its emotion laid over it. What the variation takes in is the emotion's, the rest the stance's.
export function posedOf(lib: Lib, look: Pick<CreatorLook, 'pose' | 'expression' | 'emotion'>): Posed {
  const stance = lib.poses.find(p => p.id === look.pose)
  const pick = emotionOf(lib, look)
  if (!pick) {
    const ex = lib.expressions.find(e => e.id === look.expression)
    return { pose: withHead(stance, ex?.tilt ?? 0), moves: ex?.moves ?? {}, nod: ex?.nod ?? 0, marks: ex?.marks ?? [] }
  }
  const face = faceAt(lib, pick), body = bodyAt(lib, pick)
  if (!body) return { pose: withHead(stance, face.tilt), moves: face.moves, nod: face.nod, marks: face.marks }
  const st: CreatorPose = stance ?? { id: 'standing', name: 'Standing', angles: {} }
  const has = (a: CreatorEmotionArea) => (body.areas ?? []).includes(a)
  const angles: Nums = {}, reach: Nums = {}, front: Record<string, boolean> = {}, hands: Partial<Record<'L' | 'R', CreatorPoseHand>> = {}, torso: Nums = {}
  for (const j of JOINTS) for (const S of ['R', 'L']) {
    const from = (ARM.has(j) ? has('arms') : has('legs')) ? body : st, key = `${j}${S}`
    const a = (from.angles as Nums)[key], r = (from.reach as Nums | undefined)?.[key]
    if (a !== undefined) angles[key] = a
    if (r !== undefined) reach[key] = r
  }
  for (const S of ['R', 'L'] as const) {
    const h = (has('hands') ? body : st).hands?.[S]
    if (h) hands[S] = h
    if ((has('arms') ? body : st).front?.[`arm${S}`]) front[`arm${S}`] = true
    if ((has('legs') ? body : st).front?.[`leg${S}`]) front[`leg${S}`] = true
  }
  const tA = ((has('arms') ? body : st).torso ?? {}) as Nums, tL = ((has('legs') ? body : st).torso ?? {}) as Nums
  for (const m of ARM_MOVES) if (tA[m]) torso[m] = tA[m]
  for (const m of LEG_MOVES) if (tL[m]) torso[m] = tL[m]
  const own = (st.torso as Nums | undefined)?.head
  if (own !== undefined) torso.head = own
  const pose: CreatorPose = { id: st.id, name: st.name, angles: angles as CreatorPose['angles'], reach: reach as CreatorPose['reach'], torso: torso as CreatorPose['torso'], front, hands }
  return { pose: withHead(pose, face.tilt), moves: face.moves, nod: face.nod, marks: face.marks }
}

// ---- a look with an emotion picked (the writer's tab) ----
// The look with an emotion, a level or a variation picked: a level or a variation alone keeps the rest; a variation that is not made at the level gives way
// to the face alone. `null` takes the emotion off.
export function withEmotion(lib: Lib, look: CreatorLook, change: Partial<CreatorLookEmotion> | null): CreatorLook {
  if (!change) return { ...look, emotion: null }
  const now = emotionOf(lib, look)
  const id = change.id ?? now?.id
  if (!id) return look
  // (Another emotion keeps the level and starts at its face alone: a letter means something else in each emotion.)
  const variation = change.variation ?? (change.id && change.id !== now?.id ? 'A' : now?.variation ?? 'A')
  return { ...look, emotion: pickIn(lib, id, change.level ?? now?.level ?? 5, variation) }
}
