import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { ModelContent } from '../../../../../api/types'
import { normalizeContent, objectById } from '../modelContent'
import type { Colouring } from './colour'
import { automaticFolds, deleteFold, foldRows, garmentFolds, keepFold, moveFold, restoreFold, type Fold } from './folds'
import { addGarment, withGarment } from './garments'
import { paintShapes } from './paint'
import { poseOf, setJointSetting } from './pivots'
import { solve, type View } from './rig'

// Folds (slice 9f-5): placed from the garment as it is drawn (posed, turned, hanging), by cause, with the admin's changes kept by their ids.
vi.setConfig({ testTimeout: 120000 })

const seed = JSON.parse(readFileSync(new URL('../../../../../../../backend/app/seed/body_templates.json', import.meta.url), 'utf-8')) as { templates: Array<{ id: string; content: ModelContent }> }
const tpl = (id: string) => normalizeContent(seed.templates.find(t => t.id === id)!.content)
let n = 0
const make = (p: string) => `${p}_f${++n}`
function dress(body: string, kinds: string[]): { c: ModelContent; ids: string[] } {
  let c = tpl(body)
  const ids: string[] = []
  for (const k of kinds) { const r = addGarment(c, k, make); if ('refused' in r) throw new Error(r.refused); c = r.content; ids.push(r.objectId) }
  return { c, ids }
}
// the left elbow and knee bent
function bent(c: ModelContent, elbow = 80, knee = -45): ModelContent {
  let out = c
  for (const j of poseOf(c).joints.values()) if (!j.twin && (j.kind === 'elbow' || j.kind === 'knee')) out = setJointSetting(out, j.shape, j.i, 'turn', j.kind === 'elbow' ? elbow : knee)
  return out
}
const foldsOf = (c: ModelContent, view: View = 'front'): Fold[] => [...garmentFolds(c, solve(c, {}, view), () => '#5b7fb0').values()].flat()
const of = (c: ModelContent, oid: string, list: Fold[]) => list.filter(f => objectById(c, oid)!.shapes.includes(f.shape))

describe('folds from the pose', () => {
  const { c, ids: [shirt] } = dress('man', ['shirt'])
  it('has no bends while the arms hang straight', () => {
    expect(foldsOf(c).filter(f => f.cause === 'bend')).toEqual([])
  })
  it('zigzags in the crook of a bent elbow, a half-lock past 100° and spirals down the forearm past 40°', () => {
    const b = bent(c, 80)
    const bends = of(b, shirt, foldsOf(b)).filter(f => f.cause === 'bend')
    expect(bends.some(f => f.kind === 'zigzag')).toBe(true)
    expect(bends.some(f => f.kind === 'spiral')).toBe(true)
    expect(bends.some(f => f.kind === 'halfLock')).toBe(false)
    expect(bends.every(f => f.where === 'the left elbow')).toBe(true)
    const locked = of(bent(c, 120), shirt, foldsOf(bent(c, 120))).filter(f => f.cause === 'bend')
    expect(locked.some(f => f.kind === 'halfLock')).toBe(true)
    // each is a soft line with a path, a shade of the cloth
    for (const f of bends) { expect(f.pts.length).toBeGreaterThanOrEqual(2); expect(f.d).toMatch(/^M/); expect(f.colour).not.toBe('#5b7fb0') }
  })
  it('places them again when the figure turns', () => {
    const b = bent(c, 80)
    const front = of(b, shirt, foldsOf(b, 'front')).filter(f => f.cause === 'bend'), side = of(b, shirt, foldsOf(b, 90)).filter(f => f.cause === 'bend')
    expect(side.length).toBeGreaterThan(0)
    expect(side[0].id).toBe(front[0].id)
    expect(side[0].pts).not.toEqual(front[0].pts)
  })
  it('pulls from the button of a jacket (two lines at Regular, more the tighter it is)', () => {
    const j = dress('man', ['jacket'])
    expect(foldsOf(j.c).filter(f => f.cause === 'pull')).toHaveLength(2)
  })
  it('hangs: pipe folds rising from a skirt’s hem', () => {
    const s = dress('woman', ['alineSkirt'])
    const pipes = foldsOf(s.c).filter(f => f.cause === 'hang')
    expect(pipes.length).toBeGreaterThan(2)
    expect(pipes.every(f => f.kind === 'pipe' && f.pts[2][1] < f.pts[0][1])).toBe(true)
  })
  it('gathers under a belt and at a long trouser hem', () => {
    const t = dress('man', ['trousers', 'belt'])
    const gathered = foldsOf(t.c).filter(f => f.cause === 'gather')
    expect(gathered.some(f => f.where === 'under the belt')).toBe(true)
    expect(gathered.some(f => f.where === 'the trouser hem' && f.kind === 'inert')).toBe(true)
  })
  it('places only the causes chosen, and none with folds off', () => {
    const t = dress('man', ['trousers', 'belt'])
    const noGather = withGarment(t.c, t.ids[0], g => ({ ...g, causes: ['bend', 'hang', 'pull'] }))
    expect(of(noGather, t.ids[0], foldsOf(noGather)).filter(f => f.cause === 'gather')).toEqual([])
    const off = withGarment(t.c, t.ids[0], g => ({ ...g, folds: false }))
    expect(of(off, t.ids[0], foldsOf(off))).toEqual([])
  })
  it('draws deeper folds wider and stronger', () => {
    const j = dress('man', ['jacket'])
    const shallow = withGarment(j.c, j.ids[0], g => ({ ...g, depth: 10 })), deep = withGarment(j.c, j.ids[0], g => ({ ...g, depth: 90 }))
    const a = foldsOf(shallow)[0], b = foldsOf(deep)[0]
    expect(b.w).toBeGreaterThan(a.w)
    expect(b.alpha).toBeGreaterThan(a.alpha)
  })
})

describe('the admin’s changes to folds', () => {
  const { c, ids: [jacket] } = dress('man', ['jacket'])
  const first = foldsOf(c)[0]
  it('leaves a deleted fold out and brings it back', () => {
    const del = withGarment(c, jacket, g => deleteFold(g, first.id))
    expect(foldsOf(del).some(f => f.id === first.id)).toBe(false)
    const back = withGarment(del, jacket, g => restoreFold(g, first.id))
    expect(foldsOf(back).some(f => f.id === first.id)).toBe(true)
  })
  it('keeps a moved fold’s offset on the cloth', () => {
    const moved = withGarment(c, jacket, g => moveFold(g, first.id, 3, -2))
    const f = foldsOf(moved).find(x => x.id === first.id)!
    expect(f.moved).toBe(true)
    expect(f.pts[0][0]).toBeCloseTo(first.pts[0][0] + 3, 1)
    expect(f.pts[0][1]).toBeCloseTo(first.pts[0][1] - 2, 1)
  })
  it('holds a kept fold as it was drawn while the pose stays near', () => {
    const kept = withGarment(c, jacket, g => keepFold(g, { id: first.id, pts: first.pts.map(p => [p[0] + 1, p[1]] as [number, number]) }))
    const f = foldsOf(kept).find(x => x.id === first.id)!
    expect(f.kept).toBe(true)
    expect(f.pts[0][0]).toBeCloseTo(first.pts[0][0] + 1, 1)
  })
  it('lists the folds by name with what was done to them, the deleted ones too; Back to automatic forgets every change', () => {
    let e = withGarment(c, jacket, g => deleteFold(g, first.id))
    e = withGarment(e, jacket, g => moveFold(g, foldsOf(c)[1].id, 2, 0))
    const rows = foldRows(e, solve(e, {}, 'front'), jacket)
    expect(rows.find(r => r.id === first.id)!.status).toBe('deleted')
    expect(rows.find(r => r.id === foldsOf(c)[1].id)!.status).toBe('moved')
    expect(rows[0].name).toMatch(/^(Tension|Gather|Inert|Zigzag|Pipe) 1$/)
    const auto = withGarment(e, jacket, automaticFolds)
    expect(foldRows(auto, solve(auto, {}, 'front'), jacket).every(r => r.status === 'auto')).toBe(true)
  })
  it('are painted with their garment’s shapes', () => {
    const items = paintShapes(c, solve(c, {}, 'front'), { palette: [], choices: {} } as Colouring)
    expect(items.some(i => (i.folds ?? []).length > 0)).toBe(true)
  })
})
