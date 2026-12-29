import type { CharacterLibrary, CreatorBodySliders, CreatorCategory, CreatorLook, CreatorPart, CreatorSits, CreatorSlot, CreatorStature, LegacyPortrait } from '../../../../../api/types'
import { AGES, AVERAGE_BODY, cmOf, grownAt, heightRange, weightOf } from './figure'
import { clamp, naturalLips } from './geometry'
import { HAIRSTYLES } from './hairstyles'

// A character's look in the creator: the look a new character starts with, the writer's choices (a part of a category, the body's presets and sliders, a colour), the
// words beside the sliders, a roll of the dice, and the look an old portrait becomes (the portrait builder's choices, which the starter set was drawn from).

// The card's tiles (the colours the portrait cards had).
export const TILES = ['#e6d6c3', '#cfe0dc', '#e9d39a', '#d9e6f2', '#cfd8e8', '#e7c9b8', '#d5dde2', '#ece0c8', '#f0d4c4', '#cfe0c8', '#d9d0ec', '#f2dcc0']
export const DEFAULT_TILE = TILES[0]

// The categories the writer picks several of; those that may be none (the rest always have one: a face has a shape, eyes, a nose, a mouth and ears).
export const MULTI: CreatorCategory[] = ['accessory', 'marks']
export const OPTIONAL: CreatorCategory[] = ['brows', 'hair', 'facialHair', 'marks', 'top', 'bottom', 'dress', 'outer', 'shoes', 'accessory']
// The categories a picture of the face is made of (`partsOf` draws the first of each when a look names none).
const FACE: CreatorCategory[] = ['head', 'ears', 'eyes', 'brows', 'nose', 'mouth']

export function defaultLook(): CreatorLook {
  return {
    body: { ...AVERAGE_BODY },
    parts: {
      head: ['head.oval'], ears: ['ears.average'], eyes: ['eyes.almond'], brows: ['brows.soft'], nose: ['nose.straight'], mouth: ['mouth.medium'],
      hair: ['hair.crop'], top: ['top.tee'], bottom: ['bottom.trousers'], shoes: ['shoes.sneakers'],
    },
    colours: { skin: '#d9a07a', hair: '#3a2a20', eyes: '#5a3a24' },
    partColours: {}, tile: DEFAULT_TILE, pose: 'standing', expression: 'neutral',
  }
}

// Lips the look leaves out follow the skin (the renderer's `colourOf`).
export { naturalLips }

// The parts of a category in the library that a writer chooses from, in its order. (R2) A passing mark is not one: an emotion brings it.
export function partsIn(lib: Pick<CharacterLibrary, 'parts'>, category: CreatorCategory): CreatorPart[] {
  return lib.parts.filter(p => p.category === category && !p.passing)
}

// The ids chosen in a category: the look's, else what the renderer draws for it (every part of the body, the first of each part of the face, none of the rest).
export function chosenIn(lib: Pick<CharacterLibrary, 'parts'>, look: CreatorLook, category: CreatorCategory): string[] {
  const own = look.parts[category]
  if (own) return own
  if (FACE.includes(category)) { const first = partsIn(lib, category)[0]; return first ? [first.id] : [] }
  return []
}

// The garments that are one of a kind: another of the kind takes the colour of the one it replaces (a T-shirt in rust becomes a tank top in rust).
const ONE_GARMENT: CreatorCategory[] = ['top', 'bottom', 'dress', 'outer', 'shoes']

// Choose a part (null: none of the category). In a category of several it is put on or taken off. A dress is instead of a top and bottoms, and a top or bottoms
// take off a dress.
export function choose(look: CreatorLook, category: CreatorCategory, id: string | null): CreatorLook {
  const parts = { ...look.parts }
  let partColours = look.partColours
  if (MULTI.includes(category)) {
    const now = parts[category] ?? []
    parts[category] = id === null ? [] : now.includes(id) ? now.filter(x => x !== id) : [...now, id]
  } else {
    const before = parts[category]?.[0]
    parts[category] = id === null ? [] : [id]
    const colour = before ? partColours?.[before] : undefined
    if (ONE_GARMENT.includes(category) && before && id && before !== id && colour) {
      const { [before]: _old, ...rest } = partColours ?? {}
      partColours = { ...rest, [id]: colour }
    }
  }
  if (id !== null && category === 'dress') { parts.top = []; parts.bottom = [] }
  if (id !== null && (category === 'top' || category === 'bottom')) parts.dress = []
  return { ...look, parts, ...(partColours ? { partColours } : {}) }
}

// ---- the body ----
// The bodies to start from (FG2): fourteen, along the lines a body really varies by: its height (an adult's, in centimetres), its weight and where it sits, its
// muscle, its frame (the shoulders' and the hips' breadth), its chest and its legs for its height. None is the default: a new character starts on any one of them.
export interface BodyPreset { id: string; name: string; cm: number; weight: number; sits?: CreatorBodySliders['sits']; muscle?: number; shoulders?: number; hips?: number; chest?: number; legs?: number }
export const BODY_PRESETS: BodyPreset[] = [
  { id: 'slight', name: 'Slight', cm: 158, weight: -0.7, shoulders: 0.94, hips: 0.95 },
  { id: 'lean', name: 'Lean', cm: 178, weight: -0.5, muscle: 0.15 },
  { id: 'wiry', name: 'Wiry', cm: 170, weight: -0.35, muscle: 0.45 },
  { id: 'athletic', name: 'Athletic', cm: 180, weight: -0.1, muscle: 0.8, shoulders: 1.1, hips: 0.95 },
  { id: 'sturdy', name: 'Sturdy', cm: 172, weight: 0.35, muscle: 0.5, shoulders: 1.08, hips: 1.04 },
  { id: 'soft', name: 'Soft', cm: 165, weight: 0.45, chest: 0.4 },
  { id: 'curvy', name: 'Curvy', cm: 166, weight: 0.55, sits: 'chestHips', chest: 0.8, shoulders: 0.97, hips: 1.08 },
  { id: 'fullHips', name: 'Full hips', cm: 163, weight: 0.6, sits: 'hips', shoulders: 0.93, hips: 1.1, chest: 0.3 },
  { id: 'roundMiddle', name: 'Round middle', cm: 172, weight: 0.9, sits: 'middle' },
  { id: 'broadTop', name: 'Broad top', cm: 183, weight: 0.6, sits: 'top', shoulders: 1.1, muscle: 0.3 },
  { id: 'heavy', name: 'Heavy', cm: 175, weight: 1.25, chest: 0.3 },
  { id: 'veryHeavy', name: 'Very heavy', cm: 168, weight: 1.9, sits: 'middle', chest: 0.5 },
  { id: 'stocky', name: 'Stocky', cm: 160, weight: 0.5, muscle: 0.6, shoulders: 1.1, hips: 1.05, legs: 0.96 },
  { id: 'tall', name: 'Tall', cm: 194, weight: -0.15, legs: 1.03 },
]
// The fourteen under four headings (FG6: the Body tab's rows).
export const BODY_GROUPS: Array<{ id: string; name: string; bodies: string[] }> = [
  { id: 'lighter', name: 'Lighter', bodies: ['slight', 'lean', 'wiry', 'tall'] },
  { id: 'muscular', name: 'Muscular', bodies: ['athletic', 'sturdy', 'stocky'] },
  { id: 'fuller', name: 'Fuller', bodies: ['soft', 'curvy', 'fullHips'] },
  { id: 'heavier', name: 'Heavier', bodies: ['roundMiddle', 'broadTop', 'heavy', 'veryHeavy'] },
]
// What a starting body sets, whole: everything of the body but its age, its stature and a pregnancy. Its height is an adult's: a child, or a body of short stature,
// takes it as a share of its own.
export function presetBody(p: BodyPreset, at: Pick<CreatorBodySliders, 'age' | 'stature'>): Partial<CreatorBodySliders> {
  const { min, max, typical } = heightRange(at)
  return {
    cm: Math.round(clamp(typical * (p.cm / 170), min, max)), weight: p.weight, sits: p.sits ?? 'even', muscle: p.muscle ?? 0, legs: p.legs ?? 1,
    shoulders: p.shoulders ?? 1, hips: p.hips ?? 1, chest: p.chest ?? 0, neck: 1, waist: 1, thighs: 1, calves: 1,
  }
}
export const WIDTHS = ['neck', 'shoulders', 'waist', 'hips', 'thighs', 'calves'] as const
export type WidthKey = typeof WIDTHS[number]
export const WIDTH_NAMES: Record<WidthKey, string> = { neck: 'Neck', shoulders: 'Shoulders', waist: 'Waist', hips: 'Hips', thighs: 'Thighs', calves: 'Calves' }

// The body's sliders, whole.
export const bodyOf = (look: CreatorLook): CreatorBodySliders => ({ ...AVERAGE_BODY, ...look.body })

// A new character's look: the default one on any one of the starting bodies, since none of them is the default (`rnd` gives a number from 0 to 1).
export function startingLook(rnd: () => number = Math.random): CreatorLook {
  const look = defaultLook()
  const p = BODY_PRESETS[Math.min(BODY_PRESETS.length - 1, Math.floor(rnd() * BODY_PRESETS.length))]
  return { ...look, body: { ...look.body, ...presetBody(p, look.body) } }
}

// The starting body the body is (each thing it sets the same), if any.
export function presetOf(look: CreatorLook): string | null {
  const b = bodyOf(look)
  const same = (p: BodyPreset) => Object.entries(presetBody(p, b)).every(([k, v]) => {
    const have = k === 'cm' ? Math.round(cmOf(b)) : k === 'weight' ? weightOf(b) : k === 'sits' ? b.sits ?? 'even' : k === 'muscle' ? b.muscle ?? 0 : k === 'legs' ? b.legs ?? 1 : b[k as 'neck']
    // (A centimetre either way is the same body: another age or stature rounds the height again.)
    return typeof v === 'number' ? Math.abs((have as number) - v) < (k === 'cm' ? 1.5 : 0.005) : have === v
  })
  return BODY_PRESETS.find(same)?.id ?? null
}

// Start from a body: it sets the height, the weight and where it sits, the muscle, the frame, the chest and the legs; the age stays (and a stature, a pregnancy).
export function withPreset(look: CreatorLook, id: string): CreatorLook {
  const p = BODY_PRESETS.find(x => x.id === id)
  return p ? { ...look, body: { ...bodyOf(look), ...presetBody(p, bodyOf(look)) } } : look
}
// Another age: the body keeps how tall it is for its age (a tall adult made a child is a tall child).
export function withAge(body: CreatorBodySliders, age: string): CreatorBodySliders {
  const was = heightRange(body), next = heightRange({ age, stature: body.stature })
  return { ...body, age, cm: Math.round(clamp(next.typical * (cmOf(body) / was.typical), next.min, next.max)) }
}

// ---- the body's other lines (FG6: what the Body tab sets beside the size) ----
// Where a body carries its weight. It shows only on a body that carries more than average weight (`sitsShows`): on a slim or an average one there is none to place.
export const SITS: Array<{ id: CreatorSits; name: string }> = [
  { id: 'even', name: 'Evenly' }, { id: 'middle', name: 'Middle' }, { id: 'hips', name: 'Hips and thighs' }, { id: 'chestHips', name: 'Chest and hips' }, { id: 'top', name: 'Chest and shoulders' },
]
export const sitsOf = (b: CreatorBodySliders): CreatorSits => SITS.find(s => s.id === b.sits)?.id ?? 'even'
export const sitsShows = (b: CreatorBodySliders): boolean => weightOf(b) > 0.25
// A pregnancy in four steps, and the step a body is at (none on a body that is not grown: it is not drawn there).
export const PREGNANCY: Array<{ v: number; name: string }> = [{ v: 0, name: 'Not pregnant' }, { v: 0.34, name: 'Early' }, { v: 0.67, name: 'Midway' }, { v: 1, name: 'Late' }]
export function pregnancyOf(b: CreatorBodySliders): number {
  if (!grownAt(b.age)) return 0
  const v = clamp(b.pregnant ?? 0, 0, 1)
  return PREGNANCY.reduce((best, p, i) => (Math.abs(p.v - v) < Math.abs(PREGNANCY[best].v - v) ? i : best), 0)
}
// The stature: average, or short stature of the two kinds (an adult's body; a child's is its age's own).
export const STATURES: Array<{ id: CreatorStature; name: string }> = [
  { id: 'average', name: 'Average' }, { id: 'shortLimbed', name: 'Short stature, short-limbed' }, { id: 'small', name: 'Short stature, in proportion' },
]
export const statureId = (b: CreatorBodySliders): CreatorStature => (grownAt(b.age) ? STATURES.find(s => s.id === b.stature)?.id ?? 'average' : 'average')
// Another stature: the body keeps how tall it is for its stature (a tall adult of short stature is tall for that stature).
export function withStature(body: CreatorBodySliders, stature: CreatorStature): CreatorBodySliders {
  const was = heightRange(body), next = heightRange({ age: body.age, stature })
  return { ...body, stature, cm: Math.round(clamp(next.typical * (cmOf(body) / was.typical), next.min, next.max)) }
}

// How tall the character is, in centimetres and in feet and inches.
export function heightText(body: CreatorBodySliders): string {
  const cm = Math.round(cmOf(body))
  const inches = Math.round(cm / 2.54)
  return `${cm} cm (${Math.floor(inches / 12)} ft ${inches % 12} in)`
}
// A body's weight in a word.
export function weightText(v: number): string {
  return v < -0.6 ? 'Very slight' : v < -0.2 ? 'Slim' : v <= 0.25 ? 'Average' : v <= 0.7 ? 'Solid' : v <= 1.4 ? 'Heavy' : 'Very heavy'
}
export function buildText(v: number): string {
  return v < -0.6 ? 'Very slight' : v < -0.2 ? 'Slim' : v <= 0.2 ? 'Average' : v <= 0.6 ? 'Solid' : 'Heavy'
}
export const ageText = (id: string): string => AGES.find(a => a.id === id)?.name ?? 'Adult'
export function muscleText(v: number): string {
  return v < 0.15 ? 'Soft' : v < 0.45 ? 'Toned' : v < 0.75 ? 'Muscular' : 'Very muscular'
}
// A width in a word, as a slider says it (FG6): narrower or wider (a neck, a thigh and a calf are thinner or thicker), much so past about a sixth.
const THICK: readonly string[] = ['neck', 'thighs', 'calves']
export function widthWord(key: string, v: number): string {
  const d = v - 1, [less, more] = THICK.includes(key) ? ['thinner', 'thicker'] : ['narrower', 'wider']
  if (Math.abs(d) < 0.04) return 'Average'
  const word = d < 0 ? less : more
  return Math.abs(d) >= 0.16 ? `Much ${word}` : `${word[0].toUpperCase()}${word.slice(1)}`
}
// The legs for the body's height (0.9 to 1.1), in a word.
export function legsText(v: number): string {
  const d = v - 1
  if (Math.abs(d) < 0.015) return 'Average'
  return `${Math.abs(d) >= 0.06 ? 'Much ' : ''}${d < 0 ? 'shorter' : 'longer'}`.replace(/^./, c => c.toUpperCase())
}
export function widthText(v: number): string {
  const d = Math.round((v - 1) * 100)
  return d === 0 ? 'Average' : `${d > 0 ? '+' : '−'}${Math.abs(d)} %`
}
export function chestText(v: number): string {
  return v <= -0.6 ? 'Pecs' : v < -0.15 ? 'Light pecs' : v <= 0.15 ? 'Flat' : v <= 0.45 ? 'Small breasts' : v <= 0.75 ? 'Breasts' : 'Full breasts'
}

// ---- worn items ----
// The look as it is drawn with the items worn as its parts (`wornAt`): a part tied to an item the character does not have is taken off (it is that item), and one they
// have is put on (as a choice of its category, so a worn coat replaces the outer layer chosen) in the item's colour.
export function withWorn(lib: Pick<CharacterLibrary, 'parts'>, look: CreatorLook, worn: Array<{ part: string; held: boolean; colour: string }>): CreatorLook {
  if (worn.length === 0) return look
  const on = new Set(worn.filter(w => w.held).map(w => w.part))
  const off = new Set(worn.filter(w => !w.held && !on.has(w.part)).map(w => w.part))
  let next: CreatorLook = { ...look, parts: Object.fromEntries(Object.entries(look.parts).map(([cat, ids]) => [cat, (ids ?? []).filter(id => !off.has(id))])) }
  for (const w of worn) {
    if (!w.held) continue
    const part = lib.parts.find(p => p.id === w.part)
    if (!part) continue
    if (!chosenIn(lib, next, part.category).includes(w.part)) next = choose(next, part.category, w.part)
    if (w.colour) next = setPartColour(next, w.part, w.colour)
  }
  return next
}

// ---- colours ----
// The colour a slot is drawn in, and a chosen part's own (else its slot's).
export function slotColour(lib: Pick<CharacterLibrary, 'palettes'>, look: CreatorLook, slot: CreatorSlot): string {
  return look.colours[slot] ?? lib.palettes.find(p => p.slot === slot)?.swatches[0]?.color ?? '#888888'
}
// A slot's colour; none takes it out (lips then follow the skin).
export function setColour(look: CreatorLook, slot: CreatorSlot, colour: string | null): CreatorLook {
  const colours = { ...look.colours }
  if (colour === null) delete colours[slot]
  else colours[slot] = colour
  return { ...look, colours }
}
export function setPartColour(look: CreatorLook, partId: string, colour: string | null): CreatorLook {
  const partColours = { ...(look.partColours ?? {}) }
  if (colour === null) delete partColours[partId]
  else partColours[partId] = colour
  return { ...look, partColours }
}
// The swatches of a palette, and of the clothes as one list (a garment may be any of them: its slot's first).
export const swatchesOf = (lib: Pick<CharacterLibrary, 'palettes'>, slot: CreatorSlot): string[] => lib.palettes.find(p => p.slot === slot)?.swatches.map(s => s.color) ?? []
export function clothesSwatches(lib: Pick<CharacterLibrary, 'palettes'>, first: CreatorSlot): string[] {
  const out: string[] = []
  for (const slot of [first, 'cloth1', 'cloth2', 'cloth3', 'accent'] as CreatorSlot[]) for (const c of swatchesOf(lib, slot)) if (!out.includes(c)) out.push(c)
  return out
}

const withoutLips = ({ lips: _lips, ...rest }: CreatorLook['colours']): CreatorLook['colours'] => rest

// ---- a roll of the dice ----
// A new look (the body and the tile stay: FG6, the body is the writer's own to set): a face, a hairstyle, colours from the palettes, and clothes (a top and
// bottoms, or a dress) with shoes, sometimes a coat, and a few accessories. `rnd` gives numbers from 0 to 1.
export function rollLook(lib: CharacterLibrary, look: CreatorLook, rnd: () => number = Math.random): CreatorLook {
  const one = <T>(list: T[]): T | undefined => list[Math.floor(rnd() * list.length)]
  const id = (cat: CreatorCategory) => one(partsIn(lib, cat))?.id
  const ids = (cat: CreatorCategory, chance = 1): string[] => { const x = rnd() < chance ? id(cat) : undefined; return x ? [x] : [] }
  const swatch = (slot: CreatorSlot) => one(swatchesOf(lib, slot))
  const age = look.body.age
  const child = ['infant', 'toddler', 'child'].includes(age)
  const dress = rnd() < 0.2
  const accessories = partsIn(lib, 'accessory').filter(() => rnd() < 0.2).map(p => p.id)
  const parts: CreatorLook['parts'] = {
    head: ids('head'), ears: ids('ears'), eyes: ids('eyes'), brows: ids('brows'), nose: ids('nose'), mouth: ids('mouth'),
    hair: ids('hair', 0.95), facialHair: child ? [] : ids('facialHair', 0.25), marks: partsIn(lib, 'marks').filter(() => rnd() < 0.08).map(p => p.id),
    top: dress ? [] : ids('top'), bottom: dress ? [] : ids('bottom'), dress: dress ? ids('dress') : [], outer: ids('outer', 0.35), shoes: ids('shoes'), accessory: accessories,
  }
  const skin = swatch('skin') ?? '#d9a07a'
  const partColours: Record<string, string> = {}
  for (const cat of ['top', 'bottom', 'dress', 'outer', 'shoes'] as CreatorCategory[]) {
    const pid = parts[cat]?.[0]
    const part = pid ? lib.parts.find(p => p.id === pid) : undefined
    const c = part ? one(clothesSwatches(lib, part.slot)) : undefined
    if (pid && c) partColours[pid] = c
  }
  return {
    ...look,
    parts,
    colours: { ...withoutLips(look.colours), skin, hair: swatch('hair') ?? look.colours.hair ?? '#3a2a20', eyes: swatch('eyes') ?? look.colours.eyes ?? '#5a3a24' },
    partColours,
  }
}

// A new character's look (R3): rolled at once (a starting body, then a face, hair, colours and clothes from the library); the default look on a starting body until
// the library has come.
export const newLook = (lib: CharacterLibrary | null, rnd: () => number = Math.random): CreatorLook => (lib ? rollLook(lib, startingLook(rnd), rnd) : startingLook(rnd))

// ---- an old portrait ----
// The older portrait card's choices (the portrait builder, taken out in C3c), read from the file as they were: an id or a colour that is not one is the portrait's
// default. A character whose look has not been made yet is drawn in the look its portrait becomes.
export interface OldPortrait {
  age: string; build: string; chest: string; headShape: string; ears: string; eyes: string; brows: string; nose: string; mouth: string; facialHair: string
  hairLength: string; hairTexture: string; hairStyle: string; hairFront: string; hairline: string; top: string
  skin: string; hairColor: string; eyeColor: string; lipColor: string | null; topColor: string; tileColor: string
  shoulderWidth: number; neckWidth: number
}
export const OLD_PORTRAIT: OldPortrait = {
  age: 'adult', build: 'average', chest: 'average', headShape: 'oval', ears: 'average', eyes: 'almond', brows: 'soft', nose: 'straight', mouth: 'medium', facialHair: 'none',
  hairLength: 'short', hairTexture: '1B', hairStyle: 'plain', hairFront: 'none', hairline: 'rounded', top: 'crew',
  skin: '#d9a07a', hairColor: '#3a2a20', eyeColor: '#5a3a24', lipColor: null, topColor: '#2f4a5a', tileColor: '#e6d6c3',
  shoulderWidth: 1, neckWidth: 1,
}
const HEX = /^#[0-9a-fA-F]{6}$/
const ID = /^[a-z0-9]{1,40}$/i
export function readOldPortrait(raw: LegacyPortrait | null | undefined): OldPortrait {
  const p = raw ?? {}
  const out = { ...OLD_PORTRAIT } as Record<string, unknown>
  for (const [k, d] of Object.entries(OLD_PORTRAIT)) {
    const v = p[k]
    if (typeof d === 'number') out[k] = typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0.5, 1.5) : d
    else if (k === 'lipColor') out[k] = typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : null
    else if (/Color$|^skin$/.test(k)) out[k] = typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : d
    else out[k] = typeof v === 'string' && ID.test(v.trim()) ? v.trim() : d
  }
  return out as unknown as OldPortrait
}

const LENGTH_ORDER = ['bald', 'buzzed', 'short', 'chin', 'shoulder', 'chest', 'stomach', 'hip', 'knee', 'body', 'rapunzel']
// The portrait's tops (by their neckline) as the starter set's.
const TOP_OF: Record<string, string> = {
  crew: 'tee', vneck: 'vtee', deepv: 'vtee', scoop: 'scoop', widescoop: 'scoop', boat: 'boat', square: 'scoop', sweetheart: 'scoop', henley: 'tee',
  polo: 'shortshirt', mock: 'turtleneck', turtle: 'turtleneck', cowl: 'boat', offshoulder: 'boat', strapless: 'tank',
}
const BUILD_OF: Record<string, Partial<CreatorBodySliders>> = { average: {}, slight: { build: -0.5, shoulders: 0.95 }, broad: { build: 0.2, shoulders: 1.15, neck: 1.08 }, heavy: { build: 0.8, neck: 1.1 } }

// The hairstyle of the starter set nearest the portrait's hair: the same length counts most, then the style, the texture (its number, then its letter), the front and
// the hairline. Bald is none.
export function hairOfPortrait(p: Pick<OldPortrait, 'hairLength' | 'hairTexture' | 'hairStyle' | 'hairFront' | 'hairline'>): string | null {
  if (p.hairLength === 'bald') return null
  const li = LENGTH_ORDER.indexOf(p.hairLength)
  let best: string | null = null, score = -Infinity
  for (const [id, , h] of HAIRSTYLES) {
    let s = -Math.abs(LENGTH_ORDER.indexOf(h.hairLength) - li) * 3
    if ((h.hairStyle ?? 'plain') === (p.hairStyle || 'plain')) s += 4
    if (h.hairTexture[0] === p.hairTexture[0]) s += 2
    if (h.hairTexture === p.hairTexture) s += 0.5
    if ((h.hairFront ?? 'none') === p.hairFront) s += 1
    if ((h.hairline ?? 'rounded') === p.hairline) s += 0.5
    if (s > score) { score = s; best = id }
  }
  return best ? `hair.${best}` : null
}

// The look a character is drawn in: the creator's, else the one its portrait becomes.
export function lookOf(c: { portrait?: LegacyPortrait | null; creatorLook?: CreatorLook | null }): CreatorLook {
  return c.creatorLook ?? lookOfPortrait(c.portrait)
}

// The colour of a character's tile (their card in the cast list is that colour).
export const tileOf = (c: { portrait?: LegacyPortrait | null; creatorLook?: CreatorLook | null }): string =>
  (c.creatorLook ? c.creatorLook.tile : readOldPortrait(c.portrait).tileColor) || DEFAULT_TILE

// The look an old portrait becomes: the same head shape, ears, eyes, brows, nose, mouth and facial hair (the starter set was drawn from them), the nearest hairstyle, the
// build, the age, the colours, a top of its neckline in its colour with trousers and shoes, and its tile.
export function lookOfPortrait(raw: LegacyPortrait | null | undefined): CreatorLook {
  const p = readOldPortrait(raw)
  const hair = hairOfPortrait(p)
  const top = p.top && p.top !== 'none' ? TOP_OF[p.top] ?? 'tee' : null
  const look: CreatorLook = {
    body: {
      ...AVERAGE_BODY, ...BUILD_OF[p.build],
      age: AGES.some(a => a.id === p.age) ? p.age : 'adult',
      chest: p.chest === 'full' ? 0.6 : 0,
      shoulders: clamp((BUILD_OF[p.build]?.shoulders ?? 1) * (p.shoulderWidth || 1), 0.7, 1.3),
      neck: clamp((BUILD_OF[p.build]?.neck ?? 1) * (p.neckWidth || 1), 0.7, 1.3),
    },
    parts: {
      head: [`head.${p.headShape}`], ears: [`ears.${p.ears}`], eyes: [`eyes.${p.eyes}`], brows: p.brows === 'none' ? [] : [`brows.${p.brows}`],
      nose: [`nose.${p.nose}`], mouth: [`mouth.${p.mouth}`], hair: hair ? [hair] : [], facialHair: p.facialHair === 'none' ? [] : [`facial.${p.facialHair}`],
      top: top ? [`top.${top}`] : [], bottom: ['bottom.trousers'], shoes: ['shoes.sneakers'],
    },
    colours: { skin: p.skin, hair: p.hairColor, eyes: p.eyeColor, ...(p.lipColor ? { lips: p.lipColor } : {}) },
    partColours: top ? { [`top.${top}`]: p.topColor } : {},
    tile: p.tileColor || DEFAULT_TILE, pose: 'standing', expression: 'neutral',
  }
  return look
}
