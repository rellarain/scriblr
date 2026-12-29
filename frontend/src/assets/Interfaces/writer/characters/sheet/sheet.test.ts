import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { CharacterDoc, CharacterState, CreatorLook, OutlineNode, PlotNode, TimeSystem } from '../../../../../api/types'
import { newPoint } from '../../plotFields'
import { choose, defaultLook, lookOf, setColour } from '../creator/look'
import { starterLibrary } from '../creator/starterSet'
import { emptyStory, lookAtPoint, storyPoints, withLookAt } from '../story'
import { ageAt } from './age'
import { AREAS, LOOK_AREAS, SETS, areaOf, areaOfField, fieldId, hasSomething, sameIn, valueOf, withValue } from './areas'
import { bandOf, holdOf, keptParts, pinned, readingOf, saidAt, withSaid } from './canon'
import { FIRST, addForm, addFormLooking, changedAreas, clearArea, editForm, formAt, formName, formsOf, lookOfForm, normalizeForms, sourceOf } from './forms'
import { candidates, readerLooks, steerOf, takeAreas, areasOfSet } from './rolls'
import { madePoints, syncSheet, wantedPoints } from './sync'

const lib = starterLibrary()
const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, order: number): OutlineNode => ({ id, kind, parentId, order, title: id } as unknown as OutlineNode)
const OUTLINE: OutlineNode[] = [node('book', 'book', null, 0), node('ch1', 'chapter', 'book', 0), node('s1', 'scene', 'ch1', 0), node('ch2', 'chapter', 'book', 1), node('ch3', 'chapter', 'book', 2), node('ch4', 'chapter', 'book', 3)]
const points = storyPoints(OUTLINE)
const byId = new Map(OUTLINE.map(n => [n.id, n]))
const base: CreatorLook = { ...defaultLook(), parts: { ...defaultLook().parts, hair: ['hair.shoulderwavy'], outer: ['outer.longcoat'] }, colours: { skin: '#e3b792', hair: '#8a3b1e', eyes: '#4f7a4a' }, partColours: { 'outer.longcoat': '#2f4a5a' } }
const docOf = (states: CharacterState[] = [], look: CreatorLook = base): CharacterDoc => ({ schemaVersion: 2, id: 'chr_ada', name: 'Ada Marsh', order: 0, updatedAt: '', creatorLook: look, ...emptyStory(), states })
const form = (id: string, at: string, extra: Partial<CharacterState> = {}): CharacterState => ({ id, at, storyTime: '', mood: '', goal: '', where: '', note: '', inventory: [], ...extra })
const area = (id: string) => areaOf(id)!
// A doc with a form at ch2 (hair cropped, a scar) and one at ch4 (grey hair).
function story(): CharacterDoc {
  let doc = docOf([form('s1', 'ch2', { name: 'After the wreck' }), form('s2', 'ch4')])
  doc = editForm(doc, points, 's1', l => choose(choose(l, 'hair', 'hair.crop'), 'marks', 'marks.scar'))
  return editForm(doc, points, 's2', l => setColour(l, 'hair', '#8d8f93'))
}

describe('a character\'s areas', () => {
  it('are the backend\'s list, in its order', () => {
    const python = readFileSync(path.resolve(__dirname, '../../../../../../../backend/app/storage/character_areas.py'), 'utf-8')
    const sets = [...python.slice(python.indexOf('SETS = ['), python.indexOf('class Area')).matchAll(/\("([^"]+)", "([^"]+)"\)/g)].map(m => ({ id: m[1], name: m[2] }))
    expect(sets).toEqual(SETS)
    const listed = [...python.slice(python.indexOf('AREAS = ['), python.indexOf('AREA_IDS')).matchAll(/Area\("([^"]+)", "([^"]+)", "([^"]+)"(, True)?(?:, "(here)")?\)/g)]
    expect(listed.map(m => ({ id: m[1], set: m[2], name: m[3], look: !!m[4], hold: m[5] ?? 'on' }))).toEqual(AREAS.map(a => ({ id: a.id, set: a.set, name: a.name, look: a.look, hold: a.hold })))
    expect(areaOfField(fieldId('hair-colour'))?.name).toBe('Hair colour')
    expect(areaOfField('el-character-f-rank')).toBeUndefined()
  })

  it('read a part of a look and put it into another', () => {
    const other: CreatorLook = { ...defaultLook(), colours: { skin: '#5a3a24', hair: '#111111', eyes: '#3f5d73' } }
    expect(valueOf(base, area('eyes'))).toEqual({ parts: { eyes: ['eyes.almond'] }, colours: { eyes: '#4f7a4a' } })
    expect(valueOf(base, area('eyes'), ['colour'])).toEqual({ colours: { eyes: '#4f7a4a' } })
    const took = withValue(other, area('eyes'), valueOf(base, area('eyes'), ['colour']), ['colour'])
    expect(took.colours).toEqual({ skin: '#5a3a24', hair: '#111111', eyes: '#4f7a4a' })
    // A garment comes with its own colour; taken off, its colour goes with it.
    const coat = withValue(other, area('outerwear'), valueOf(base, area('outerwear')))
    expect([coat.parts.outer, coat.partColours]).toEqual([['outer.longcoat'], { 'outer.longcoat': '#2f4a5a' }])
    expect(withValue(coat, area('outerwear'), valueOf(other, area('outerwear'))).partColours).toEqual({})
    expect(sameIn(base, coat, area('outerwear')) && !sameIn(base, other, area('outerwear'))).toBe(true)
    // What has something to speak of.
    expect([hasSomething(base, area('outerwear')), hasSomething(other, area('outerwear')), hasSomething(base, area('facial-hair')), hasSomething(base, area('eyes')), hasSomething(base, area('role'))]).toEqual([true, false, false, true, false])
  })
})

describe('forms', () => {
  it('keep only what they change, and a later form builds on the ones before it', () => {
    const doc = story()
    expect(doc.states[0].changes).toEqual({ hairstyle: { parts: { hair: ['hair.crop'] } }, marks: { parts: { marks: ['marks.scar'] } } })
    expect(doc.states[1].changes).toEqual({ 'hair-colour': { colours: { hair: '#8d8f93' } } })
    const last = lookOfForm(doc, points, 's2')
    expect([last.parts.hair, last.parts.marks, last.colours.hair, last.parts.outer]).toEqual([['hair.crop'], ['marks.scar'], '#8d8f93', ['outer.longcoat']])
    expect(changedAreas(doc, points, 's1').map(a => a.id)).toEqual(['marks', 'hairstyle'])
    expect(changedAreas(doc, points, FIRST).map(a => a.id)).toContain('outerwear')
    expect(changedAreas(doc, points, FIRST).map(a => a.id)).not.toContain('facial-hair')
    // A change to the first form shows in every form that does not change that area.
    const eyes = editForm(doc, points, FIRST, l => setColour(l, 'eyes', '#3f5d73'))
    expect(lookOfForm(eyes, points, 's2').colours.eyes).toBe('#3f5d73')
    // Changed back to what it was, it is no change; cleared, it is as the form before has it.
    expect(editForm(doc, points, 's2', l => setColour(l, 'hair', '#8a3b1e')).states[1].changes).toEqual({})
    expect(lookOfForm(clearArea(doc, points, 's1', 'hairstyle'), points, 's2').parts.hair).toEqual(['hair.shoulderwavy'])
    expect([sourceOf(doc, points, 's2', area('hairstyle')), sourceOf(doc, points, 's2', area('eyes')), sourceOf(doc, points, 's2', area('hair-colour'))]).toEqual(['s1', FIRST, 's2'])
  })

  it('stand in the story\'s order, or outside it', () => {
    let doc = story()
    const made = addFormLooking(doc, points, 'At nine', choose(base, 'hair', 'hair.pigtails'))
    doc = made.doc
    expect(formsOf(doc, points).story.map(s => s.id)).toEqual(['s1', 's2'])
    expect(formsOf(doc, points).outside.map(s => s.id)).toEqual([made.id])
    // One outside the story is the first form with its own changes: it has no scar.
    expect([lookOfForm(doc, points, made.id!).parts.hair, lookOfForm(doc, points, made.id!).parts.marks ?? []]).toEqual([['hair.pigtails'], []])
    expect([formName(doc, points, FIRST), formName(doc, points, 's1'), formName(doc, points, 's2'), formName(doc, points, made.id!)]).toEqual(['At the start', 'After the wreck', 'ch4', 'At nine'])
    // Where the story is at a point: the last form that begins at or before it.
    expect([formAt(doc, points, 'ch1'), formAt(doc, points, 'ch3')?.id, formAt(doc, points, 'ch4')?.id]).toEqual([null, 's1', 's2'])
    expect(lookAtPoint(doc, points, 'ch3').look.parts.hair).toEqual(['hair.crop'])
    expect(lookAtPoint(doc, points, '').look.parts.hair).toEqual(['hair.shoulderwavy'])
    // A look changed at a point makes a form there.
    const at3 = withLookAt(doc, points, 'ch3', l => choose(l, 'outer', null))
    const fresh = at3.states.find(s => s.at === 'ch3')!
    expect(fresh.changes).toEqual({ outerwear: { parts: { outer: [] } } })
    expect(lookAtPoint(at3, points, 'ch4').look.parts.outer).toEqual([])
    expect(addForm(doc, { at: 'ch1', name: 'x' }).doc.states).toHaveLength(4)
  })

  it('made before, with a whole copy of the look, become changes and look as they did', () => {
    const cropped = choose(base, 'hair', 'hair.crop')
    const old = docOf([form('s2', 'ch4', { creatorLook: setColour(cropped, 'hair', '#8d8f93') }), form('s1', 'ch2', { creatorLook: cropped, mood: 'wary' })])
    const before = ['s1', 's2'].map(id => lookOfForm(old, points, id))
    const doc = normalizeForms(old, points)
    expect(doc.states.every(s => !s.creatorLook)).toBe(true)
    expect(doc.states.find(s => s.id === 's1')!.changes).toEqual({ hairstyle: { parts: { hair: ['hair.crop'] } } })
    expect(doc.states.find(s => s.id === 's2')!.changes).toEqual({ 'hair-colour': { colours: { hair: '#8d8f93' } } })
    expect(['s1', 's2'].map(id => lookOfForm(doc, points, id))).toEqual(before)
    expect(doc.states.find(s => s.id === 's1')!.mood).toBe('wary')
    expect(normalizeForms(doc, points)).toBe(doc)
  })
})

describe('the plotpoints of a look', () => {
  const line: PlotNode = { id: 'pl', kind: 'plotline', parentId: null, order: 0, title: 'Ada Marsh', body: '', sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null, characterId: 'chr_ada' }
  let n = 0
  const makeId = (p: string) => `${p}-${(n += 1)}`

  it('are one for every area of the first form, and one for each area a later form changes', () => {
    const wanted = wantedPoints(lib, story(), points)
    const of = (f: string) => wanted.filter(w => w.form === f).map(w => w.area)
    expect(of(FIRST)).toEqual(LOOK_AREAS.filter(a => hasSomething(base, a)).map(a => a.id))
    expect(of('s1')).toEqual(['marks', 'hairstyle'])
    expect(of('s2')).toEqual(['hair-colour'])
    const said = (f: string, a: string) => wanted.find(w => w.form === f && w.area === a)!
    expect([said(FIRST, 'eyes').title, said(FIRST, 'eyes').body]).toEqual(['Green almond eyes', 'Almond eyes, green.'])
    expect(said('s1', 'marks').title).toBe('A scar')
    expect(said('s2', 'hair-colour').title).toMatch(/hair$/)
    expect(wanted.every(w => w.title.length <= 50 && w.body.length <= 255)).toBe(true)
  })

  it('follow the look, and keep what is in the story when the look moves on', () => {
    const doc = story()
    let nodes = syncSheet([line], 'pl', wantedPoints(lib, doc, points), makeId)
    const count = madePoints(nodes, 'pl').length
    expect(count).toBe(wantedPoints(lib, doc, points).length)
    expect(syncSheet(nodes, 'pl', wantedPoints(lib, doc, points), makeId)).toBe(nodes)
    const hair = madePoints(nodes, 'pl').find(p => p.trait!.form === 's1' && p.fieldId === fieldId('hairstyle'))!
    const scar = madePoints(nodes, 'pl').find(p => p.trait!.form === 's1' && p.fieldId === fieldId('marks'))!
    // The scar is placed in the story; a note the writer wrote sits in the same field.
    nodes = nodes.map(p => (p.id === scar.id ? { ...p, placements: [{ id: 'x', targetId: 'ch2', paragraphIndex: null, awareness: null }] } : p))
    nodes = [...nodes, newPoint(nodes, 'pl', fieldId('hairstyle'), 'mine', { title: 'Always tied back', trait: { form: FIRST } })]
    // The hairstyle changes again in that form: its plotpoint is renamed. The form then loses both changes: the hair's goes, the scar's stays as the writer's own.
    const bob = editForm(doc, points, 's1', l => choose(l, 'hair', 'hair.bob'))
    nodes = syncSheet(nodes, 'pl', wantedPoints(lib, bob, points), makeId)
    expect(nodes.find(p => p.id === hair.id)!.title).not.toBe(hair.title)
    const bare = clearArea(clearArea(bob, points, 's1', 'hairstyle'), points, 's1', 'marks')
    nodes = syncSheet(nodes, 'pl', wantedPoints(lib, bare, points), makeId)
    expect(nodes.some(p => p.id === hair.id)).toBe(false)
    expect(nodes.find(p => p.id === scar.id)!.trait).toEqual({ form: 's1', made: false })
    expect(nodes.find(p => p.id === 'mine')!.title).toBe('Always tied back')
  })
})

describe('canon', () => {
  const line: PlotNode = { id: 'pl', kind: 'plotline', parentId: null, order: 0, title: 'Ada Marsh', body: '', sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null, characterId: 'chr_ada' }
  const doc = story()
  let k = 0
  const all = syncSheet([line], 'pl', wantedPoints(lib, doc, points), p => `${p}-${(k += 1)}`)
  const find = (f: string, a: string) => madePoints(all, 'pl').find(p => p.trait!.form === f && p.fieldId === fieldId(a))!
  const place = (p: PlotNode, targets: string[], extra: Partial<PlotNode['trait'] & object> = {}, hidden = false): PlotNode =>
    ({ ...p, trait: { ...p.trait!, ...extra }, placements: targets.map(t => ({ id: `${p.id}@${t}`, targetId: t, paragraphIndex: null, awareness: null, ...(hidden ? { readerKnows: false } : {}) })) })
  const r = readingOf(OUTLINE)
  const sheet: PlotNode[] = [
    place(find(FIRST, 'hair-colour'), ['ch1']), place(find(FIRST, 'hairstyle'), ['s1']), place(find('s1', 'hairstyle'), ['ch2']), place(find(FIRST, 'eyes'), ['ch1'], { stated: ['colour'] }),
    place(find(FIRST, 'height'), [], { lock: true }), place(find('s1', 'marks'), ['ch2'], {}, true), find(FIRST, 'outerwear'),
  ]

  it('marks a plotpoint by how it stands in the story', () => {
    expect(sheet.map(p => bandOf(p, byId))).toEqual(['story', 'story', 'story', 'story', 'hand', 'hidden', ''])
    expect([holdOf(sheet[0], area('hair-colour')), holdOf(sheet[1], area('hairstyle')), holdOf({ ...sheet[1], trait: { ...sheet[1].trait!, holds: 'on' } }, area('hairstyle'))]).toEqual(['on', 'here', 'on'])
  })

  it('knows what the reader has been told by a point, and for how long it holds', () => {
    const at = (p: string | null, told = true) => saidAt(sheet, byId, r, p, told)
    // Chapter 1: the hair's colour and style (said in its scene) and the eyes' colour only.
    expect([...at('ch1').keys()].sort()).toEqual(['eyes', 'hair-colour', 'hairstyle'])
    expect(at('ch1').get('eyes')![0].parts).toEqual(['colour'])
    // Chapter 2: the style said there is the cropped one; the scar is placed but the reader is not told.
    expect(at('ch2').get('hairstyle')![0].point.trait!.form).toBe('s1')
    expect(at('ch2').has('marks')).toBe(false)
    expect(at('ch2', false).has('marks')).toBe(true)
    // Chapter 3: a hairstyle holds only where it is placed; the colour holds on. A lock by hand never counts.
    expect([...at('ch3').keys()].sort()).toEqual(['eyes', 'hair-colour'])
    expect(pinned(at('ch3'))).toEqual({ said: 2, of: LOOK_AREAS.length })
    // What is said is put into a look part by part.
    const other: CreatorLook = { ...defaultLook(), colours: { skin: '#5a3a24', hair: '#111111', eyes: '#3f5d73' } }
    const told = withSaid(other, at('ch2'), doc, points)
    expect([told.colours.hair, told.colours.eyes, told.parts.hair, told.parts.eyes]).toEqual(['#8a3b1e', '#4f7a4a', ['hair.crop'], ['eyes.almond']])
    expect(withSaid({ ...other, parts: { ...other.parts, eyes: ['eyes.round'] } }, at('ch2'), doc, points).parts.eyes).toEqual(['eyes.round'])
  })

  it('keeps from a roll what is placed or locked', () => {
    const kept = keptParts(sheet, byId, FIRST, () => FIRST)
    expect([...kept.keys()].sort()).toEqual(['eyes', 'hair-colour', 'hairstyle', 'height'])
    expect(kept.get('eyes')).toEqual(['colour'])
    // In the later form, its own cropped hair is what is kept, not the first form's.
    const later = keptParts(sheet, byId, 's1', a => sourceOf(doc, points, 's1', a))
    expect([...later.keys()].sort()).toEqual(['eyes', 'hair-colour', 'hairstyle', 'height', 'marks'])
  })

  it('rolls readers\' versions around what they were told', () => {
    const truth = lookOfForm(doc, points, 's1')
    const said = saidAt(sheet, byId, r, 'ch2')
    const versions = readerLooks(lib, truth, said, doc, points, 7)
    expect(versions).toHaveLength(5)
    for (const v of versions) {
      expect([v.colours.hair, v.colours.eyes, v.parts.hair]).toEqual(['#8a3b1e', '#4f7a4a', ['hair.crop']])
      // (The body is the character's own, with no limb ending: the key is left off, as on a body that never had one.)
      const { limbs: _limbs, ...whole } = truth.body
      expect(v.body).toEqual(whole)
      expect(v.parts.facialHair ?? []).toEqual([])
    }
    // The rest differs from one reader to the next, and the same seed gives the same readers.
    expect(new Set(versions.map(v => JSON.stringify([v.parts.top, v.parts.nose, v.colours.skin]))).size).toBeGreaterThan(2)
    expect(readerLooks(lib, truth, said, doc, points, 7)).toEqual(versions)
  })
})

describe('brainstorming', () => {
  it('rolls candidates, keeping what is ticked and what is held', () => {
    const list = candidates(lib, base, { keep: ['face'], held: new Map([['hair-colour', ['colour']]]), seed: 3 })
    expect(list).toHaveLength(6)
    for (const c of list) {
      expect([c.parts.eyes, c.parts.nose, c.colours.eyes, c.colours.hair]).toEqual([base.parts.eyes, base.parts.nose, base.colours.eyes, '#8a3b1e'])
      expect(c.body.age).toBe(base.body.age)
    }
    expect(new Set(list.map(c => JSON.stringify(c.body))).size).toBeGreaterThan(2)
    expect(candidates(lib, base, { keep: ['body'], seed: 3 }).every(c => JSON.stringify(c.body) === JSON.stringify(base.body))).toBe(true)
  })

  it('is steered by a few words', () => {
    expect(steerOf('old sailor, tall, weathered, bearded').known).toEqual(['old', 'tall', 'bearded', 'weathered'])
    const list = candidates(lib, base, { keep: [], words: 'an old, tall, red-haired woman in a coat with glasses', seed: 5 })
    for (const c of list) {
      expect(c.body.age).toBe('older')
      expect(c.parts.outer?.[0]).toMatch(/coat/)
      expect(c.parts.accessory?.some(id => /glasses/.test(id))).toBe(true)
      expect((c.body.cm ?? 0) > 170).toBe(true)
    }
  })

  it('takes an area from one look onto another', () => {
    const other: CreatorLook = { ...defaultLook(), parts: { ...defaultLook().parts, top: [], bottom: [], dress: ['dress.shift'] } }
    const took = takeAreas(base, other, areasOfSet('clothes'))
    expect([took.parts.dress, took.parts.top, took.parts.bottom, took.parts.outer ?? []]).toEqual([['dress.shift'], [], [], []])
    expect(takeAreas(base, other, areasOfSet('hair')).parts.hair).toEqual(other.parts.hair)
    expect(lookOf({ creatorLook: took }).parts.eyes).toEqual(base.parts.eyes)
  })
})

describe('an age', () => {
  const unit = (id: string, holds: number) => ({ id, name: id, holds, start: 1 })
  const cal = { id: 'std', name: 'Standard', units: [{ id: 'year', name: 'year', start: 1 }, unit('month', 12), unit('day', 30)], baseLength: 24 } as unknown as TimeSystem
  it('is worked out from a birth date and a moment of the story', () => {
    const born = { system: 'std', values: { year: 1188, month: 3, day: 12 } }
    expect(ageAt([cal], born, { system: 'std', values: { year: 1217, month: 3, day: 12 } })).toBe(29)
    expect(ageAt([cal], born, { system: 'std', values: { year: 1217, month: 3, day: 11 } })).toBe(28)
    expect(ageAt([cal], born, { system: 'std', values: { year: 1218 } })).toBe(29)
    expect(ageAt([cal], born, null)).toBeNull()
    expect(ageAt([cal], { system: 'gone', values: { year: 1 } }, { system: 'std', values: { year: 9 } })).toBeNull()
  })
})
