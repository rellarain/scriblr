import type { CharacterLibrary, CreatorBodySliders, CreatorCategory, CreatorLook, CreatorPart, CreatorSlot, LegacyPortrait } from '../../../../../api/types'
import { AGES, AVERAGE_BODY } from './figure'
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

// The parts of a category in the library, in its order.
export function partsIn(lib: Pick<CharacterLibrary, 'parts'>, category: CreatorCategory): CreatorPart[] {
  return lib.parts.filter(p => p.category === category)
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
export const BODY_PRESETS: Array<{ id: string; name: string; body: Omit<CreatorBodySliders, 'height' | 'age' | 'chest'> }> = [
  { id: 'slim', name: 'Slim', body: { build: -0.6, neck: 0.95, shoulders: 0.95, waist: 0.92, hips: 0.95, thighs: 0.92, calves: 0.95 } },
  { id: 'average', name: 'Average', body: { build: 0, neck: 1, shoulders: 1, waist: 1, hips: 1, thighs: 1, calves: 1 } },
  { id: 'athletic', name: 'Athletic', body: { build: 0.1, neck: 1.08, shoulders: 1.12, waist: 0.95, hips: 0.98, thighs: 1.06, calves: 1.06 } },
  { id: 'curvy', name: 'Curvy', body: { build: 0.2, neck: 1, shoulders: 0.98, waist: 0.92, hips: 1.18, thighs: 1.12, calves: 1.02 } },
  { id: 'heavy', name: 'Heavy', body: { build: 0.8, neck: 1.1, shoulders: 1.05, waist: 1.1, hips: 1.08, thighs: 1.05, calves: 1.05 } },
  { id: 'broad', name: 'Broad', body: { build: 0.3, neck: 1.15, shoulders: 1.2, waist: 1.05, hips: 1, thighs: 1.05, calves: 1.05 } },
]
export const WIDTHS = ['neck', 'shoulders', 'waist', 'hips', 'thighs', 'calves'] as const
export type WidthKey = typeof WIDTHS[number]
export const WIDTH_NAMES: Record<WidthKey, string> = { neck: 'Neck', shoulders: 'Shoulders', waist: 'Waist', hips: 'Hips', thighs: 'Thighs', calves: 'Calves' }

// The body's sliders, whole.
export const bodyOf = (look: CreatorLook): CreatorBodySliders => ({ ...AVERAGE_BODY, ...look.body })

// The preset the body is (each of its sliders the same), if any.
export function presetOf(look: CreatorLook): string | null {
  const b = bodyOf(look)
  return BODY_PRESETS.find(p => (Object.keys(p.body) as Array<keyof typeof p.body>).every(k => Math.abs(b[k] - p.body[k]) < 0.005))?.id ?? null
}

// Start from a preset: it sets the build and the widths; the height, the age and the chest stay.
export function withPreset(look: CreatorLook, id: string): CreatorLook {
  const p = BODY_PRESETS.find(x => x.id === id)
  return p ? { ...look, body: { ...bodyOf(look), ...p.body } } : look
}

// How tall the character is, about (an adult of average height is 170 cm; a child is as tall as one of that age).
const HEIGHT_CM: Record<string, number> = { infant: 70, toddler: 90, child: 125, teen: 163, young: 170, adult: 170, middle: 169, older: 167, elderly: 164 }
export function heightText(body: CreatorBodySliders): string {
  const base = HEIGHT_CM[body.age] ?? 170
  const cm = Math.round(base + clamp(body.height, -1, 1) * 12 * (base / 170))
  const inches = Math.round(cm / 2.54)
  return `${cm} cm · ${Math.floor(inches / 12)}′${inches % 12}″`
}
export function buildText(v: number): string {
  return v < -0.6 ? 'Very slight' : v < -0.2 ? 'Slim' : v <= 0.2 ? 'Average' : v <= 0.6 ? 'Solid' : 'Heavy'
}
export const ageText = (id: string): string => AGES.find(a => a.id === id)?.name ?? 'Adult'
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
// A new look (the age and the tile stay): a face, a hairstyle, colours from the palettes, and clothes (a top and bottoms, or a dress) with shoes, sometimes a coat,
// and a few accessories. `rnd` gives numbers from 0 to 1.
export function rollLook(lib: CharacterLibrary, look: CreatorLook, rnd: () => number = Math.random): CreatorLook {
  const one = <T>(list: T[]): T | undefined => list[Math.floor(rnd() * list.length)]
  const id = (cat: CreatorCategory) => one(partsIn(lib, cat))?.id
  const ids = (cat: CreatorCategory, chance = 1): string[] => { const x = rnd() < chance ? id(cat) : undefined; return x ? [x] : [] }
  const swatch = (slot: CreatorSlot) => one(swatchesOf(lib, slot))
  const age = look.body.age
  const child = ['infant', 'toddler', 'child'].includes(age)
  const preset = one(BODY_PRESETS)!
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
    body: { ...bodyOf(look), ...preset.body, height: Math.round((rnd() * 1.4 - 0.7) * 100) / 100, chest: Math.round((rnd() * 1.6 - 0.8) * 100) / 100 },
    parts,
    colours: { ...withoutLips(look.colours), skin, hair: swatch('hair') ?? look.colours.hair ?? '#3a2a20', eyes: swatch('eyes') ?? look.colours.eyes ?? '#5a3a24' },
    partColours,
  }
}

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
