import type {
  ModelAxis, ModelBind, ModelBlend, ModelBone, ModelClass, ModelColour, ModelContent, ModelDrive, ModelFade, ModelFallSide, ModelFeatureKind, ModelFieldset, ModelForm, ModelFrame, ModelGenre, ModelGrip, ModelGradDir, ModelGradient, ModelGroup, ModelHsl, ModelLook, ModelMove, ModelObject, ModelOverride, ModelPattern, ModelPoint,
  ModelPreset, ModelRange, ModelShape, ModelSkin, ModelSlot, ModelState, ModelStateOption, ModelSwatch, ModelTint, ModelTintKind,
} from '../../../../api/types'
import { NAME_LIMIT } from './engine/connect'
import { symmetryOf } from './engine/symmetry'
import { kindOf } from './engine/kinds'
import { repairPivot, repairShapePivot, repairJoint } from './engine/pivots'
import { repairLimitsFor } from './engine/jointLimits'
import { posesField } from './engine/poses'
import { repairMarks, repairPlace } from './engine/anchors'
import { repairSlide } from './engine/sliders'
import { LIMITS } from './engine/limits'
import { PROPS, hasProp, type PropKey } from './engine/props'
import { roundWeight } from './engine/skin'
import { repairAngles, repairDepth, repairTurn } from './engine/turn'
import { FALL_SIDES, ROLE_MAX, FRAME_BIGGEST, FRAME_MIN, KIND_MAX, SWATCH_NAME_MAX, TILE_DEFAULT, TINT_RANGE, TONE_RANGE, blankContent, normalizeContent, outlineOf, repairDrape, repairHsl, repairLooks, repairRoll, rotValue, roundOf, repairMirrorLine, repairCloneAt, repairGuide, joinFields, repairCap, twinTurnsField, morphsField, byField, repairGarment } from './modelContent'

// The file Export writes and Import reads: JSON with a marker and a version, and the models' content as it is (a shape, object, group or slider keeps its
// id: the ids only mean something inside one model). Everything read is held to what the server accepts, so one bad model can never make the whole save
// fail: a model that cannot be used is skipped and said so.
export const FILE_MARKER = 'scriblrCharacterModels'
export const FILE_VERSION = 1

// A problem with the file as a whole: nothing is imported.
export class ModelFileError extends Error {}

export interface ModelImport {
  models: ModelContent[]
  // Why a model in the file was left out, one sentence each ("The model at position 2 has no name.").
  skipped: string[]
}

const MOST = { shapes: 600, objects: 200, groups: LIMITS.groupsMax } as const
const ID = /^[A-Za-z0-9_.-]{1,80}$/
const MODES = ['c', 's', 'cs', 'sc']

export function serializeModels(models: ModelContent[], now: Date = new Date()): string {
  return `${JSON.stringify({ [FILE_MARKER]: FILE_VERSION, exportedAt: now.toISOString(), models: models.map(normalizeContent) }, null, 2)}\n`
}

export function exportFileName(models: ModelContent[]): string {
  if (models.length !== 1) return 'scriblr-character-models.json'
  const slug = models[0].name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return `scriblr-character-model-${slug || 'model'}.json`
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const num = (v: unknown, fallback: number, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback)
const idOf = (v: unknown): string | null => (typeof v === 'string' && ID.test(v) ? v : null)
const idOrNull = (v: unknown): string | null => idOf(v)
const pair = (v: unknown): [number, number] | null => (Array.isArray(v) && v.length === 2 ? [num(v[0], 0, -200, 200), num(v[1], 0, -200, 200)] : null)

// A point link the server would accept (it needs the shape it follows), or null.
// A connection's name, or its shared segment's (shape editor S5), as the server keeps it: trimmed, at most 40 characters, left out when empty.
const bindName = (key: 'name' | 'segName', v: unknown): Record<string, string> => {
  const t = typeof v === 'string' ? v.trim().slice(0, NAME_LIMIT) : ''
  return t ? { [key]: t } : {}
}

function bind(v: unknown): ModelBind | null {
  if (!isRecord(v)) return null
  const s = idOf(v.s)
  if (!s) return null
  const at = (x: unknown) => Math.round(num(x, 0, 0, LIMITS.pointsMax - 1))
  return { kind: v.kind === 'edge' || v.kind === 'center' ? v.kind : 'point', s, i: at(v.i), d: pair(v.d) ?? [0, 0], e: at(v.e), t: num(v.t, 0, 0, 1), o: num(v.o, 0, -100, 100), ...(v.tan === true ? { tan: true } : {}), ...bindName('name', v.name), ...bindName('segName', v.segName), ...(repairSlide(v.slide, v.kind === 'edge' ? 'edge' : 'point') ? { slide: repairSlide(v.slide, 'edge') } : {}), ...(repairJoint(v.pivot) ? { pivot: repairJoint(v.pivot) } : {}) }
}

function point(v: unknown): ModelPoint {
  const p = isRecord(v) ? v : {}
  const out: ModelPoint = { x: num(p.x, 0, -50, 250), y: num(p.y, 0, -50, 450), m: (MODES.includes(p.m as string) ? p.m : 'c') as ModelPoint['m'], hi: pair(p.hi), ho: pair(p.ho) }
  if (typeof p.w === 'number') out.w = num(p.w, 0, 0, 1)
  const b = bind(p.bind)
  if (b) out.bind = b
  if (p.line === false) out.line = false
  return out
}

// The paint effects of a shape (phase 4b), held to what the server accepts.
function tint(v: unknown): ModelTint | null {
  if (!isRecord(v)) return null
  const kind = (['shadow', 'mid', 'highlight'].includes(v.kind as string) ? v.kind : 'shadow') as ModelTintKind
  return { kind, t: Math.round(num(v.t, 0.12, TINT_RANGE.min, TINT_RANGE.max) * 100) / 100 }
}
function gradient(v: unknown): ModelGradient | null {
  if (!isRecord(v)) return null
  return { dir: (['down', 'up', 'left', 'right', 'radial'].includes(v.dir as string) ? v.dir : 'down') as ModelGradDir, to: idOrNull(v.to) }
}
// A shape that shows with a slider (phase 5b), or null.
function fade(v: unknown): ModelFade | null {
  if (!isRecord(v)) return null
  const slider = idOf(v.slider)
  return slider ? { slider, hidden: num(v.hidden, 0, -1000, 1000), shown: num(v.shown, 100, -1000, 1000) } : null
}
function look(v: Record<string, unknown>): ModelLook | null {
  const shapeId = idOf(v.shape)
  if (!shapeId) return null
  return { shape: shapeId, slot: idOrNull(v.slot), gray: typeof v.gray === 'number' ? Math.round(num(v.gray, 50, 0, 100)) : null, tone: typeof v.tone === 'number' ? Math.round(num(v.tone, 0, TONE_RANGE.min, TONE_RANGE.max)) : null, round: typeof v.round === 'number' ? roundOf(v.round) : null }
}

function shape(v: Record<string, unknown>, id: string): ModelShape {
  const view = v.view === 'front' || v.view === 'back' ? v.view : 'both'
  return {
    id, name: text(v.name), closed: v.closed !== false, z: num(v.z, 40, 0, 100), op: num(v.op, 1, 0, 1), view, pts: list(v.pts).map(point),
    half: Math.round(num(v.half, 0, 0, LIMITS.pointsMax)), template: idOrNull(v.template),
    mirrorOf: idOrNull(v.mirrorOf), back: Array.isArray(v.back) ? v.back.map(point) : null, zBack: typeof v.zBack === 'number' ? num(v.zBack, 40, 0, 100) : null,
    loose: idOrNull(v.loose), copyOf: idOrNull(v.copyOf), hide: v.hide === true, slot: idOrNull(v.slot), gray: typeof v.gray === 'number' ? Math.round(num(v.gray, 50, 0, 100)) : null,
    tone: typeof v.tone === 'number' ? Math.round(num(v.tone, 0, TONE_RANGE.min, TONE_RANGE.max)) : 0, derive: tint(v.derive), shade: tint(v.shade), grad: gradient(v.grad),
    blend: (['multiply', 'screen', 'overlay'].includes(v.blend as string) ? v.blend : null) as ModelBlend | null, clip: idOrNull(v.clip),
    cut: [...new Set(list(v.cut).map(idOf).filter((x): x is string => x !== null))].slice(0, LIMITS.cutsMax), helper: v.helper === true, opBy: fade(v.opBy), round: roundOf(typeof v.round === 'number' ? v.round : 0), outline: outlineOf(v.outline), rot: rotValue(v.rot), sym: symmetryOf(v.sym, list(v.pts).length), kind: kindOf(v.kind), pivot: kindOf(v.kind) === 'pivot' ? repairShapePivot(v.pivot) : null, marks: repairMarks(v.marks, list(v.pts).length), place: repairPlace(v.place), mirrorLine: repairMirrorLine(v.mirrorLine), cloneOf: idOrNull(v.cloneOf), cloneAt: repairCloneAt(v.cloneAt),
    skin: skins(v.skin, list(v.pts).length),
    over: [...new Set(list(v.over).map(idOf).filter((x): x is string => x !== null))].slice(0, LIMITS.overMax),
    turn: repairTurn(v.turn, list(v.pts).length, p => point(p as never)),
    ...joinFields(v),
    ...twinTurnsField(v),
    ...morphsField(v),
  }
}

// Skin weights (phase O1): one entry per group (at most the limit), a weight per point held to 0..1 in hundredths.
function skins(v: unknown, points: number): ModelSkin[] {
  const out: ModelSkin[] = []
  for (const raw of list(v)) {
    const k = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
    const g = idOf(k.g)
    if (!g || out.some(x => x.g === g)) continue
    const w = list(k.w)
    out.push({ g, w: Array.from({ length: points }, (_, i) => roundWeight(typeof w[i] === 'number' ? (w[i] as number) : 0)) })
  }
  return out.slice(0, LIMITS.skinMax)
}

function move(v: unknown): ModelMove {
  const m = isRecord(v) ? v : {}
  return { i: Math.round(num(m.i, 0, 0, LIMITS.pointsMax - 1)), dx: num(m.dx, 0, -200, 200), dy: num(m.dy, 0, -200, 200), dxMin: num(m.dxMin, 0, -200, 200), dyMin: num(m.dyMin, 0, -200, 200) }
}

// A drive the server would accept, or null (the server drops the same ones).
function drive(v: unknown): ModelDrive | null {
  if (!isRecord(v) || !['turn', 'scale', 'points', 'bend', 'length', 'fall', 'prop', 'depth', 'yaw', 'pitch', 'morph'].includes(v.kind as string)) return null
  const kind = v.kind as ModelDrive['kind']
  const group = idOf(v.group), id = idOf(v.id), shapeId = idOf(v.shape)
  if (kind === 'prop') {
    // an authored field's slider (phase D3c): a property its feature has, on a shape or an object it names
    const feature = ['shape', 'point', 'edge', 'object'].includes(v.feature as string) ? (v.feature as ModelFeatureKind) : null
    const prop = typeof v.prop === 'string' && feature && hasProp(feature, v.prop) ? (v.prop as PropKey) : null
    if (!feature || !prop || (feature === 'object' ? !id : !shapeId)) return null
    const spec = PROPS[prop]
    return {
      kind, group: null, target: null, id: feature === 'object' ? id : null, axis: 'xy', shape: feature === 'object' ? null : shapeId, moves: [], sym: false, pivot: null, y0: 0, y1: 0,
      atMin: num(v.atMin, spec.rest, spec.lo, spec.hi), atMax: num(v.atMax, spec.rest, spec.lo, spec.hi), mirror: v.mirror !== false, feature, prop, i: feature === 'point' || feature === 'edge' ? Math.round(num(v.i, 0, 0, LIMITS.pointsMax - 1)) : 0,
    }
  }
  const target = v.target === 'group' || v.target === 'shape' || v.target === 'model' ? v.target : null
  if ((kind === 'turn' || kind === 'yaw' || kind === 'pitch') && !group) return null
  if (kind === 'scale' && (!target || (target !== 'model' && !id))) return null
  if ((kind === 'points' || kind === 'bend' || kind === 'fall') && !shapeId) return null
  if ((kind === 'length' || kind === 'depth' || kind === 'morph') && !id) return null
  const scale = kind === 'scale' || kind === 'length'
  const at = (x: unknown, rest = 0) => (scale ? num(x, 100, 5, 1000) : kind === 'fall' || kind === 'morph' ? num(x, rest, kind === 'morph' ? -1000 : 0, kind === 'morph' ? 1000 : 100) : kind === 'depth' ? num(x, 0, -89, 89) : num(x, 0, -360, 360))
  const y0 = num(v.y0, 0, -50, 450), y1 = num(v.y1, 0, -50, 450)
  return {
    kind, group, target, id, axis: v.axis === 'x' || v.axis === 'y' ? v.axis : 'xy', shape: shapeId,
    moves: list(v.moves).slice(0, LIMITS.pointsMax).map(move), sym: v.sym === true,
    pivot: kind === 'bend' ? (pair(v.pivot) ?? [100, 200]) : pair(v.pivot), y0: Math.min(y0, y1), y1: Math.max(y0, y1), atMin: at(v.atMin, 0), atMax: at(v.atMax, 100), mirror: v.mirror !== false,
    ...byField(v.by),
  }
}

function range(v: Record<string, unknown>, id: string): ModelRange {
  const min = num(v.min, 0, -1000, 1000)
  let max = num(v.max, 100, -1000, 1000)
  if (max <= min) max = min + 1
  const rest = Math.min(max, Math.max(min, num(v.rest, 0, -1000, 1000)))
  const rand = pair(v.rand) ? ((): [number, number] => { const [a, b] = v.rand as [number, number]; const lo = Math.min(a, b), hi = Math.max(a, b); return [Math.max(min, Math.min(max, lo)), Math.max(min, Math.min(max, hi))] })() : null
  return {
    id, name: text(v.name), scope: idOrNull(v.scope), min, rest, max, unit: v.unit === '°' || v.unit === '%' ? v.unit : '', show: v.show !== false, rand,
    role: typeof v.role === 'string' && v.role.trim() ? v.role.trim().slice(0, ROLE_MAX) : null,
    limit: Array.isArray(v.limit) && v.limit.length === 2 && v.limit.every(x => typeof x === 'number') ? [v.limit[0] as number, v.limit[1] as number] : null,
    drives: list(v.drives).map(drive).filter((d): d is ModelDrive => d !== null),
  }
}

// An option of a group state and a state the server would accept (phase D3b): a state needs an option, ids are kept once, and the sets are held to what the server keeps.
function stateOption(v: Record<string, unknown>, id: string): ModelStateOption {
  const values: Record<string, number> = {}
  if (isRecord(v.values)) for (const [k, x] of Object.entries(v.values)) if (ID.test(k) && typeof x === 'number' && Number.isFinite(x) && Object.keys(values).length < LIMITS.rangesMax) values[k] = num(x, 0, -1000, 1000)
  const forms: Record<string, string> = {}
  if (isRecord(v.forms)) for (const [k, x] of Object.entries(v.forms)) if (k.length >= 3 && k.length <= 170 && idOf(x) && Object.keys(forms).length < LIMITS.presetFormsMax) forms[k] = x as string
  return { id, name: text(v.name).trim().slice(0, 40), values, hidden: [...new Set(list(v.hidden).map(idOf).filter((x): x is string => x !== null))].slice(0, 100), forms }
}
function groupState(v: Record<string, unknown>, id: string): ModelState | null {
  const options = withIds(list(v.options), stateOption).slice(0, LIMITS.stateOptionsMax)
  return options.length > 0 ? { id, name: text(v.name).trim().slice(0, 40), options } : null
}

// A fieldset the server would accept (phase D3c): it needs an owner and a target, and the kinds are held to the real ones.
function fieldset(v: Record<string, unknown>, id: string): ModelFieldset | null {
  const owner = idOf(v.owner), target = idOf(v.target)
  if (!owner || !target) return null
  const feature = (['shape', 'point', 'edge', 'object'].includes(v.feature as string) ? v.feature : 'shape') as ModelFeatureKind
  return {
    id, name: text(v.name).trim().slice(0, 40), ownerKind: v.ownerKind === 'group' || v.ownerKind === 'preset' ? v.ownerKind : 'object', owner, feature, target,
    i: feature === 'point' || feature === 'edge' ? Math.round(num(v.i, 0, 0, LIMITS.pointsMax - 1)) : 0,
    ranges: [...new Set(list(v.ranges).map(idOf).filter((x): x is string => x !== null))].slice(0, LIMITS.fieldsMax),
  }
}

// A pattern the server would accept (phase D4): it needs a base shape; each mark is kept once.
function pattern(v: Record<string, unknown>, id: string): ModelPattern | null {
  const base = idOf(v.base)
  if (!base) return null
  return { id, name: text(v.name).trim().slice(0, 40), base, marks: [...new Set(list(v.marks).map(idOf).filter((x): x is string => x !== null))].slice(0, LIMITS.patternMarksMax) }
}

function group(v: Record<string, unknown>, id: string): ModelGroup {
  const a = isRecord(v.attach) ? v.attach : null
  const shapeId = a ? idOf(a.shape) : null
  const kind = a && ['point', 'edge', 'range', 'inside'].includes(a.kind as string) ? (a.kind as 'point' | 'edge' | 'range' | 'inside') : 'point'
  return {
    id, name: text(v.name), parent: typeof v.parent === 'string' ? v.parent : null, objects: list(v.objects).filter((x): x is string => typeof x === 'string'), mirrorOf: idOrNull(v.mirrorOf),
    pivot: Array.isArray(v.pivot) && v.pivot.length === 2 ? [num(v.pivot[0], 100, -50, 250), num(v.pivot[1], 200, -50, 450)] : null,
    attach: a && shapeId ? { shape: shapeId, kind, i: Math.round(num(a.i, 0, 0, LIMITS.pointsMax - 1)), t: num(a.t, 0, 0, 1), slider: idOrNull(a.slider), rx: num(a.rx, 0.5, 0, 1), ry: num(a.ry, 0.5, 0, 1) } : null,
    states: withIds(list(v.states), groupState).slice(0, LIMITS.statesMax),
    depth: repairDepth(v.depth),
    cap: repairCap(v.cap),
  }
}

// The entries of a list that have an id the server accepts, the first of each id (the server drops the others or refuses the model).
function withIds<T>(items: unknown[], read: (v: Record<string, unknown>, id: string) => T | null): T[] {
  const seen = new Set<string>(), out: T[] = []
  for (const item of items) {
    if (!isRecord(item)) continue
    const id = idOf(item.id)
    if (!id || seen.has(id)) continue
    const made = read(item, id)
    if (made) { seen.add(id); out.push(made) }
  }
  return out
}

function override(v: Record<string, unknown>): ModelOverride | null {
  const shapeId = idOf(v.shape)
  if (!shapeId) return null
  const angles = repairAngles(v.angles, p => point(p as never))
  return { shape: shapeId, pts: list(v.pts).map(point), ...(angles.length ? { angles } : {}) }
}

function form(v: Record<string, unknown>, id: string): ModelForm {
  const seen = new Set<string>()
  const ovr = list(v.ovr).filter(isRecord).map(override).filter((o): o is ModelOverride => o !== null && !seen.has(o.shape) && !!seen.add(o.shape))
  const own = [...new Set(list(v.own).flatMap(x => { const i = idOf(x); return i ? [i] : [] }))]
  return { id, name: text(v.name), ovr, looks: repairLooks(list(v.looks).filter(isRecord).map(look).filter((l): l is ModelLook => l !== null)), ...(own.length ? { own } : {}) }
}

// An axis needs a form; its default form is one of its forms.
function axis(v: Record<string, unknown>, id: string): ModelAxis | null {
  const options = withIds(list(v.options), form)
  if (options.length === 0) return null
  const initial = typeof v.initial === 'string' && options.some(o => o.id === v.initial) ? v.initial : options[0].id
  return { id, name: text(v.name), options, initial, carry: v.carry === true, roll: repairRoll(v.roll), genres: [...new Set(list(v.genres).filter((g): g is string => typeof g === 'string'))].slice(0, LIMITS.genresMax), ...(v.kind === 'blend' ? { kind: 'blend' as const } : {}) }
}

// The parts of a colour an object or a style holds, per slot (phase D3a), as the server keeps them; a map of ids to ids (a variant's styles and picks).
function lockMap(v: unknown): Record<string, ModelHsl> {
  const ok: Record<string, ModelHsl> = {}
  if (isRecord(v)) for (const [k, x] of Object.entries(v)) if (ID.test(k) && isRecord(x)) ok[k] = x as unknown as ModelHsl
  return Object.fromEntries(Object.entries(repairHsl(ok)).slice(0, LIMITS.slotsMax))
}
function idMap(v: unknown, most: number): Record<string, string> {
  const out: Record<string, string> = {}
  if (isRecord(v)) for (const [k, x] of Object.entries(v)) if (ID.test(k) && idOf(x) && Object.keys(out).length < most) out[k] = x as string
  return out
}

function object(v: Record<string, unknown>, id: string): ModelObject {
  return {
    id, name: text(v.name), layer: v.layer === 'clothing' || v.layer === 'hair' ? v.layer : 'body', shapes: list(v.shapes).filter((x): x is string => typeof x === 'string'),
    mirrorOf: idOrNull(v.mirrorOf), classOf: idOrNull(v.classOf), axes: withIds(list(v.axes), axis),
    fit: v.fit === 'keep' || v.fit === 'stretch' ? v.fit : 'scale', fitTo: v.fit === 'stretch' ? idOrNull(v.fitTo) : null,
    under: [...new Set(list(v.under).map(idOf).filter((x): x is string => x !== null))].slice(0, LIMITS.underMax), drape: repairDrape(v.drape), hsl: lockMap(v.hsl), wrap: idOrNull(v.wrap), mirrorLine: repairMirrorLine(v.mirrorLine), cloneOf: idOrNull(v.cloneOf), cloneAt: repairCloneAt(v.cloneAt), place: repairPlace(v.place),
    // slice 9f-5: a garment, held to what the server keeps
    ...(repairGarment(v.garment) ? { garment: repairGarment(v.garment) } : {}),
  }
}

function preset(v: Record<string, unknown>, id: string): ModelPreset {
  const values: Record<string, number> = {}
  if (isRecord(v.values)) for (const [k, x] of Object.entries(v.values)) if (ID.test(k) && typeof x === 'number' && Number.isFinite(x)) values[k] = num(x, 0, -1000, 1000)
  const forms: Record<string, string> = {}
  if (isRecord(v.forms)) for (const [k, x] of Object.entries(v.forms)) if (k.length >= 3 && k.length <= 170 && idOf(x) && Object.keys(forms).length < LIMITS.presetFormsMax) forms[k] = x as string
  const hidden = [...new Set(list(v.hidden).map(idOf).filter((x): x is string => x !== null))].slice(0, 100)
  return { id, name: text(v.name), kind: text(v.kind).trim().slice(0, KIND_MAX) || 'Pose', values, hidden, scope: idOrNull(v.scope), forms, fall: FALL_SIDES.includes(v.fall as ModelFallSide) ? (v.fall as ModelFallSide) : null, grip: idOrNull(v.grip),
    styles: idMap(v.styles, LIMITS.presetFormsMax), picks: idMap(v.picks, LIMITS.slotsMax), hsl: lockMap(v.hsl),
    order: [...new Set(list(v.order).map(idOf).filter((x): x is string => x !== null))].slice(0, LIMITS.shapesPerObjectMax),
  }
}

function modelClass(v: Record<string, unknown>, id: string): ModelClass | null {
  const template = idOf(v.template)
  return template ? { id, name: text(v.name), template, exclusive: v.exclusive === true } : null
}

const colourOf = (v: Record<string, unknown>, id: string): ModelColour => ({
  id, name: text(v.name), hex: typeof v.hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.hex) ? v.hex.toLowerCase() : '#808080',
  genres: [...new Set(list(v.genres).map(idOf).filter((x): x is string => x !== null))].slice(0, LIMITS.genresMax),
  ...(v.dye === true ? { dye: true } : {}),
})

function slot(v: Record<string, unknown>, id: string): ModelSlot {
  const pct = (x: unknown, fallback: number) => Math.round(num(x, fallback, 0, 100))
  return {
    id, name: text(v.name), lMin: pct(v.lMin, 50), lRest: pct(v.lRest, 50), lMax: pct(v.lMax, 50), aMin: pct(v.aMin, 100), aRest: pct(v.aRest, 100), aMax: pct(v.aMax, 100),
    colours: withIds(list(v.colours), colourOf),
    // slice 9f-4: the palette settings as they are; the model is put through normalizeContent, which holds them to what the server keeps
    ...({ undertone: v.undertone, ramp: v.ramp, chance: v.chance, dyeChance: v.dyeChance, follows: v.follows, followsDye: v.followsDye, accentOf: v.accentOf } as Partial<ModelSlot>),
  }
}

// A bone the server would accept (it needs a group to start at and an end), or null.
function bone(v: Record<string, unknown>, id: string): ModelBone | null {
  const start = idOf(v.start), end = isRecord(v.end) ? v.end : null, endId = end ? idOf(end.id) : null
  if (!start || !end || !endId) return null
  return { id, name: text(v.name).trim().slice(0, 40), start, end: { kind: end.kind === 'point' ? 'point' : 'group', id: endId, i: Math.round(num(end.i, 0, 0, LIMITS.pointsMax - 1)) } }
}
// A grip point the server would accept (phase 5c).
function grip(v: Record<string, unknown>, id: string): ModelGrip {
  return { id, name: text(v.name).trim().slice(0, 40), group: idOrNull(v.group), x: num(v.x, 100, -50, 250), y: num(v.y, 200, -50, 450), angle: num(v.angle, 0, -180, 180) }
}
function frame(v: Record<string, unknown>, id: string): ModelFrame {
  return {
    id, name: text(v.name).trim().slice(0, 40), x: num(v.x, 0, -50, 250), y: num(v.y, 0, -50, 450), w: num(v.w, 100, FRAME_MIN, FRAME_BIGGEST), h: num(v.h, 100, FRAME_MIN, FRAME_BIGGEST),
    hide: [...new Set(list(v.hide).map(idOf).filter((x): x is string => x !== null))].slice(0, LIMITS.frameHideMax),
  }
}

const genre = (v: Record<string, unknown>, id: string): ModelGenre => ({ id, name: text(v.name).trim().slice(0, SWATCH_NAME_MAX) })
const swatch = (v: Record<string, unknown>, id: string): ModelSwatch => ({ id, name: text(v.name).trim().slice(0, SWATCH_NAME_MAX), h: Math.round(num(v.h, 0, 0, 359)), s: Math.round(num(v.s, 50, 0, 100)) })

// What is wrong with one model in the file, or null.
function problem(v: unknown): string | null {
  if (!isRecord(v)) return 'is not a model'
  if (!text(v.name).trim()) return 'has no name'
  const tooMany = (n: number, max: number, what: string) => (n > max ? `has more than ${max} ${what}` : null)
  const shapes = list(v.shapes), objects = list(v.objects), groups = list(v.groups), ranges = list(v.ranges)
  const rec = (x: unknown): Record<string, unknown> => (isRecord(x) ? x : {})
  const dup = (items: unknown[], what: string): string | null => {
    const ids = items.filter(isRecord).map(i => i.id)
    if (items.some(i => !isRecord(i) || !idOf(i.id))) return `has ${what} with an id that is not allowed`
    return new Set(ids).size !== ids.length ? `has two ${what} with the same id` : null
  }
  return tooMany(shapes.length, MOST.shapes, 'shapes') ?? tooMany(objects.length, MOST.objects, 'objects') ?? tooMany(groups.length, MOST.groups, 'groups') ?? tooMany(ranges.length, LIMITS.rangesMax, 'sliders')
    ?? dup(shapes, 'shapes') ?? dup(objects, 'objects') ?? dup(groups, 'groups') ?? dup(ranges, 'sliders')
    ?? shapes.map(s => tooMany(list((s as Record<string, unknown>).pts).length, LIMITS.pointsMax, 'points in a shape')).find(Boolean)
    ?? objects.map(o => tooMany(list((o as Record<string, unknown>).shapes).length, LIMITS.shapesPerObjectMax, 'shapes in an object')).find(Boolean)
    ?? groups.map(g => tooMany(list((g as Record<string, unknown>).objects).length, LIMITS.objectsPerGroupMax, 'objects in a group')).find(Boolean)
    ?? ranges.map(r => tooMany(list((r as Record<string, unknown>).drives).length, LIMITS.drivesMax, 'drives in a slider')).find(Boolean)
    ?? tooMany(list(v.presets).length, LIMITS.presetsMax, 'presets') ?? tooMany(list(v.classes).length, LIMITS.classesMax, 'classes')
    ?? tooMany(list(v.slots).length, LIMITS.slotsMax, 'colour slots') ?? tooMany(list(v.genres).length, LIMITS.genresMax, 'genres') ?? tooMany(list(v.palette).length, LIMITS.paletteMax, 'swatches in the palette') ?? tooMany(list(v.bones).length, LIMITS.bonesMax, 'bones') ?? tooMany(list(v.frames).length, LIMITS.framesMax, 'frames') ?? tooMany(list(v.fieldsets).length, LIMITS.fieldsetsMax, 'fieldsets')
    ?? list(v.fieldsets).map(f => tooMany(list(rec(f).ranges).length, LIMITS.fieldsMax, 'fields in a fieldset')).find(Boolean)
    ?? tooMany(list(v.patterns).length, LIMITS.patternsMax, 'patterns') ?? list(v.patterns).map(pt => tooMany(list(rec(pt).marks).length, LIMITS.patternMarksMax, 'marks in a pattern')).find(Boolean)
    ?? list(v.slots).map(sl => tooMany(list(rec(sl).colours).length, LIMITS.coloursMax, 'default colours in a slot')).find(Boolean)
    ?? objects.map(o => tooMany(list(rec(o).axes).length, LIMITS.axesMax, 'axes of forms in an object')).find(Boolean)
    ?? objects.map(o => list(rec(o).axes).map(a => tooMany(list(rec(a).options).length, LIMITS.formsMax, 'forms in an axis')).find(Boolean)).find(Boolean)
    ?? shapes.map(sh => (Array.isArray(rec(sh).back) ? tooMany(list(rec(sh).back).length, LIMITS.pointsMax, 'points in an outline for the back') : null)).find(Boolean)
    ?? objects.map(o => list(rec(o).axes).map(a => list(rec(a).options).map(f => list(rec(f).ovr).map(ov => tooMany(list(rec(ov).pts).length, LIMITS.pointsMax, 'points in the outline of a form')).find(Boolean)).find(Boolean)).find(Boolean)).find(Boolean)
    ?? objects.map(o => list(rec(o).axes).map(a => list(rec(a).options).map(f => tooMany(list(rec(f).looks).length, LIMITS.looksMax, 'paint changes in a form')).find(Boolean)).find(Boolean)).find(Boolean)
    ?? shapes.map(sh => tooMany(list(rec(sh).cut).length, LIMITS.cutsMax, 'cut-outs in a shape')).find(Boolean)
    ?? null
}

// Reads a file Export wrote. A model that cannot be used is skipped and said so; names and numbers are held to what the server accepts. Throws
// ModelFileError when the file as a whole cannot be read.
export function parseModelFile(source: string): ModelImport {
  let data: unknown
  try {
    data = JSON.parse(source)
  } catch {
    throw new ModelFileError('This is not a Scriblr character model file. It is not valid JSON.')
  }
  if (!isRecord(data) || !(FILE_MARKER in data)) throw new ModelFileError('This is not a Scriblr character model file.')
  const version = data[FILE_MARKER]
  if (typeof version !== 'number' || version < 1) throw new ModelFileError('This is not a Scriblr character model file.')
  if (version > FILE_VERSION) throw new ModelFileError('This file was made by a newer version of Scriblr. Update Scriblr to import it.')
  if (!Array.isArray(data.models)) throw new ModelFileError('The file has no models in it.')

  const models: ModelContent[] = []
  const skipped: string[] = []
  data.models.forEach((raw, index) => {
    const why = problem(raw)
    if (why) { skipped.push(`The model at position ${index + 1} ${why}.`); return }
    const m = raw as Record<string, unknown>
    models.push(normalizeContent({
      ...blankContent(text(m.name)),
      description: text(m.description),
      shapes: list(m.shapes).map(s => shape(s as Record<string, unknown>, (s as Record<string, string>).id)),
      objects: list(m.objects).map(o => object(o as Record<string, unknown>, (o as Record<string, string>).id)),
      groups: list(m.groups).map(g => group(g as Record<string, unknown>, (g as Record<string, string>).id)),
      axis: num(m.axis, 100, 40, 160),
      ranges: list(m.ranges).map(r => range(r as Record<string, unknown>, (r as Record<string, string>).id)),
      presets: withIds(list(m.presets), preset),
      classes: withIds(list(m.classes), modelClass),
      genres: withIds(list(m.genres), genre),
      palette: withIds(list(m.palette), swatch),
      slots: withIds(list(m.slots), slot),
      bones: withIds(list(m.bones), bone),
      headBone: idOrNull(m.headBone),
      frames: withIds(list(m.frames), frame),
      grips: withIds(list(m.grips), grip),
      fieldsets: withIds(list(m.fieldsets), fieldset),
      patterns: withIds(list(m.patterns), pattern),
      pivots: withIds(list(m.pivots), (v, id) => repairPivot({ id, name: typeof v.name === 'string' ? v.name : '', x: Number(v.x), y: Number(v.y) })),
      zones: withIds(list(m.zones), (v, id) => ({ id, name: typeof v.name === 'string' ? v.name : '', groups: Array.isArray(v.groups) ? v.groups.filter((g): g is string => typeof g === 'string') : [] })),
      tile: typeof m.tile === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.tile) ? m.tile.toLowerCase() : TILE_DEFAULT,
      guide: repairGuide(m.guide),
      joins: m.joins === true, limitsFor: repairLimitsFor(m.limitsFor), ...posesField(m.poses),
    }))
  })
  return { models, skipped }
}
