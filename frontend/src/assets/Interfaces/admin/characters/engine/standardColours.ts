import type { ModelColour, ModelGenre, ModelRamp, ModelSlot, ModelSwatch } from '../../../../../api/types'

// What a new model starts with (and what "Add the standard slots" adds): the genre tags, a starter palette, and the colour slots with their default colours. Natural colours fit
// every genre; the fantasy and sci-fi ones are tagged with their genre. All of it is plain data an admin may change or delete.
// Slice 9f-4: the genres are Realistic, Fantasy and Sci-fi; the skins are the ten Monk tones (each cool, neutral or warm: the slot's undertone), with fantasy skins and a chrome
// that Roll takes now and then; hair has dyes, rolled now and then over a natural colour; the eyebrows take the hair's colour until they have one of their own; the clothes have
// an accent, rolled with them as a colour scheme.

export const REALISTIC = 'g_realistic', FANTASY = 'g_fantasy', SCIFI = 'g_scifi'

export const standardGenres = (): ModelGenre[] => [
  { id: REALISTIC, name: 'Realistic' },
  { id: FANTASY, name: 'Fantasy' },
  { id: SCIFI, name: 'Sci-fi' },
]

export const starterPalette = (): ModelSwatch[] => [
  { id: 'k1', name: 'Warm', h: 24, s: 46 },
  { id: 'k2', name: 'Rose', h: 350, s: 52 },
  { id: 'k3', name: 'Ink blue', h: 222, s: 38 },
  { id: 'k4', name: 'Moss', h: 104, s: 30 },
  { id: 'k5', name: 'Gold', h: 42, s: 68 },
]

// The standard ramp: the light 8 lighter, 4 less saturated and 3 degrees toward gold; the shadow 7 darker and 10 more saturated. Skin also turns 8 degrees toward red in shadow.
export const STANDARD_RAMP: ModelRamp = { light: { l: 8, s: -4, h: 3 }, shadow: { l: -7, s: 10, h: 0 } }
export const SKIN_RAMP: ModelRamp = { light: { l: 8, s: -4, h: 3 }, shadow: { l: -7, s: 10, h: 8 } }
export const UNDERTONE = 8

// The Monk Skin Tone Scale's ten tones, lightest to darkest.
const MONK = ['#f6ede4', '#f3e7db', '#f7ead0', '#eadaba', '#d7bd96', '#a07e56', '#825c43', '#604134', '#3a312a', '#292420']
const SKIN_FANTASY: Array<[string, string]> = [['Sky', '#6f94bf'], ['Teal', '#4f9a96'], ['Moss', '#7ea65e'], ['Violet', '#8a6aa8'], ['Stone', '#9d9ea4'], ['Ember', '#b5473a']]
const SKIN_SCIFI: Array<[string, string]> = [['Chrome', '#c4c8cf']]
const HAIR: Array<[string, string]> = [
  ['Black', '#111111'], ['Near black', '#2b1d16'], ['Dark brown', '#4a3022'], ['Brown', '#6b4428'], ['Light brown', '#8a5a33'], ['Dark blond', '#b8864b'],
  ['Blond', '#d9b26b'], ['Pale blond', '#ecd9a6'], ['Auburn', '#8f3a1e'], ['Copper', '#b5482a'], ['Gray', '#9a9a9a'], ['White', '#e2e0dc'],
]
const DYES: Array<[string, string]> = [['Pink', '#e0679a'], ['Magenta', '#c2306a'], ['Blue', '#3f6fd1'], ['Teal', '#2bb3a3'], ['Violet', '#7d4bc2'], ['Green', '#5aa646'], ['Orange', '#e0802a'], ['Silver', '#c4c8cf']]
const EYE = ['#2d1b12', '#4a2e1f', '#6b4226', '#8a6a3a', '#b08d57', '#3e6b5a', '#5b7f3a', '#2f4a7a', '#6a8fb3', '#7a7f86']
const EYE_OTHER = ['#8a5ab0', '#d6789a', '#d6b030', '#b02a2a', '#c4c8cf', '#f0f0f0', '#3fe0e0', '#9be03a', '#e0802a', '#111111']
const LIP = ['#d08a7a', '#c47a6a', '#b46a5e', '#9c4f45', '#8a4a44', '#6e3a35', '#9c2f3a', '#5e2e28']
const CLOTH: Array<[string, string]> = [
  ['Navy', '#2f3d5c'], ['Slate', '#2f4a5a'], ['Wine', '#802020'], ['Forest', '#3e5a3a'], ['Cream', '#d9d2c0'], ['Charcoal', '#2b2b33'], ['Mustard', '#c9a227'],
  ['Plum', '#5a3e6b'], ['Rust', '#8a4a2a'], ['Teal', '#2f6a6a'], ['Blush', '#e8c3c3'], ['Off-white', '#ece8e0'], ['Gray', '#7a7a7a'],
]
const ACCENT: Array<[string, string]> = [
  ['Gold', '#c9a227'], ['Silver', '#b9bcc2'], ['Red', '#a8323a'], ['Ivory', '#e8dcc0'], ['Black', '#1f1f24'], ['Teal', '#2f8a86'],
  ['Rose', '#c97a8a'], ['Navy', '#2f3d5c'], ['Green', '#4a7a3a'], ['Orange', '#d07a2a'], ['Sky', '#7aa6d6'], ['Brown', '#6b4a32'],
]
const SHOE = ['#1a1a1a', '#3b2a20', '#5a3e2b', '#2f3a4a', '#6b6b6b', '#d9d2c0']

const ramp = (r: ModelRamp): ModelRamp => ({ light: { ...r.light }, shadow: { ...r.shadow } })
const plain = (prefix: string, hexes: readonly string[], genres: string[] = [], from = 1, tag = ''): ModelColour[] =>
  hexes.map((hex, i): ModelColour => ({ id: `c_${prefix}_${tag}${from + i}`, name: '', hex, genres: [...genres] }))
const named = (prefix: string, list: ReadonlyArray<[string, string]>, genres: string[] = [], tag = '', dye = false): ModelColour[] =>
  list.map(([name, hex], i): ModelColour => ({ id: `c_${prefix}_${tag}${i + 1}`, name, hex, genres: [...genres], ...(dye ? { dye: true } : {}) }))

export const standardSlots = (): ModelSlot[] => [
  {
    id: 'k_skin', name: 'Skin', lMin: 10, lRest: 60, lMax: 94, aMin: 100, aRest: 100, aMax: 100,
    colours: [...MONK.map((hex, i): ModelColour => ({ id: `c_skin_${i + 1}`, name: `Monk ${i + 1}`, hex, genres: [] })), ...named('skin', SKIN_FANTASY, [FANTASY], 'f'), ...named('skin', SKIN_SCIFI, [SCIFI], 's')],
    undertone: UNDERTONE, ramp: ramp(SKIN_RAMP), chance: { [FANTASY]: 33, [SCIFI]: 17 },
  },
  {
    id: 'k_hair', name: 'Hair', lMin: 4, lRest: 26, lMax: 96, aMin: 60, aRest: 100, aMax: 100,
    colours: [...named('hair', HAIR), ...named('hair', DYES, [], 'd', true)], dyeChance: { [REALISTIC]: 10, [FANTASY]: 25, [SCIFI]: 25 },
  },
  { id: 'k_brow', name: 'Eyebrows', lMin: 4, lRest: 26, lMax: 96, aMin: 60, aRest: 100, aMax: 100, colours: named('brow', HAIR.slice(0, 8)), follows: 'k_hair' },
  { id: 'k_eye', name: 'Eyes', lMin: 4, lRest: 38, lMax: 96, aMin: 100, aRest: 100, aMax: 100, colours: [...plain('eye', EYE), ...plain('eye', EYE_OTHER, [FANTASY, SCIFI], 1, 'f')] },
  { id: 'k_lip', name: 'Lips', lMin: 20, lRest: 56, lMax: 85, aMin: 60, aRest: 100, aMax: 100, colours: plain('lip', LIP) },
  { id: 'k_cloth', name: 'Clothes', lMin: 10, lRest: 44, lMax: 92, aMin: 100, aRest: 100, aMax: 100, colours: named('cloth', CLOTH) },
  { id: 'k_accent', name: 'Accent', lMin: 10, lRest: 50, lMax: 92, aMin: 100, aRest: 100, aMax: 100, colours: named('accent', ACCENT), accentOf: 'k_cloth' },
  { id: 'k_shoe', name: 'Shoes', lMin: 6, lRest: 16, lMax: 86, aMin: 100, aRest: 100, aMax: 100, colours: plain('shoe', SHOE) },
]
