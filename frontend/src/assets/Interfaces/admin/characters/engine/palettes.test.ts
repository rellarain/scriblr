import { describe, expect, it } from 'vitest'
import type { ModelContent, ModelShape } from '../../../../../api/types'
import { addGroup, addObject, addShape, newGroup, normalizeContent, publishFaults, starterContent } from '../modelContent'
import {
  addStandardSlots, dyeChanceFor, dyeColours, fitsScheme, hasOldGenres, hexHsl, isNeutral, naturalColours, nearestStep, paintLayer, rampLight, rampOf, rampShadow, rampShift, rampSteps,
  removeGenre, removeSlot, resolveColour, rollChoices, setAccentOf, setChance, setColourDye, setFollows, setFollowsDye, setUndertone, slotById, slotColour, stepChance, stepRamp,
  resetRamp, turnToward, undertoneHue, upgradeGenres, type Colouring, type SlotChoices,
} from './colour'
import { newShape } from './edit'
import { seededRng } from './previews'
import { lockedSlotIds, rollLook, slotLockKey } from './roll'
import type { Edit } from './rigEdit'
import { SKIN_RAMP, STANDARD_RAMP } from './standardColours'

// Slice 9f-4, palettes: the genres, the skin's undertone, a ramp per colour, dyes, eyebrows that follow the hair, the clothes' accent and its scheme, and Roll over all of it.

const must = (e: Edit): ModelContent => { if (!e.ok) throw new Error(e.reason); return e.content }
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h })
const shape = (c: ModelContent, id: string): ModelShape => c.shapes.find(s => s.id === id)!

// A face (skin), its eyebrow (painted from Eyebrows), the hair, a shirt (Clothes) and its trim (Accent).
function figure(): ModelContent {
  let c = starterContent('Adult')
  c = addGroup(c, newGroup('gH', 'Head')); c = addGroup(c, newGroup('gB', 'Body'))
  c = addObject(c, 'gH', { id: 'oF', name: 'Face', layer: 'body', shapes: [] })
  c = addShape(c, 'oF', { ...newShape('face', 'Face', 'oval', box(76, 20, 48, 56)), slot: 'k_skin' })
  c = addShape(c, 'oF', { ...newShape('cheek', 'Cheek', 'oval', box(80, 50, 10, 8)), slot: 'k_skin', tone: -1 })
  c = addObject(c, 'gH', { id: 'oB', name: 'Brow', layer: 'body', shapes: [] })
  c = addShape(c, 'oB', { ...newShape('brow', 'Brow', 'oval', box(84, 36, 12, 3)), slot: 'k_brow' })
  c = addObject(c, 'gH', { id: 'oH', name: 'Hair', layer: 'hair', shapes: [] })
  c = addShape(c, 'oH', { ...newShape('hair', 'Hair', 'oval', box(72, 10, 56, 30)), slot: 'k_hair' })
  c = addObject(c, 'gB', { id: 'oT', name: 'Shirt', layer: 'clothing', shapes: [] })
  c = addShape(c, 'oT', { ...newShape('shirt', 'Shirt', 'rounded', box(66, 86, 68, 70)), slot: 'k_cloth' })
  c = addShape(c, 'oT', { ...newShape('trim', 'Trim', 'rounded', box(90, 86, 20, 8)), slot: 'k_accent' })
  return c
}
const colouring = (c: ModelContent, choices: SlotChoices): Colouring => ({ palette: c.palette ?? [], choices })
const fill = (c: ModelContent, choices: SlotChoices, id: string) => paintLayer(c, colouring(c, choices), shape(c, id)).fill
const hsl = (hex: string) => { const [h, s, l] = hexHsl(hex); return { h, s, l } }

describe('the ramp', () => {
  it('lights a colour a little paler and toward gold, and shades it deeper, richer and (on skin) toward red', () => {
    const base = '#825c43', b = hsl(base)
    const light = hsl(rampLight(base, SKIN_RAMP)), shadow = hsl(rampShadow(base, SKIN_RAMP))
    expect(light.l).toBeCloseTo(b.l + 8, 0); expect(light.s).toBeCloseTo(b.s - 4, 0); expect(light.h).toBeCloseTo(b.h + 3, 0)
    expect(shadow.l).toBeCloseTo(b.l - 7, 0); expect(shadow.s).toBeCloseTo(b.s + 10, 0); expect(shadow.h).toBeCloseTo(b.h - 8, 0)
    // the standard ramp does not turn a shadow
    expect(hsl(rampShadow(base, STANDARD_RAMP)).h).toBeCloseTo(b.h, 0)
    expect(rampSteps(base, SKIN_RAMP).base).toBe(base)
  })
  it('only lightens or darkens a gray, and holds the lightness to 2..98', () => {
    const g = hsl(rampShadow('#808080', SKIN_RAMP))
    expect(g.s).toBe(0); expect(g.l).toBeCloseTo(50.2 - 7, 0)
    expect(hsl(rampShift('#fafafa', STANDARD_RAMP, 3)).l).toBe(98)
    expect(hsl(rampShift('#050505', STANDARD_RAMP, -3)).l).toBe(2)
  })
  it('turns a hue toward another the short way, never past it', () => {
    expect(turnToward(30, 45, 8)).toBe(38)
    expect(turnToward(42, 45, 8)).toBe(45)
    expect(turnToward(10, 350, 8)).toBe(2)
    expect(turnToward(220, 45, 3)).toBe(217)
    expect(turnToward(30, 45, 0)).toBe(30)
  })
  it('gives a shape painted from a chosen colour its Darker and Lighter tones from the slot\'s ramp, and a gray its old steps', () => {
    const c = figure(), choices: SlotChoices = { k_skin: { src: 'colour', id: 'c_skin_7' } }
    expect(fill(c, choices, 'cheek')).toBe(rampShadow('#825c43', SKIN_RAMP))
    const gray = fill(c, {}, 'face'), cheek = fill(c, {}, 'cheek')
    expect(hsl(cheek).l).toBeCloseTo(hsl(gray).l - 12, 0)
  })
  it('is changed per slot, one step at a time, and put back to the standard ramp', () => {
    let c = stepRamp(figure(), 'k_cloth', 'shadow', 'l', -1, true)
    expect(rampOf(slotById(c, 'k_cloth'))).toEqual({ light: STANDARD_RAMP.light, shadow: { ...STANDARD_RAMP.shadow, l: -12 } })
    c = stepRamp(c, 'k_cloth', 'light', 'h', -1, true)
    expect(rampOf(slotById(c, 'k_cloth')).light.h).toBe(0)
    c = resetRamp(c, 'k_cloth')
    expect(slotById(c, 'k_cloth')!.ramp).toBeUndefined()
    expect(rampOf(slotById(c, 'k_cloth'))).toEqual(STANDARD_RAMP)
  })
})

describe('the undertone', () => {
  it('turns a skin Cool toward rose and Warm toward gold, by the slot\'s degrees', () => {
    const c = figure(), skin = slotById(c, 'k_skin')!, h = hsl('#825c43').h
    expect(resolveColour(skin, { src: 'colour', id: 'c_skin_7' }, []).css).toBe('#825c43')
    expect(resolveColour(skin, { src: 'colour', id: 'c_skin_7', under: 'warm' }, []).h).toBeCloseTo(h + 8, 0)
    expect(resolveColour(skin, { src: 'colour', id: 'c_skin_7', under: 'cool' }, []).h).toBeCloseTo(h - 8, 0)
    expect(undertoneHue(h, { undertone: 0 }, 'warm')).toBe(h)
  })
  it('is switched off with 0 degrees', () => {
    const c = setUndertone(figure(), 'k_skin', 0)
    expect(slotById(c, 'k_skin')!.undertone).toBeUndefined()
    expect(slotById(setUndertone(c, 'k_skin', 50), 'k_skin')!.undertone).toBe(30)
  })
})

describe('dyes and the eyebrows', () => {
  it('draws a dye over the natural colour, which the eyebrows keep unless they take the dye', () => {
    const c = figure(), hair = slotById(c, 'k_hair')!
    const pink = dyeColours(hair, null).find(k => k.name === 'Pink')!, brown = naturalColours(hair, null).find(k => k.name === 'Brown')!
    const choices: SlotChoices = { k_hair: { src: 'colour', id: brown.id, dye: pink.id } }
    expect(fill(c, choices, 'hair')).toBe(pink.hex)
    expect(fill(c, choices, 'brow')).toBe(brown.hex)
    expect(fill(setFollowsDye(c, 'k_brow', true), choices, 'brow')).toBe(pink.hex)
    // eyebrows of their own
    const own: SlotChoices = { ...choices, k_brow: { src: 'colour', id: 'c_brow_1' } }
    expect(fill(c, own, 'brow')).toBe(slotById(c, 'k_brow')!.colours[0].hex)
    // with no hair colour the eyebrows are a gray, as any slot with no colour is
    expect(slotColour(c, colouring(c, {}), slotById(c, 'k_brow')!).chosen).toBe(false)
  })
  it('turns a default colour into a dye and back', () => {
    let c = setColourDye(figure(), 'k_hair', 'c_hair_1', true)
    expect(dyeColours(slotById(c, 'k_hair')!, null).map(k => k.id)).toContain('c_hair_1')
    c = setColourDye(c, 'k_hair', 'c_hair_1', false)
    expect(slotById(c, 'k_hair')!.colours[0]).not.toHaveProperty('dye')
  })
  it('rolls a dye by the slot\'s chance for the genre, always over a natural colour', () => {
    const c = figure(), palette = c.palette ?? []
    const dyed = (genre: string | null) => Array.from({ length: 400 }, (_, seed) => rollChoices(c, seededRng(seed + 1), palette, {}, { genre }).k_hair)
    for (const ch of dyed('g_realistic')) { expect(ch.src).toBe('colour'); expect(naturalColours(slotById(c, 'k_hair')!, null).some(k => k.id === ch.id)).toBe(true) }
    const share = (genre: string | null) => dyed(genre).filter(ch => ch.dye).length / 400
    expect(share('g_realistic')).toBeGreaterThan(0.05); expect(share('g_realistic')).toBeLessThan(0.16)
    expect(share('g_fantasy')).toBeGreaterThan(0.18); expect(share('g_fantasy')).toBeLessThan(0.33)
    expect(dyeChanceFor(slotById(c, 'k_hair')!, null)).toBe(10)
    expect(share(null)).toBeLessThan(0.16)
  })
  it('leaves the eyebrows following the hair when they have no colour of their own, and rolls their own when they do', () => {
    const c = figure(), palette = c.palette ?? []
    expect(rollChoices(c, seededRng(4), palette).k_brow).toBeUndefined()
    const own = rollChoices(c, seededRng(4), palette, { k_brow: { src: 'colour', id: 'c_brow_2' } }).k_brow
    expect(own?.src).toBe('colour')
  })
  it('refuses a slot that follows itself, or one that follows it back', () => {
    const c = figure()
    expect(setFollows(c, 'k_brow', 'k_brow').ok).toBe(false)
    expect(setFollows(c, 'k_hair', 'k_brow').ok).toBe(false)
    expect(slotById(must(setFollows(c, 'k_brow', null)), 'k_brow')!.follows).toBeUndefined()
  })
})

describe('genre chances', () => {
  it('takes a skin made only for the genre about as often as the slot says, else a Monk tone', () => {
    const c = figure(), palette = c.palette ?? [], skin = slotById(c, 'k_skin')!
    const rolled = (genre: string) => Array.from({ length: 400 }, (_, seed) => rollChoices(c, seededRng(seed + 7), palette, {}, { genre }).k_skin)
    const special = (genre: string) => rolled(genre).filter(ch => skin.colours.find(k => k.id === ch.id)!.genres.length > 0).length / 400
    expect(special('g_fantasy')).toBeGreaterThan(0.25); expect(special('g_fantasy')).toBeLessThan(0.42)
    expect(special('g_scifi')).toBeGreaterThan(0.1); expect(special('g_scifi')).toBeLessThan(0.25)
    expect(special('g_realistic')).toBe(0)
    // and picks an undertone too: cool, neutral and warm all turn up
    const unders = new Set(rolled('g_realistic').map(ch => ch.under ?? 'neutral'))
    expect([...unders].sort()).toEqual(['cool', 'neutral', 'warm'])
  })
  it('steps a chance, clears it, and drops it with its genre', () => {
    let c = stepChance(figure(), 'k_skin', 'chance', 'g_fantasy', 1, true)
    expect(slotById(c, 'k_skin')!.chance).toEqual({ g_fantasy: 43, g_scifi: 17 })
    c = setChance(c, 'k_skin', 'chance', 'g_scifi', null)
    expect(slotById(c, 'k_skin')!.chance).toEqual({ g_fantasy: 43 })
    c = removeGenre(c, 'g_fantasy')
    expect(slotById(c, 'k_skin')!.chance).toBeUndefined()
    expect(slotById(c, 'k_hair')!.dyeChance).toEqual({ g_realistic: 10, g_scifi: 25 })
  })
})

describe('the clothes and their accent', () => {
  it('draws the accent at the step of its ramp nearest the clothes\' lightness', () => {
    const c = figure(), accent = slotById(c, 'k_accent')!
    const gold = accent.colours.find(k => k.name === 'Gold')!, navy = slotById(c, 'k_cloth')!.colours.find(k => k.name === 'Navy')!
    const choices: SlotChoices = { k_cloth: { src: 'colour', id: navy.id }, k_accent: { src: 'colour', id: gold.id } }
    const step = nearestStep(gold.hex, rampOf(accent), hsl(navy.hex).l)
    expect(step.step).toBe('shadow')
    expect(fill(c, choices, 'trim')).toBe(step.css)
    // with no clothes colour the accent is drawn as it is
    expect(fill(c, { k_accent: choices.k_accent }, 'trim')).toBe(gold.hex)
  })
  it('tells the schemes apart', () => {
    const navy = { h: 221, s: 32, l: 27 }
    expect(fitsScheme('complementary', navy, { h: 46, s: 68, l: 47 })).toBe(true)
    expect(fitsScheme('related', navy, { h: 200, s: 40, l: 40 })).toBe(true)
    expect(fitsScheme('related', navy, { h: 46, s: 68, l: 47 })).toBe(false)
    expect(fitsScheme('neutral', navy, { h: 0, s: 0, l: 50 })).toBe(true)
    expect(fitsScheme('neutral', { h: 0, s: 0, l: 50 }, navy)).toBe(true)
    expect(fitsScheme('neutral', navy, { h: 200, s: 40, l: 40 })).toBe(false)
    expect(isNeutral({ s: 8, l: 13 })).toBe(true)
  })
  it('rolls the accent to fit the scheme with the clothes, a locked main colour included', () => {
    const c = figure(), palette = c.palette ?? [], cloth = slotById(c, 'k_cloth')!, accent = slotById(c, 'k_accent')!
    for (const scheme of ['related', 'complementary', 'neutral'] as const) {
      for (let seed = 1; seed < 40; seed++) {
        const out = rollChoices(c, seededRng(seed), [], {}, { scheme })
        const main = resolveColour(cloth, out.k_cloth, palette), other = resolveColour(accent, out.k_accent, palette)
        const any = accent.colours.some(k => fitsScheme(scheme, main, hsl(k.hex)))
        if (any) expect(fitsScheme(scheme, main, other), `${scheme} ${seed}`).toBe(true)
      }
    }
    const navy = cloth.colours.find(k => k.name === 'Navy')!
    const kept = rollChoices(c, seededRng(9), [], { k_cloth: { src: 'colour', id: navy.id } }, { scheme: 'complementary', keep: new Set(['k_cloth']) })
    expect(kept.k_cloth.id).toBe(navy.id)
    expect(fitsScheme('complementary', hsl(navy.hex), hsl(accent.colours.find(k => k.id === kept.k_accent.id)!.hex))).toBe(true)
  })
  it('refuses an accent of itself, or of its own accent', () => {
    const c = figure()
    expect(setAccentOf(c, 'k_accent', 'k_accent').ok).toBe(false)
    expect(setAccentOf(c, 'k_cloth', 'k_accent').ok).toBe(false)
    expect(slotById(must(setAccentOf(c, 'k_accent', null)), 'k_accent')!.accentOf).toBeUndefined()
  })
})

describe('locks on the Overview\'s rows', () => {
  it('keeps a locked slot\'s colour through Roll', () => {
    const c = figure(), palette = c.palette ?? []
    expect(lockedSlotIds(['oF', slotLockKey('k_skin'), 'oF.aEyes'])).toEqual(['k_skin'])
    const skin = { src: 'colour' as const, id: 'c_skin_3', under: 'cool' as const }
    const out = rollLook(c, seededRng(3), { genre: 'g_realistic', locks: [slotLockKey('k_skin')], forms: {}, choices: { k_skin: skin }, palette })
    expect(out.choices.k_skin).toEqual(skin)
  })
})

describe('the genres of an older model', () => {
  const old = (): ModelContent => {
    const c = figure()
    return {
      ...c, genres: [{ id: 'g_fiction', name: 'Fiction' }, { id: 'g_fantasy', name: 'Fantasy' }, { id: 'g_nonfiction', name: 'Non-fiction' }],
      slots: c.slots!.map(s => (s.id === 'k_eye' ? { ...s, colours: s.colours.map((k, i) => (i === 0 ? { ...k, genres: ['g_fiction', 'g_nonfiction'] } : i === 1 ? { ...k, genres: ['g_nonfiction'] } : { ...k, genres: k.genres.filter(g => g !== 'g_scifi') })) } : s.id === 'k_skin' ? { ...s, chance: { g_fantasy: 33 } } : s.id === 'k_hair' ? { ...s, dyeChance: { g_fiction: 10, g_nonfiction: 5 } } : s)),
      objects: c.objects.map(o => (o.id === 'oH' ? { ...o, axes: [{ id: 'aCut', name: 'Cut', options: [{ id: 'f1', name: 'Short', ovr: [] }], initial: 'f1', genres: ['g_nonfiction'] }] } : o)),
    }
  }
  it('turns Fiction into Realistic, drops Non-fiction and adds Sci-fi', () => {
    const c = old()
    expect(hasOldGenres(c)).toBe(true)
    const up = upgradeGenres(c)
    expect(up.genres).toEqual([{ id: 'g_realistic', name: 'Realistic' }, { id: 'g_fantasy', name: 'Fantasy' }, { id: 'g_scifi', name: 'Sci-fi' }])
    const eye = slotById(up, 'k_eye')!
    expect(eye.colours[0].genres).toEqual(['g_realistic']); expect(eye.colours[1].genres).toEqual([])
    expect(slotById(up, 'k_hair')!.dyeChance).toEqual({ g_realistic: 10 })
    expect(up.objects.find(o => o.id === 'oH')!.axes![0].genres).toEqual([])
    expect(publishFaults(up)).toEqual([])
    expect(hasOldGenres(up)).toBe(false); expect(upgradeGenres(up)).toBe(up)
  })
  it('keeps a name the admin gave Fiction, and is part of adding the standard slots', () => {
    const named = { ...old(), genres: [{ id: 'g_fiction', name: 'Grounded' }] }
    expect(upgradeGenres(named).genres!.map(g => g.name)).toEqual(['Grounded', 'Sci-fi'])
    expect(must(addStandardSlots(old())).genres!.map(g => g.id)).toEqual(['g_realistic', 'g_fantasy', 'g_scifi'])
  })
})

describe('saving the palette settings', () => {
  it('keeps them through a save, and drops what points at nothing', () => {
    const c = figure()
    expect(normalizeContent(c).slots).toEqual(c.slots)
    const odd: ModelContent = { ...c, slots: c.slots!.map(s => (s.id === 'k_brow' ? { ...s, follows: 'k_brow', ramp: { light: { l: 90, s: -90, h: 99 }, shadow: { l: 0, s: 0, h: -4 } }, undertone: -3, chance: { 'bad id!': 3, g_fantasy: 140 } } : s)) }
    const brow = slotById(normalizeContent(odd), 'k_brow')!
    expect(brow.follows).toBeUndefined(); expect(brow.undertone).toBeUndefined()
    expect(brow.ramp).toEqual({ light: { l: 40, s: -40, h: 30 }, shadow: { l: 0, s: 0, h: 0 } })
    expect(brow.chance).toEqual({ g_fantasy: 100 })
  })
  it('will not publish a slot that follows, or is the accent of, a slot that is not there', () => {
    const c = figure()
    const gone = { ...c, slots: c.slots!.map(s => (s.id === 'k_brow' ? { ...s, follows: 'k_gone' } : s.id === 'k_accent' ? { ...s, accentOf: 'k_gone' } : s)) }
    expect(publishFaults(gone)).toEqual(expect.arrayContaining(['Slot Eyebrows follows a slot that does not exist.', 'Slot Accent is the accent of a slot that does not exist.']))
  })
  it('lets go of a deleted slot in the slots that followed it or were its accent', () => {
    const c = must(removeSlot(must(removeSlot(figure(), 'k_hair')), 'k_cloth'))
    expect(slotById(c, 'k_brow')!.follows).toBeUndefined()
    expect(slotById(c, 'k_accent')!.accentOf).toBeUndefined()
    expect(publishFaults(c)).toEqual([])
  })
})
