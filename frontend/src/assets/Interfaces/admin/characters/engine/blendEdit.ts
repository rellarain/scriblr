import type { ModelAngleOutline, ModelAxis, ModelAxisKind, ModelContent, ModelForm, ModelObject, ModelPoint, ModelShape } from '../../../../../api/types'
import { MORPHS_MAX, MORPH_RANGE, objectById, shapeById, updateShape } from '../modelContent'
import { axesOf, blendBase, formMorphKey, isBlend } from './forms'
import { done, fail, type Edit } from './rigEdit'

// Slice 9f-3: the edits of blend forms (their moves are keys on the object's shapes, see forms.ts formMorphKey), the shapes a swap form owns, and turning an axis from one
// kind into the other. Pure: each returns new content (or why it cannot) and leaves the content it was given alone.

type Move = [number, number]
const r2 = (v: number) => Math.round(v * 100) / 100
const held = (v: number) => r2(Math.min(MORPH_RANGE.max, Math.max(MORPH_RANGE.min, v)))
// a move smaller than this is no move (a key of no moves is taken away)
const MOVED = 0.01
const KEY_MAX = 80

// The key of a blend form's moves on a shape at a key angle (null: the front).
export const keyAt = (base: string, at: number | null): string => (at ? `${base}.a${at}` : base)
const isMoved = (m: Move) => Math.abs(m[0]) >= MOVED || Math.abs(m[1]) >= MOVED

const axisOf = (o: ModelObject | undefined, axisId: string): ModelAxis | undefined => (o ? axesOf(o).find(a => a.id === axisId) : undefined)
const mapObject = (c: ModelContent, objectId: string, change: (o: ModelObject) => ModelObject): ModelContent => ({ ...c, objects: c.objects.map(o => (o.id === objectId ? change(o) : o)) })
const mapAxis = (c: ModelContent, objectId: string, axisId: string, change: (a: ModelAxis) => ModelAxis): ModelContent =>
  mapObject(c, objectId, o => ({ ...o, axes: axesOf(o).map(a => (a.id === axisId ? change(a) : a)) }))

// A shape with one key put (or taken away: null, or a key of no moves).
function putKey(c: ModelContent, shapeId: string, key: string, moves: Move[] | null): ModelContent {
  return updateShape(c, shapeId, s => {
    const keys = { ...(s.morphs ?? {}) }
    if (moves && moves.some(isMoved)) keys[key] = moves
    else delete keys[key]
    return { ...s, morphs: Object.keys(keys).length ? keys : null }
  })
}
// Every key of the given forms (each with its moves at the angles) taken off the object's shapes.
function dropKeys(c: ModelContent, o: ModelObject, bases: string[]): ModelContent {
  if (!bases.length) return c
  const own = new Set(o.shapes)
  const gone = (k: string) => bases.some(b => k === b || k.startsWith(`${b}.a`))
  return { ...c, shapes: c.shapes.map(s => {
    if (!own.has(s.id) || !s.morphs || !Object.keys(s.morphs).some(gone)) return s
    const keys = Object.fromEntries(Object.entries(s.morphs).filter(([k]) => !gone(k)))
    return { ...s, morphs: Object.keys(keys).length ? keys : null }
  }) }
}

// How many points of a shape a blend form moves at the front, of how many.
export function blendMoved(c: ModelContent, objectId: string, axisId: string, formId: string, shapeId: string): { moved: number; of: number } {
  const s = shapeById(c, shapeId), key = s?.morphs?.[formMorphKey(objectId, axisId, formId)]
  return { moved: key ? key.filter(isMoved).length : 0, of: s?.pts.length ?? 0 }
}

// Where a form is drawn: at the front (it changes something there) and at the side (some shape has moves or an outline of its own at a key angle).
export function formDrawn(c: ModelContent, o: ModelObject, axis: ModelAxis, form: ModelForm): { front: boolean; side: boolean } {
  if (!isBlend(axis)) return { front: form.ovr.length > 0 || (form.own ?? []).length > 0, side: form.ovr.some(v => (v.angles ?? []).length > 0) }
  const k = formMorphKey(o.id, axis.id, form.id)
  const keys = o.shapes.flatMap(id => Object.keys(shapeById(c, id)?.morphs ?? {}))
  return { front: keys.includes(k), side: keys.some(x => x.startsWith(`${k}.a`)) }
}

// Draw a blend form on one shape: `from` is the outline the canvas shows now, `to` the outline as edited, `share` how much of the form shows (what was moved is that part of
// the form's moves). At a key angle (`at`), the form's moves there start from what it does with none of its own: the front's moves up and down.
export function setBlendMoves(c: ModelContent, objectId: string, axisId: string, formId: string, shapeId: string, from: ReadonlyArray<Pick<ModelPoint, 'x' | 'y'>>, to: ReadonlyArray<Pick<ModelPoint, 'x' | 'y'>>, share: number, at: number | null = null): Edit {
  const o = objectById(c, objectId), axis = axisOf(o, axisId), form = axis?.options.find(f => f.id === formId)
  if (!o || !axis || !form || !isBlend(axis)) return fail('There is no such blend form.')
  if (form.id === blendBase(axis)?.id) return fail('This is the base: the shapes themselves are edited while it shows.')
  const s = shapeById(c, shapeId)
  if (!s || !o.shapes.includes(shapeId)) return fail('That shape is not in the object.')
  if (s.mirrorOf) return fail('A twin follows its original: change the original.')
  if (from.length !== to.length || (!at && to.length !== s.pts.length)) return fail('A blend form keeps the points of the base: add or delete points with the base shown (Done), then draw the form.')
  if (!(share >= 0.05)) return fail('Raise the amount of the form to draw it.')
  const base = formMorphKey(objectId, axisId, formId), key = keyAt(base, at)
  if (key.length > KEY_MAX) return fail('The names of the object, the axis and the form are too long to keep the form\'s moves: give them shorter ids.')
  const keys = s.morphs ?? {}
  if (!keys[key] && Object.keys(keys).length >= MORPHS_MAX) return fail(`A shape may keep at most ${MORPHS_MAX} sets of moves (body keys and blend forms).`)
  const n = to.length, front = keys[base]
  const start: Move[] = keys[key]?.length === n ? keys[key].map(m => [m[0], m[1]] as Move)
    : Array.from({ length: n }, (_, i): Move => [0, at && front && front.length === n ? front[i][1] : 0])
  const next = start.map((m, i): Move => [held(m[0] + (to[i].x - from[i].x) / share), held(m[1] + (to[i].y - from[i].y) / share)])
  return done(putKey(c, shapeId, key, next))
}

// A shape back to the base in a blend form: its moves there taken away, at the front and at every angle.
export function clearBlendShape(c: ModelContent, objectId: string, axisId: string, formId: string, shapeId: string): Edit {
  const o = objectById(c, objectId)
  if (!o || !o.shapes.includes(shapeId)) return fail('That shape is not in the object.')
  return done(dropKeys(c, { ...o, shapes: [shapeId] }, [formMorphKey(objectId, axisId, formId)]))
}

// A blend form's own moves at one key angle taken away (it moves the shape there by the front's moves up and down again).
export function clearBlendAngle(c: ModelContent, objectId: string, axisId: string, formId: string, shapeId: string, at: number): Edit {
  const o = objectById(c, objectId)
  if (!o || !o.shapes.includes(shapeId)) return fail('That shape is not in the object.')
  return done(putKey(c, shapeId, keyAt(formMorphKey(objectId, axisId, formId), at), null))
}

// The moves of a blend form taken off the shapes (deleting the form), or of every form of the axis (deleting the axis).
export function dropFormKeys(c: ModelContent, objectId: string, axisId: string, formId?: string): ModelContent {
  const o = objectById(c, objectId), axis = axisOf(o, axisId)
  if (!o || !axis || !isBlend(axis)) return c
  return dropKeys(c, o, (formId ? [formId] : axis.options.map(f => f.id)).map(f => formMorphKey(objectId, axisId, f)))
}

// A copy of a blend form's moves under another form of the same axis (Copy).
export function copyFormKeys(c: ModelContent, objectId: string, axisId: string, fromId: string, toId: string): ModelContent {
  const o = objectById(c, objectId)
  if (!o) return c
  const from = formMorphKey(objectId, axisId, fromId), to = formMorphKey(objectId, axisId, toId)
  const own = new Set(o.shapes)
  return { ...c, shapes: c.shapes.map(s => {
    if (!own.has(s.id) || !s.morphs || !Object.keys(s.morphs).some(k => k === from || k.startsWith(`${from}.a`))) return s
    const keys = { ...s.morphs }
    for (const [k, m] of Object.entries(s.morphs)) if (k === from || k.startsWith(`${from}.a`)) keys[to + k.slice(from.length)] = m.map(x => [x[0], x[1]] as Move)
    return { ...s, morphs: keys }
  }) }
}

// The swap axis of the object other than `axisId` that already gives the shape an outline, hides it or owns it: a shape is in one swap axis at most.
export function swapClash(o: ModelObject, axisId: string, shapeId: string): ModelAxis | undefined {
  return axesOf(o).find(a => a.id !== axisId && !isBlend(a) && a.options.some(f => f.ovr.some(v => v.shape === shapeId) || (f.own ?? []).includes(shapeId)))
}
const clashText = (s: ModelShape, a: ModelAxis) => `${s.name.trim() || 'This shape'} is in the swap axis ${a.name.trim() || 'another axis'} already: a shape is in one swap axis at most.`

// Whether a shape shows only in some forms of a swap axis: `on` puts it in the form's own shapes (it is hidden in the forms that do not own it), off takes it out (shown in
// every form once no form owns it).
export function setOwn(c: ModelContent, objectId: string, axisId: string, formId: string, shapeId: string, on: boolean): Edit {
  const o = objectById(c, objectId), axis = axisOf(o, axisId), form = axis?.options.find(f => f.id === formId)
  if (!o || !axis || !form) return fail('There is no such form.')
  if (isBlend(axis)) return fail('A blend form moves points: it cannot show or hide shapes. Make the axis a swap axis.')
  const s = shapeById(c, shapeId)
  if (!s || !o.shapes.includes(shapeId)) return fail('That shape is not in the object.')
  if (s.mirrorOf) return fail('A twin shows with its original: change the original.')
  const clash = on ? swapClash(o, axisId, shapeId) : undefined
  if (clash) return fail(clashText(s, clash))
  return done(mapAxis(c, objectId, axisId, a => ({ ...a, options: a.options.map(f => {
    if (f.id !== formId) return f
    const own = (f.own ?? []).filter(id => id !== shapeId)
    const next = on ? [...own, shapeId] : own
    const { own: _old, ...rest } = f
    return next.length ? { ...rest, own: next } : rest
  }) })))
}

// The reason a swap form may not give a shape an outline: the shape is in another swap axis already.
export function swapRefusal(c: ModelContent, objectId: string, axisId: string, shapeId: string): string | null {
  const o = objectById(c, objectId), s = shapeById(c, shapeId), axis = axisOf(o, axisId)
  if (!o || !s || !axis || isBlend(axis)) return null
  const clash = swapClash(o, axisId, shapeId)
  return clash ? clashText(s, clash) : null
}

// An axis turned into the other kind.
// Swap to blend: every form's outlines become moves of the shape's own points (so each needs as many points as the shape, and none may hide a shape or own one), and the form
// that gives no outline at all becomes the base, first. Blend to swap: every form's moves become outlines of its own (the shape's points moved), at the front and at the
// angles it was drawn at.
export function setAxisKind(c: ModelContent, objectId: string, axisId: string, kind: ModelAxisKind): Edit {
  const o = objectById(c, objectId), axis = axisOf(o, axisId)
  if (!o || !axis) return fail('There is no such axis.')
  if ((kind === 'blend') === isBlend(axis)) return done(c)
  const name = (f: ModelForm) => f.name.trim() || 'A form'
  if (kind === 'blend') {
    const base = [axis.options.find(f => f.id === axis.initial), ...axis.options].find(f => f && f.ovr.length === 0 && !(f.own ?? []).length)
    if (!base) return fail('A blend axis needs a form that is the base, with no outlines of its own: add one first.')
    let next = c
    for (const f of axis.options) {
      if ((f.own ?? []).length) return fail(`${name(f)} shows shapes of its own: a blend form can only move points.`)
      for (const v of f.ovr) {
        const s = shapeById(c, v.shape)
        if (!s) continue
        if (v.pts.length === 0) return fail(`${name(f)} hides ${s.name.trim() || 'a shape'}: a blend form can only move points.`)
        if (v.pts.length !== s.pts.length) return fail(`${name(f)} draws ${s.name.trim() || 'a shape'} with ${v.pts.length} points, not its ${s.pts.length}: a blend form keeps the points of the base.`)
        const k = formMorphKey(objectId, axisId, f.id)
        next = putKey(next, s.id, k, v.pts.map((p, i): Move => [held(p.x - s.pts[i].x), held(p.y - s.pts[i].y)]))
        for (const a of v.angles ?? []) {
          const own = s.turn?.angles.find(x => x.at === a.at && x.tilt === a.tilt)
          if (own && own.pts.length === a.pts.length && a.tilt === 0) next = putKey(next, s.id, keyAt(k, a.at), a.pts.map((p, i): Move => [held(p.x - own.pts[i].x), held(p.y - own.pts[i].y)]))
        }
      }
    }
    const options = [base, ...axis.options.filter(f => f.id !== base.id)].map(f => ({ ...f, ovr: [] }))
    return done(mapAxis(next, objectId, axisId, a => ({ ...a, kind: 'blend', options })))
  }
  const options = axis.options.map(f => {
    const k = formMorphKey(objectId, axisId, f.id)
    const ovr = o.shapes.flatMap(id => {
      const s = shapeById(c, id), m = s?.morphs?.[k]
      if (!s || !m || m.length !== s.pts.length) return []
      const angles: ModelAngleOutline[] = (s.turn?.angles ?? []).flatMap(a => {
        const there = s.morphs?.[keyAt(k, a.at)]
        return there && there.length === a.pts.length ? [{ at: a.at, tilt: a.tilt, pts: a.pts.map((p, i) => ({ ...p, x: r2(p.x + there[i][0]), y: r2(p.y + there[i][1]) })) }] : []
      })
      return [{ shape: id, pts: s.pts.map((p, i) => ({ ...p, x: r2(p.x + m[i][0]), y: r2(p.y + m[i][1]) })), ...(angles.length ? { angles } : {}) }]
    })
    return { ...f, ovr }
  })
  const cleared = dropFormKeys(c, objectId, axisId)
  return done(mapAxis(cleared, objectId, axisId, a => { const { kind: _k, ...rest } = a; return { ...rest, options } }))
}
