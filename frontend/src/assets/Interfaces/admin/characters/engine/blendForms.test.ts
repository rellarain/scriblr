import { describe, expect, it } from 'vitest'
import type { ModelAxis, ModelContent, ModelDrive, ModelRange, ModelShape } from '../../../../../api/types'
import { content as blank } from '../../../../../test/characterModelsBackend'
import { addGroup, addObject, addShape, newGroup, normalizeContent, publishFaults } from '../modelContent'
import { blendMoved, clearBlendShape, formDrawn, setAxisKind, setBlendMoves, setOwn } from './blendEdit'
import { addAxis, copyForm, removeAxis, removeForm, setOverride } from './formEdit'
import { carriesOutline, editTarget, formMorphKey, formShares } from './forms'
import { apply } from './geometry'
import { isPointDriven, solve, type Solved } from './rig'
import { rollLook } from './roll'
import { seededRng } from './previews'
import type { Edit } from './rigEdit'

// Forms (slice 9f-3): blend axes, whose forms move the base's points as keys baked in with the body's (so they mix with an amount and follow the body), swap axes whose
// forms own shapes (a hairstyle's locks), a shape in one swap axis at most, carry made automatic, and Roll with an axis locked.

const must = (e: Edit): ModelContent => { if (!e.ok) throw new Error(e.reason); return e.content }
const refused = (e: Edit): string => { if (e.ok) throw new Error('expected a refusal'); return e.reason }
const outline = (id: string, pts: Array<[number, number]>, extra: Partial<ModelShape> = {}): ModelShape => ({
  id, name: id, closed: true, z: 40, op: 1, view: 'both', half: 0, template: null, pts: pts.map(([x, y]) => ({ x, y, m: 's' as const })), ...extra,
})
const drawn = (s: Solved, id: string) => s.shapes[id].local.map(p => apply(s.shapes[id].matrix, p.x, p.y).map(v => Math.round(v * 100) / 100))
const morph = (id: string): ModelDrive => ({ kind: 'morph', group: null, target: null, id, axis: 'xy', shape: null, moves: [], sym: false, pivot: null, y0: 0, y1: 0, atMin: -100, atMax: 100, mirror: true })
const slider = (id: string, drives: ModelDrive[]): ModelRange => ({ id, name: id, scope: null, min: -100, rest: 0, max: 100, unit: '', show: true, rand: null, drives })

const EYE: Array<[number, number]> = [[80, 50], [100, 50], [100, 60], [80, 60]]
// a head with a 'fat' body key (10 wider each way), an Eyes object with an eye and a lid, and a blend axis Shape: Almond (the base), Round (the eye 4 taller each way) and
// Hooded (the lid 3 lower); and a lid axis Heavy that moves the lid 1 lower
function face(): ModelContent {
  let c = addGroup(blank('Face'), newGroup('head', 'Head'))
  c = addObject(c, 'head', { id: 'oh', name: 'Head', layer: 'body', shapes: [] })
  c = addShape(c, 'oh', outline('skull', [[60, 20], [140, 20], [140, 120], [60, 120]], { morphs: { fat: [[-10, 0], [10, 0], [10, 0], [-10, 0]] } }))
  c = addObject(c, 'head', { id: 'oe', name: 'Eyes', layer: 'body', shapes: [] })
  c = addShape(c, 'oe', outline('eye', EYE, { morphs: { [formMorphKey('oe', 'shape', 'round')]: [[0, -4], [0, -4], [0, 4], [0, 4]] } }))
  c = addShape(c, 'oe', outline('lid', [[78, 46], [102, 46], [102, 50], [78, 50]], { morphs: { [formMorphKey('oe', 'shape', 'hooded')]: [[0, 3], [0, 3], [0, 3], [0, 3]], [formMorphKey('oe', 'weight', 'heavy')]: [[0, 1], [0, 1], [0, 1], [0, 1]] } }))
  const shape: ModelAxis = { id: 'shape', name: 'Shape', kind: 'blend', initial: 'almond', options: [{ id: 'almond', name: 'Almond', ovr: [] }, { id: 'round', name: 'Round', ovr: [] }, { id: 'hooded', name: 'Hooded', ovr: [] }] }
  const weight: ModelAxis = { id: 'weight', name: 'Weight', kind: 'blend', initial: 'fine', options: [{ id: 'fine', name: 'Fine', ovr: [] }, { id: 'heavy', name: 'Heavy', ovr: [] }] }
  return { ...c, objects: c.objects.map(o => (o.id === 'oe' ? { ...o, axes: [shape, weight] } : o)), ranges: [slider('fat', [morph('fat')])] }
}

describe('a blend axis', () => {
  it('moves the base’s points by its chosen form, by as much as its amount says', () => {
    const c = face()
    expect(drawn(solve(c), 'eye')).toEqual(EYE)
    expect(drawn(solve(c, {}, 'front', { forms: { 'oe.shape': 'round' } }), 'eye')).toEqual([[80, 46], [100, 46], [100, 64], [80, 64]])
    expect(drawn(solve(c, {}, 'front', { forms: { 'oe.shape': 'round' }, amounts: { 'oe.shape': 50 } }), 'eye')).toEqual([[80, 48], [100, 48], [100, 62], [80, 62]])
    // the base shows the shape as drawn, whatever the amount
    expect(formShares(c, { 'oe.shape': 'almond' }, { 'oe.shape': 40 }).size).toBe(0)
  })
  it('adds up with another blend axis moving the same shape, and with the body sliders', () => {
    const c = face()
    const both = solve(c, {}, 'front', { forms: { 'oe.shape': 'hooded', 'oe.weight': 'heavy' } })
    expect(drawn(both, 'lid')[0]).toEqual([78, 50])
    // the body slider moves the skull; the eye, which has no body key, follows the points nearest it, and the form on top
    const fat = solve(c, { fat: 100 }, 'front', { forms: { 'oe.shape': 'round' } })
    expect(drawn(fat, 'skull')[0]).toEqual([50, 20])
    const eye = drawn(fat, 'eye'), plain = drawn(solve(c, { fat: 100 }), 'eye')
    expect(eye[0][1]).toBeCloseTo(plain[0][1] - 4, 5)
    expect(plain[0][0]).not.toBe(80)
  })
  it('edits the form chosen, not the base, and keeps its points', () => {
    const c = face()
    expect(editTarget(c.objects.find(o => o.id === 'oe')!, { 'oe.shape': 'round' })?.form.id).toBe('round')
    expect(editTarget(c.objects.find(o => o.id === 'oe')!, { 'oe.shape': 'almond' })).toBeNull()
    // the canvas shows Round at half: moving a point 1 up is 2 up in the form
    const from = [{ x: 80, y: 48 }, { x: 100, y: 48 }, { x: 100, y: 62 }, { x: 80, y: 62 }]
    const to = [{ x: 80, y: 47 }, ...from.slice(1)]
    const next = must(setBlendMoves(c, 'oe', 'shape', 'round', 'eye', from, to, 0.5))
    expect(next.shapes.find(s => s.id === 'eye')!.morphs![formMorphKey('oe', 'shape', 'round')][0]).toEqual([0, -6])
    expect(blendMoved(next, 'oe', 'shape', 'round', 'eye')).toEqual({ moved: 4, of: 4 })
    expect(refused(setBlendMoves(c, 'oe', 'shape', 'round', 'eye', from, [...to, { x: 90, y: 70 }], 1))).toMatch(/keeps the points of the base/)
    expect(refused(setBlendMoves(c, 'oe', 'shape', 'almond', 'eye', from, to, 1))).toMatch(/base/)
    // at the side, the form starts from the front's moves up and down
    const side = must(setBlendMoves(c, 'oe', 'shape', 'round', 'eye', from, from, 1, 90))
    expect(side.shapes.find(s => s.id === 'eye')!.morphs![`${formMorphKey('oe', 'shape', 'round')}.a90`]).toEqual([[0, -4], [0, -4], [0, 4], [0, 4]])
    expect(formDrawn(side, side.objects.find(o => o.id === 'oe')!, side.objects.find(o => o.id === 'oe')!.axes![0], side.objects.find(o => o.id === 'oe')!.axes![0].options[1])).toEqual({ front: true, side: true })
    // back to the base takes its moves away everywhere
    const back = must(clearBlendShape(side, 'oe', 'shape', 'round', 'eye'))
    expect(back.shapes.find(s => s.id === 'eye')!.morphs).toBeNull()
  })
  it('keeps its base, copies a form’s moves, and takes the moves away with a form or the axis', () => {
    const c = face()
    expect(refused(removeForm(c, 'oe', 'shape', 'almond'))).toMatch(/base/)
    const copied = copyForm(c, 'oe', 'shape', 'round', p => `${p}x`)
    const id = (copied as { formId?: string }).formId!
    const withCopy = must(copied)
    expect(withCopy.shapes.find(s => s.id === 'eye')!.morphs![formMorphKey('oe', 'shape', id)]).toEqual([[0, -4], [0, -4], [0, 4], [0, 4]])
    expect(withCopy.objects.find(o => o.id === 'oe')!.axes![0].options.map(f => f.name)).toEqual(['Almond', 'Round', 'Copy of Round', 'Hooded'])
    const gone = must(removeForm(withCopy, 'oe', 'shape', 'round'))
    expect(Object.keys(gone.shapes.find(s => s.id === 'eye')!.morphs!)).toEqual([formMorphKey('oe', 'shape', id)])
    const noAxis = removeAxis(c, 'oe', 'shape')
    expect(noAxis.shapes.find(s => s.id === 'eye')!.morphs).toBeNull()
    expect(Object.keys(noAxis.shapes.find(s => s.id === 'lid')!.morphs!)).toEqual([formMorphKey('oe', 'weight', 'heavy')])
  })
  it('turns into a swap axis and back, the moves becoming outlines and the outlines moves', () => {
    const c = face()
    const swap = must(setAxisKind(c, 'oe', 'shape', 'swap'))
    const axis = swap.objects.find(o => o.id === 'oe')!.axes![0]
    expect(axis.kind).toBeUndefined()
    expect(axis.options[1].ovr[0].pts.map(p => [p.x, p.y])).toEqual([[80, 46], [100, 46], [100, 64], [80, 64]])
    expect(swap.shapes.find(s => s.id === 'eye')!.morphs).toBeNull()
    expect(drawn(solve(swap, {}, 'front', { forms: { 'oe.shape': 'round' } }), 'eye')).toEqual([[80, 46], [100, 46], [100, 64], [80, 64]])
    const blend = must(setAxisKind(swap, 'oe', 'shape', 'blend'))
    expect(blend.shapes.find(s => s.id === 'eye')!.morphs![formMorphKey('oe', 'shape', 'round')]).toEqual([[0, -4], [0, -4], [0, 4], [0, 4]])
    expect(publishFaults(normalizeContent(blend)).filter(f => /blend/.test(f))).toEqual([])
    // an outline with other points cannot become moves
    const odd = must(setOverride(swap, 'oe', 'shape', 'round', 'eye', [{ x: 1, y: 1, m: 's' }, { x: 5, y: 1, m: 's' }, { x: 5, y: 5, m: 's' }]))
    expect(refused(setAxisKind(odd, 'oe', 'shape', 'blend'))).toMatch(/3 points, not its 4/)
  })
  it('is written with its kind, and kept through the repair', () => {
    const c = normalizeContent(face())
    expect(c.objects.find(o => o.id === 'oe')!.axes![0].kind).toBe('blend')
    expect(c.shapes.find(s => s.id === 'eye')!.morphs![formMorphKey('oe', 'shape', 'round')]).toBeTruthy()
  })
})

// a Hair object with a cap shown in every style, and a fringe and a long back that two styles own
function hair(): ModelContent {
  let c = addGroup(blank('Hair'), newGroup('head', 'Head'))
  c = addObject(c, 'head', { id: 'ohair', name: 'Hair', layer: 'hair', shapes: [] })
  c = addShape(c, 'ohair', outline('cap', [[70, 10], [130, 10], [130, 20], [70, 20]]))
  c = addShape(c, 'ohair', outline('fringe', [[70, 20], [130, 20], [130, 30], [70, 30]]))
  c = addShape(c, 'ohair', outline('long', [[60, 20], [140, 20], [140, 150], [60, 150]], { z: -10 }))
  const style: ModelAxis = { id: 'style', name: 'Style', initial: 'bob', options: [{ id: 'crop', name: 'Crop', ovr: [] }, { id: 'bob', name: 'Bob', ovr: [], own: ['fringe'] }, { id: 'longf', name: 'Long', ovr: [], own: ['fringe', 'long'] }] }
  return { ...c, objects: c.objects.map(o => (o.id === 'ohair' ? { ...o, axes: [style] } : o)) }
}
const shown = (s: Solved, id: string) => s.shapes[id].local.length > 0

describe('a swap axis', () => {
  it('shows the shapes a form owns only while it is chosen, and the others in every form', () => {
    const c = hair()
    const bob = solve(c), crop = solve(c, {}, 'front', { forms: { 'ohair.style': 'crop' } }), long = solve(c, {}, 'front', { forms: { 'ohair.style': 'longf' } })
    expect([shown(bob, 'cap'), shown(bob, 'fringe'), shown(bob, 'long')]).toEqual([true, true, false])
    expect([shown(crop, 'cap'), shown(crop, 'fringe'), shown(crop, 'long')]).toEqual([true, false, false])
    expect([shown(long, 'cap'), shown(long, 'fringe'), shown(long, 'long')]).toEqual([true, true, true])
  })
  it('owns a shape or lets it go, a shape in one swap axis at most', () => {
    let c = hair()
    c = must(setOwn(c, 'ohair', 'style', 'crop', 'cap', true))
    expect(shown(solve(c), 'cap')).toBe(false)
    c = must(setOwn(c, 'ohair', 'style', 'crop', 'cap', false))
    expect(c.objects.find(o => o.id === 'ohair')!.axes![0].options[0].own).toBeUndefined()
    const second = addAxis(c, 'ohair', 'Length', p => `${p}2`)
    c = must(second)
    const axisId = (second as { axisId?: string }).axisId!, formId = c.objects.find(o => o.id === 'ohair')!.axes![1].options[0].id
    expect(refused(setOwn(c, 'ohair', axisId, formId, 'fringe', true))).toMatch(/one swap axis at most/)
    expect(refused(setOverride(c, 'ohair', axisId, formId, 'long', [{ x: 1, y: 1, m: 's' }, { x: 5, y: 1, m: 's' }, { x: 5, y: 5, m: 's' }]))).toMatch(/one swap axis at most/)
    // the cap is in no swap axis yet: the second axis may give it an outline
    expect(setOverride(c, 'ohair', axisId, formId, 'cap', [{ x: 1, y: 1, m: 's' }, { x: 5, y: 1, m: 's' }, { x: 5, y: 5, m: 's' }]).ok).toBe(true)
  })
  it('carries what follows a shape whenever its outline keeps the shape’s points, with no switch', () => {
    const c = hair()
    const o = c.objects.find(x => x.id === 'ohair')!
    const kept = must(setOverride(c, 'ohair', 'style', 'bob', 'cap', [{ x: 60, y: 10, m: 's' }, { x: 140, y: 10, m: 's' }, { x: 140, y: 22, m: 's' }, { x: 60, y: 22, m: 's' }]))
    expect(carriesOutline(kept.objects.find(x => x.id === 'ohair')!, kept.shapes.find(s => s.id === 'cap')!, {})).toBe(true)
    expect(o.axes![0].carry).toBeUndefined()
  })
})

describe('a shape with no body keys of its own', () => {
  it('follows the body as the points nearest it move, and so counts as moved by the body sliders', () => {
    const c = face()
    const at = drawn(solve(c, { fat: 100 }), 'eye')
    expect(at).not.toEqual(EYE)
    expect(isPointDriven(c, { fat: 50 }, 'eye')).toBe(true)
    expect(isPointDriven(c, {}, 'eye')).toBe(false)
  })
})

describe('Roll', () => {
  it('leaves a locked axis as it is and rolls an amount for a blend form', () => {
    const c = face()
    for (let seed = 1; seed < 12; seed++) {
      const r = rollLook(c, seededRng(seed), { genre: null, locks: ['oe.weight'], forms: { 'oe.weight': 'heavy' }, choices: {}, palette: [] })
      expect(r.forms['oe.weight']).toBe('heavy')
      const f = r.forms['oe.shape']
      if (f === 'almond') expect(r.amounts['oe.shape']).toBeUndefined()
      else { expect(r.amounts['oe.shape']).toBeGreaterThanOrEqual(40); expect(r.amounts['oe.shape']).toBeLessThanOrEqual(100) }
    }
  })
})
