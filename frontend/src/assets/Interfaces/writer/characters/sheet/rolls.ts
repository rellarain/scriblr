import type { CharacterDoc, CharacterLibrary, CreatorCategory, CreatorLook, CreatorSlot } from '../../../../../api/types'
import { colourName, type ColourKind } from '../describe'
import { heightRange } from '../creator/figure'
import { BODY_PRESETS, bodyOf, clothesSwatches, partsIn, presetBody, rollLook, swatchesOf, withAge } from '../creator/look'
import type { StoryPoint } from '../story'
import { AREAS, areasIn, valueOf, withValue, type Area } from './areas'
import { withSaid, type Said } from './canon'

// Rolls (R3): a reader's version of a character, candidates to brainstorm from, and a few words that steer a roll. A roll takes `rnd` (numbers from 0 to 1), so
// the same seed gives the same looks. Pure.

// A seeded source of numbers from 0 to 1 (mulberry32).
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

// ---- a reader's version ----
// What a reader might see: everything the story has told them is as it is (`said`), and the rest is rolled. Left alone even when the story has not said (the user's
// choice, 2026-12-28): the age, the height and build, and no beard is added. A limb that ends is the reader's only once the story says so.
export function readerLook(lib: CharacterLibrary, truth: CreatorLook, said: Map<string, Said[]>, doc: Pick<CharacterDoc, 'states' | 'creatorLook' | 'portrait'>, points: readonly StoryPoint[], rnd: () => number): CreatorLook {
  let l = rollLook(lib, truth, rnd)
  const beard = (truth.parts.facialHair ?? []).length > 0
  // (No limb ends: the key is left off, as on a body that never had one, so a version taken over does not count as changing the limbs.)
  const { limbs: _limbs, ...body } = l.body
  l = { ...l, parts: { ...l.parts, facialHair: beard ? l.parts.facialHair : [] }, body }
  return withSaid(l, said, doc, points)
}
export function readerLooks(lib: CharacterLibrary, truth: CreatorLook, said: Map<string, Said[]>, doc: Pick<CharacterDoc, 'states' | 'creatorLook' | 'portrait'>, points: readonly StoryPoint[], seed: number, count = 5): CreatorLook[] {
  return Array.from({ length: count }, (_, i) => readerLook(lib, truth, said, doc, points, seeded(seed * 1000 + i * 7919 + 13)))
}

// ---- a few words ----
// What a few typed words ask of a roll ("old sailor, tall, weathered"): the words that are known steer it, the rest are let be. `known` are the words that were
// understood, to show which were.
type Lib = Pick<CharacterLibrary, 'parts' | 'palettes'>
type Turn = (lib: Lib, look: CreatorLook, rnd: () => number) => CreatorLook
const body = (patch: (l: CreatorLook) => Partial<CreatorLook['body']>): Turn => (_lib, l) => ({ ...l, body: { ...l.body, ...patch(l) } })
const age = (id: string): Turn => (_lib, l) => ({ ...l, body: withAge(bodyOf(l), id) })
// (A few centimetres either way, so six candidates asked to be tall are not all one height.)
const tall = (by: number): Turn => (_lib, l, rnd) => ({ ...l, body: { ...l.body, cm: Math.round(heightRange(bodyOf(l)).typical * by + (rnd() - 0.5) * 7) } })
const swatch = (slot: CreatorSlot, kind: ColourKind, names: RegExp, fallback: string): Turn => (lib, l, rnd) => {
  const list = swatchesOf(lib, slot).filter(c => names.test(colourName(c, kind)))
  return { ...l, colours: { ...l.colours, [slot]: list.length > 0 ? list[Math.floor(rnd() * list.length)] : fallback } }
}
// A part of a category whose name or id has one of the words (the first found), put on; several categories: the first that has one.
const wear = (cats: CreatorCategory[], names: RegExp, off: CreatorCategory[] = []): Turn => (lib, l, rnd) => {
  for (const cat of cats) {
    const list = partsIn(lib, cat).filter(p => names.test(`${p.name} ${p.id}`.toLowerCase()))
    if (list.length === 0) continue
    const pick = list[Math.floor(rnd() * list.length)]
    const parts = { ...l.parts, [cat]: cat === 'accessory' || cat === 'marks' ? [...new Set([...(l.parts[cat] ?? []), pick.id])] : [pick.id] }
    for (const o of off) parts[o] = []
    // (A garment put on by a word gets a colour of its own, as a rolled one does: else every candidate's would be the library's one.)
    const garment = (['top', 'bottom', 'dress', 'outer', 'shoes'] as CreatorCategory[]).includes(cat)
    const swatches = garment && !l.partColours?.[pick.id] ? clothesSwatches(lib, pick.slot) : []
    const partColours = swatches.length > 0 ? { ...l.partColours, [pick.id]: swatches[Math.floor(rnd() * swatches.length)] } : l.partColours
    return { ...l, parts, partColours }
  }
  return l
}
const none = (cat: CreatorCategory): Turn => (_lib, l) => ({ ...l, parts: { ...l.parts, [cat]: [] } })
const RULES: Array<[RegExp, Turn]> = [
  [/\b(baby|infant)\b/, age('infant')], [/\btoddler\b/, age('toddler')], [/\b(child|kid|boy|girl)\b/, age('child')], [/\b(teen|teenager|teenage|adolescent|youth)\b/, age('teen')],
  [/\byoung\b/, age('young')], [/\bmiddle[- ]aged\b/, age('middle')], [/\b(old|older|aged|ageing|aging|grizzled)\b/, age('older')], [/\b(elderly|ancient|very old|frail)\b/, age('elderly')],
  [/\b(very tall|towering|giant)\b/, tall(1.13)], [/\btall\b/, tall(1.08)], [/\b(short|small|petite|little)\b/, tall(0.93)], [/\b(tiny|very short)\b/, tall(0.88)],
  [/\b(thin|slim|slender|skinny|lean|wiry|gaunt|slight)\b/, body(() => ({ weight: -0.55 }))], [/\b(stocky|sturdy|solid|stout|broad)\b/, body(() => ({ weight: 0.5, muscle: 0.4, shoulders: 1.12 }))],
  [/\b(heavy|fat|large|big|plump|round|portly)\b/, body(() => ({ weight: 1.2, sits: 'middle' }))], [/\b(muscular|strong|brawny|athletic|burly)\b/, body(() => ({ muscle: 0.8 }))],
  [/\b(black|raven)[- ]haired\b|\bblack hair\b/, swatch('hair', 'hair', /black/, '#1c1a19')], [/\b(blond|blonde|fair)[- ]haired\b|\bblond(e)? hair\b|\bblond(e)?\b/, swatch('hair', 'hair', /blond|fair|gold/, '#d8b46a')],
  [/\b(red|ginger|auburn|copper)[- ]haired\b|\b(red|ginger|auburn|copper) hair\b|\bredhead\b/, swatch('hair', 'hair', /red|auburn|copper|ginger/, '#8a3b1e')],
  [/\b(grey|gray|silver)[- ]haired\b|\b(grey|gray|silver) hair\b|\bgreying\b|\bgraying\b/, swatch('hair', 'hair', /grey|gray|silver/, '#8d8f93')], [/\bwhite[- ]haired\b|\bwhite hair\b/, swatch('hair', 'hair', /white/, '#e4e1da')],
  [/\b(brown|dark)[- ]haired\b|\bbrown hair\b|\bbrunette\b/, swatch('hair', 'hair', /brown|chestnut/, '#4a3324')],
  [/\bbald\b/, none('hair')], [/\blong[- ]haired\b|\blong hair\b/, wear(['hair'], /long/)], [/\bshort[- ]haired\b|\bshort hair\b|\bcropped\b/, wear(['hair'], /crop|short|buzz/)],
  [/\bcurly\b|\bcurls\b/, wear(['hair'], /curl|coil/)], [/\bbraid(s|ed)?\b|\bplait(s|ed)?\b/, wear(['hair'], /braid/)], [/\bbun\b/, wear(['hair'], /bun/)], [/\bponytail\b/, wear(['hair'], /pony/)],
  [/\b(beard|bearded)\b/, wear(['facialHair'], /full|short|long|goatee/)], [/\b(moustache|mustache)\b/, wear(['facialHair'], /moustache|handlebar/)], [/\b(stubble|unshaven)\b/, wear(['facialHair'], /stubble/)],
  [/\bclean[- ]shaven\b/, none('facialHair')],
  [/\bgreen[- ]eyed\b|\bgreen eyes\b/, swatch('eyes', 'eye', /green/, '#4f7a4a')], [/\bblue[- ]eyed\b|\bblue eyes\b/, swatch('eyes', 'eye', /blue/, '#3f5d73')],
  [/\b(grey|gray)[- ]eyed\b|\b(grey|gray) eyes\b/, swatch('eyes', 'eye', /grey|gray/, '#7f8a8f')], [/\b(brown|dark)[- ]eyed\b|\b(brown|dark) eyes\b/, swatch('eyes', 'eye', /brown|dark/, '#5a3a24')],
  [/\bhazel\b/, swatch('eyes', 'eye', /hazel|amber/, '#8a6a3a')],
  [/\b(pale|fair[- ]skinned)\b/, (lib, l) => { const s = swatchesOf(lib, 'skin'); return s[0] ? { ...l, colours: { ...l.colours, skin: s[0] } } : l }],
  [/\b(dark[- ]skinned|black)\b(?! hair)/, (lib, l, rnd) => { const s = swatchesOf(lib, 'skin'); return s.length > 1 ? { ...l, colours: { ...l.colours, skin: s[s.length - 1 - Math.floor(rnd() * Math.min(2, s.length))] } } : l }],
  [/\b(tan|tanned|brown[- ]skinned|olive)\b/, (lib, l) => { const s = swatchesOf(lib, 'skin'); return s.length > 2 ? { ...l, colours: { ...l.colours, skin: s[Math.floor(s.length / 2)] } } : l }],
  [/\b(scar|scarred)\b/, wear(['marks'], /scar/)], [/\bfreckle(s|d)?\b/, wear(['marks'], /freckle/)], [/\b(weathered|wrinkled|lined|worn)\b/, (lib, l, rnd) => wear(['marks'], /forehead/)(lib, wear(['marks'], /crow/)(lib, l, rnd), rnd)],
  [/\bmole\b/, wear(['marks'], /mole/)],
  [/\b(coat|cloak|overcoat)\b/, wear(['outer'], /coat/)], [/\bjacket\b/, wear(['outer'], /jacket/)], [/\b(blazer|suit)\b/, wear(['outer'], /blazer/)], [/\bhood(ie|ed)?\b/, wear(['top'], /hood/, ['dress'])],
  [/\b(dress|gown)\b/, wear(['dress'], /dress|gown|shift/, ['top', 'bottom'])], [/\bskirt\b/, wear(['bottom'], /skirt/, ['dress'])], [/\bshorts\b/, wear(['bottom'], /shorts/, ['dress'])],
  [/\b(trousers|pants)\b/, wear(['bottom'], /trouser|slim|wide|cargo/, ['dress'])], [/\bboots\b/, wear(['shoes'], /boot/)], [/\bheels\b/, wear(['shoes'], /heel/)], [/\bbarefoot\b/, none('shoes')],
  [/\b(glasses|spectacles)\b/, wear(['accessory'], /glasses/)], [/\bscarf\b/, wear(['accessory'], /scarf/)], [/\bbag\b/, wear(['accessory'], /bag/)], [/\bbelt\b/, wear(['accessory'], /belt/)],
]
export interface Steer { turns: Turn[]; known: string[] }
export function steerOf(text: string): Steer {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9' -]+/g, ' , ')} `
  const turns: Turn[] = [], known: string[] = []
  for (const [re, turn] of RULES) { const m = re.exec(t); if (m) { turns.push(turn); known.push(m[0].trim()) } }
  return { turns, known }
}
const steered = (lib: Lib, look: CreatorLook, s: Steer, rnd: () => number): CreatorLook => s.turns.reduce((l, turn) => turn(lib, l, rnd), look)

// ---- candidates ----
export const KEEP_SETS = ['body', 'face', 'hair', 'clothes'] as const
export type KeepSet = typeof KEEP_SETS[number]
const SET_AREAS: Record<KeepSet, Area[]> = { body: areasIn('body'), face: areasIn('face'), hair: areasIn('hair'), clothes: [...areasIn('clothes'), ...areasIn('accessories')] }
// The areas of a general area, with their parts: what "keep" and "take" move from one look to another.
export const areasOfSet = (set: string): Area[] => (set in SET_AREAS ? SET_AREAS[set as KeepSet] : areasIn(set)).filter(a => a.look)
export function takeAreas(to: CreatorLook, from: CreatorLook, areas: readonly Area[], only?: Map<string, string[]>): CreatorLook {
  let out = to
  for (const a of areas) { const parts = only ? only.get(a.id) : null; if (only && !parts) continue; out = withValue(out, a, valueOf(from, a, parts), parts) }
  // (A dress goes with no top and bottoms, and the reverse: what was taken wins.)
  const took = new Set(areas.filter(a => !only || only.has(a.id)).map(a => a.id))
  if (took.has('dress') && (out.parts.dress ?? []).length > 0 && !took.has('top')) out = { ...out, parts: { ...out.parts, top: [], bottom: [] } }
  if ((took.has('top') || took.has('bottoms')) && ((out.parts.top ?? []).length > 0 || (out.parts.bottom ?? []).length > 0) && !took.has('dress')) out = { ...out, parts: { ...out.parts, dress: [] } }
  return out
}
// One candidate: a body (unless the body is kept), a face, hair and clothes rolled, the words obeyed, and then what is kept put back: the general areas ticked, and
// the parts the story has said or a hand has locked (`held`: area -> its parts).
export function candidate(lib: CharacterLibrary, from: CreatorLook, o: { keep: readonly KeepSet[]; held?: Map<string, string[]>; words?: Steer; rnd: () => number }): CreatorLook {
  const rnd = o.rnd
  let l = from
  if (!o.keep.includes('body')) {
    const p = BODY_PRESETS[Math.floor(rnd() * BODY_PRESETS.length)]
    l = { ...l, body: { ...l.body, ...presetBody(p, bodyOf(from)), cm: Math.round(p.cm - 7 + rnd() * 14) } }
    l = { ...l, body: withAge(bodyOf(l), bodyOf(from).age) }
  }
  l = rollLook(lib, l, rnd)
  if (o.words) l = steered(lib, l, o.words, rnd)
  for (const set of o.keep) l = takeAreas(l, from, SET_AREAS[set])
  if (o.held && o.held.size > 0) l = takeAreas(l, from, AREAS.filter(a => a.look), o.held)
  return { ...l, tile: from.tile, pose: from.pose, expression: from.expression, emotion: from.emotion }
}
export function candidates(lib: CharacterLibrary, from: CreatorLook, o: { keep: readonly KeepSet[]; held?: Map<string, string[]>; words?: string; seed: number; count?: number }): CreatorLook[] {
  const words = o.words?.trim() ? steerOf(o.words) : undefined
  return Array.from({ length: o.count ?? 6 }, (_, i) => candidate(lib, from, { keep: o.keep, held: o.held, words, rnd: seeded(o.seed * 1000 + i * 104729 + 7) }))
}
// Roll only some areas of a look (the general area that is open, or everything but the body): the rest stays as it is, and so does what is held.
export function rollAreas(lib: CharacterLibrary, look: CreatorLook, areas: readonly Area[], held: Map<string, string[]> | undefined, rnd: () => number): CreatorLook {
  let out = takeAreas(look, candidate(lib, look, { keep: [], rnd }), areas)
  if (held && held.size > 0) out = takeAreas(out, look, AREAS.filter(a => a.look), held)
  return out
}
