import type { CharacterLibrary, CreatorCategory, CreatorLook, CreatorPart } from '../../../../../api/types'
import {
  AGE_WORDS, EXPRESSION_WORDS, FRONT_WORDS, HAIRLINE_WORDS, LENGTH_WORDS, STYLE_WORDS, TEXTURE_WORDS, article, cap, colourName, listed, lower, metalName,
  type AppearanceField, type AppearanceKey,
} from '../describe'
import { cmOf, heightRange, weightOf } from './figure'
import { CLOTH_NAMES, END_NAMES, LIMB_NAMES, chainOf, deviceColour, limbIn, limbText, limbsText } from './limbEnds'
import { HAIRSTYLES } from './hairstyles'
import {
  PREGNANCY, SITS, STATURES, WIDTHS, WIDTH_NAMES, ageText, bodyOf, chestText, chosenIn, heightText, legsText, muscleText, pregnancyOf, sitsOf, sitsShows, slotColour, statureId,
  weightText, widthText, widthWord,
} from './look'

// A look in words: a first draft of the Appearance fields (`describeLook`), and what differs between two looks, as lines (`lookDiff`: "Hair: Shoulder curls > Short
// crop"). Pure. The part names are the library's; the colours are named as an author would (`colourName`). No pronoun is guessed: the paragraph starts with the name.

type Lib = Pick<CharacterLibrary, 'parts' | 'palettes'>
const CHILD = ['infant', 'toddler', 'child']

const partOf = (lib: Lib, id: string): CreatorPart | undefined => lib.parts.find(p => p.id === id)
const nameOf = (lib: Lib, id: string): string => partOf(lib, id)?.name ?? id.replace(/^[^.]*\./, '')
const first = (lib: Lib, look: CreatorLook, cat: CreatorCategory): string | null => chosenIn(lib, look, cat)[0] ?? null
// A part's colour: its own, else its slot's.
const colourOfPart = (lib: Lib, look: CreatorLook, id: string): string => {
  const part = partOf(lib, id)
  return look.partColours?.[id] ?? slotColour(lib, look, part?.slot ?? 'cloth1')
}
// A garment in words: "a rust cropped jacket" (metal as a metal: "silver round glasses").
function garment(lib: Lib, look: CreatorLook, id: string): string {
  const part = partOf(lib, id)
  const colour = part?.slot === 'metal' ? metalName(colourOfPart(lib, look, id)) : colourName(colourOfPart(lib, look, id), 'cloth')
  const name = lower(nameOf(lib, id))
  const plural = /s$/.test(name) && !/dress$/.test(name)
  return plural ? `${colour} ${name}` : `${article(colour)} ${colour} ${name}`
}
// A mark in words: plural names as they are ("freckles", "crow's feet"), one thing with an article ("a scar").
const markWords = (name: string) => (/s$|feet$/.test(lower(name)) ? lower(name) : `${article(name)} ${lower(name)}`)

export function heightWords(look: CreatorLook): string {
  const b = bodyOf(look)
  const cm = heightText(b).split(' (')[0]
  if (statureId(b) !== 'average') return `Of short stature, about ${cm}`
  // (How tall for its age: about a head's half either way is tall or short.)
  const by = (cmOf(b) - heightRange(b).typical) / (heightRange(b).typical * 0.067)
  const tall = by > 0.6 ? 'Tall' : by > 0.2 ? 'A little taller than most' : by < -0.6 ? 'Short' : by < -0.2 ? 'A little shorter than most' : 'Of average height'
  return `${tall}, about ${cm}`
}

function hairWords(lib: Lib, look: CreatorLook): string {
  const b = bodyOf(look)
  const facial = first(lib, look, 'facialHair')
  const beard = facial && !CHILD.includes(b.age) ? `${article(nameOf(lib, facial))} ${lower(nameOf(lib, facial))}` : ''
  const style = first(lib, look, 'hair')
  if (!style) return ['Bald', beard].filter(Boolean).join('; ')
  const colour = colourName(slotColour(lib, look, 'hair'), 'hair')
  const fields = HAIRSTYLES.find(([id]) => `hair.${id}` === style)?.[2]
  if (!fields) return [`${cap(lower(nameOf(lib, style)))} ${colour} hair`, beard].filter(Boolean).join('; ')
  const length = LENGTH_WORDS[fields.hairLength] ?? fields.hairLength
  const texture = fields.hairLength === 'buzzed' ? '' : `${TEXTURE_WORDS[fields.hairTexture] ?? ''} `
  const extras = [STYLE_WORDS[fields.hairStyle ?? 'plain'] ?? '', FRONT_WORDS[fields.hairFront ?? 'none'] ?? '', HAIRLINE_WORDS[fields.hairline ?? ''] ?? ''].filter(Boolean)
  return [`${cap(length)} ${texture}${colour} hair${extras.length > 0 ? `, ${extras.join(', ')}` : ''}`, beard].filter(Boolean).join('; ')
}

function faceWords(lib: Lib, look: CreatorLook): string {
  const pick = (cat: CreatorCategory) => { const id = first(lib, look, cat); return id ? lower(nameOf(lib, id)) : '' }
  const head = pick('head'), brows = pick('brows'), nose = pick('nose'), mouth = pick('mouth')
  const shape = head === 'pointed chin' ? 'pointed-chin' : head || 'oval'
  const parts = [brows ? `${brows} brows` : 'no brows', nose && `${article(nose)} ${nose} nose`, mouth && `${article(mouth)} ${mouth} mouth`].filter(Boolean)
  const ears = first(lib, look, 'ears') === 'ears.protruding' ? '; ears that stick out' : ''
  return `${cap(article(shape))} ${shape} face with ${listed(parts)}${ears}`
}

function styleWords(lib: Lib, look: CreatorLook): string {
  const one = (cat: CreatorCategory) => { const id = first(lib, look, cat); return id ? garment(lib, look, id) : '' }
  const top = one('dress') || one('top'), outer = one('outer')
  const main = outer && top ? `${outer} over ${top}` : outer || top
  const rest = [main, one('bottom'), one('shoes')].filter(Boolean)
  const accessories = chosenIn(lib, look, 'accessory').map(id => garment(lib, look, id))
  if (rest.length === 0 && accessories.length === 0) return ''
  return `Wears ${rest.length > 0 ? listed(rest) : listed(accessories)}${rest.length > 0 && accessories.length > 0 ? `, with ${listed(accessories)}` : ''}`
}

// Where a body carries its weight, and how far along a pregnancy is, in words.
const CARRIED: Record<string, string> = { middle: 'in the middle', hips: 'on the hips and thighs', chestHips: 'on the chest and hips', top: 'on the chest and shoulders' }
const EXPECTING = ['', 'in early pregnancy', 'pregnant', 'heavily pregnant']

// Every field of the look in words (an empty text where the look has nothing to say: the voice). `appearance` is the paragraph that joins them, starting with the name.
export function describeLook(lib: Lib, look: CreatorLook, name = ''): Record<AppearanceField, string> {
  const b = bodyOf(look)
  const eyesShape = first(lib, look, 'eyes')
  const eyes = `${cap(colourName(slotColour(lib, look, 'eyes'), 'eye'))}${eyesShape ? `, ${lower(nameOf(lib, eyesShape))}` : ''} eyes`
  const extras = [
    b.shoulders > 1.1 ? 'wide shoulders' : b.shoulders < 0.9 ? 'narrow shoulders' : '',
    b.hips > 1.1 ? 'wide hips' : '', b.waist < 0.9 ? 'a narrow waist' : '',
    b.neck > 1.12 ? 'a thick neck' : b.neck < 0.88 ? 'a slender neck' : '',
    (b.legs ?? 1) > 1.04 ? 'long legs' : (b.legs ?? 1) < 0.96 ? 'short legs' : '',
  ].filter(Boolean)
  const weight = weightText(weightOf(b)), strong = (b.muscle ?? 0) >= 0.45 ? ', muscular' : ''
  // (Where the weight sits is said only of a body that carries some; a pregnancy from its first step.)
  const carried = sitsShows(b) && sitsOf(b) !== 'even' ? `, carried ${CARRIED[sitsOf(b)]}` : ''
  const expecting = EXPECTING[pregnancyOf(b)]
  // (FG7) The limbs that end, said plainly, the character's own left and right.
  const limbs = limbsText(b)
  const build = `${cap(lower(weight))} build${strong}${carried}${extras.length > 0 ? `, with ${listed(extras)}` : ''}${expecting ? `; ${expecting}` : ''}${limbs ? `; ${lower(limbs[0])}${limbs.slice(1)}` : ''}`
  const marks = chosenIn(lib, look, 'marks').map(id => markWords(nameOf(lib, id)))
  const parts: Record<AppearanceKey, string> = {
    height: heightWords(look),
    build,
    skin: `${cap(colourName(slotColour(lib, look, 'skin'), 'skin'))} skin${b.age === 'older' || b.age === 'elderly' ? ', lined with age' : ''}`,
    hair: hairWords(lib, look),
    eyes,
    face: faceWords(lib, look),
    voice: '',
    bearing: `Usually looks ${EXPRESSION_WORDS[look.expression] ?? 'calm'}`,
    style: styleWords(lib, look),
    marks: marks.length > 0 ? cap(listed(marks)) : '',
  }
  const who = name.trim() ? `${name.trim()} is ${AGE_WORDS[b.age] ?? 'an adult'}` : cap(AGE_WORDS[b.age] ?? 'an adult')
  const shape = [
    lower(weight) === 'average' ? '' : lower(weight), /average/.test(parts.height) ? '' : lower(parts.height.split(',')[0]), pregnancyOf(b) >= 2 ? expecting : '',
  ].filter(Boolean)
  const first1 = `${who}${shape.length > 0 ? `, ${listed(shape)}` : ''}, with ${lower(parts.skin.split(',')[0])}, ${lower(eyes)} and ${lower(parts.hair.split(';')[0])}.`
  const appearance = [first1, limbs ? `${limbs}.` : '', parts.style ? `${parts.style}.` : '', parts.marks ? `${parts.marks}.` : ''].filter(Boolean).join(' ')
  return { appearance, ...parts }
}

// ---- what differs ----
const CATEGORY_LABELS: Array<[CreatorCategory, string]> = [
  ['head', 'Face shape'], ['ears', 'Ears'], ['eyes', 'Eyes'], ['brows', 'Brows'], ['nose', 'Nose'], ['mouth', 'Mouth'], ['marks', 'Marks'], ['hair', 'Hair'], ['facialHair', 'Facial hair'],
  ['top', 'Top'], ['bottom', 'Bottoms'], ['dress', 'Dress'], ['outer', 'Outer'], ['shoes', 'Shoes'], ['accessory', 'Accessories'],
]
const SEVERAL: CreatorCategory[] = ['marks', 'accessory']
const GARMENT: CreatorCategory[] = ['top', 'bottom', 'dress', 'outer', 'shoes', 'accessory']

// How two looks differ, as lines: the age, the size and the widths that moved, each category whose choice is another (a part of several put on, +, or taken off, −), a
// garment of another colour, and the colours of the skin, the hair, the eyes and the lips (as words, or as the colours when the words are the same), and the
// expression. The pose and the tile are not a difference of the person.
export function lookDiff(lib: Lib, a: CreatorLook, b: CreatorLook): string[] {
  const lines: string[] = []
  const x = bodyOf(a), y = bodyOf(b)
  if (x.age !== y.age) lines.push(`Age: ${ageText(x.age)} > ${ageText(y.age)}`)
  if (heightText(x) !== heightText(y)) lines.push(`Height: ${heightText(x)} > ${heightText(y)}`)
  if (Math.abs(weightOf(x) - weightOf(y)) >= 0.1) lines.push(`Build: ${weightText(weightOf(x))} > ${weightText(weightOf(y))}`)
  // (A width in the words its slider says; two widths of one word, as how far each is from the average.)
  for (const k of WIDTHS) {
    if (Math.abs(x[k] - y[k]) < 0.05) continue
    const p = widthWord(k, x[k]), q = widthWord(k, y[k])
    lines.push(p !== q ? `${WIDTH_NAMES[k]}: ${p} > ${q}` : `${WIDTH_NAMES[k]}: ${widthText(x[k])} > ${widthText(y[k])}`)
  }
  if (Math.abs(x.chest - y.chest) >= 0.1) lines.push(`Chest: ${chestText(x.chest)} > ${chestText(y.chest)}`)
  const said = <T,>(label: string, p: T, q: T, word: (v: T) => string) => { if (word(p) !== word(q)) lines.push(`${label}: ${word(p)} > ${word(q)}`) }
  said('Muscle', x.muscle ?? 0, y.muscle ?? 0, muscleText)
  if (sitsShows(x) || sitsShows(y)) said('Weight sits', sitsOf(x), sitsOf(y), id => SITS.find(s => s.id === id)?.name ?? id)
  said('Legs', x.legs ?? 1, y.legs ?? 1, legsText)
  said('Pregnancy', pregnancyOf(x), pregnancyOf(y), i => PREGNANCY[i].name)
  said('Stature', statureId(x), statureId(y), id => STATURES.find(s => s.id === id)?.name ?? id)
  // (FG7) A limb: whole, or where it ends and what is in its place; when that is the same, what else of it is another.
  for (const id of Object.keys(LIMB_NAMES) as Array<keyof typeof LIMB_NAMES>) {
    const p = limbIn(x, id), q = limbIn(y, id), name = LIMB_NAMES[id]
    if (limbText(id, p) !== limbText(id, q)) { lines.push(`${name}: ${limbText(id, p)} > ${limbText(id, q)}`); continue }
    if (!p || !q) continue
    const none = (p.device ?? 'none') === 'none'
    if (none && (p.cloth ?? 'short') !== (q.cloth ?? 'short')) lines.push(`${name}, its ${chainOf(id) === 'arm' ? 'sleeve' : 'trouser leg'}: ${CLOTH_NAMES[p.cloth ?? 'short']} > ${CLOTH_NAMES[q.cloth ?? 'short']}`)
    if (none && (p.end ?? 'plain') !== (q.end ?? 'plain')) lines.push(`${name}, its end: ${END_NAMES[p.end ?? 'plain']} > ${END_NAMES[q.end ?? 'plain']}`)
    if (none) continue
    const c = p.colour || deviceColour(p.device ?? 'none', slotColour(lib, a, 'skin')), d = q.colour || deviceColour(q.device ?? 'none', slotColour(lib, b, 'skin'))
    if (c !== d) { const n = colourName(c, 'cloth'), m = colourName(d, 'cloth'); lines.push(`${name}, its colour: ${n === m ? `${c} > ${d}` : `${n} > ${m}`}`) }
  }
  for (const [cat, label] of CATEGORY_LABELS) {
    const p = chosenIn(lib, a, cat), q = chosenIn(lib, b, cat)
    if (SEVERAL.includes(cat)) {
      for (const id of q) if (!p.includes(id)) lines.push(`${label}: + ${lower(nameOf(lib, id))}`)
      for (const id of p) if (!q.includes(id)) lines.push(`${label}: − ${lower(nameOf(lib, id))}`)
    } else if (p[0] !== q[0]) {
      lines.push(`${label}: ${p[0] ? nameOf(lib, p[0]) : 'none'} > ${q[0] ? nameOf(lib, q[0]) : 'none'}`)
      continue
    }
    if (GARMENT.includes(cat)) {
      for (const id of q.filter(i => p.includes(i))) {
        const c = colourOfPart(lib, a, id), d = colourOfPart(lib, b, id)
        if (c === d) continue
        const n = colourName(c, 'cloth'), m = colourName(d, 'cloth')
        lines.push(`${cap(lower(nameOf(lib, id)))} colour: ${n === m ? `${c} > ${d}` : `${n} > ${m}`}`)
      }
    }
  }
  for (const [slot, label, kind] of [['skin', 'Skin', 'skin'], ['hair', 'Hair colour', 'hair'], ['eyes', 'Eye colour', 'eye'], ['lips', 'Lips', 'cloth']] as const) {
    const c = slotColour(lib, a, slot), d = slotColour(lib, b, slot)
    const own = slot === 'lips' ? [a.colours.lips, b.colours.lips] : null
    if (own ? own[0] === own[1] : c === d) continue
    const n = own && !own[0] ? 'natural' : colourName(c, kind), m = own && !own[1] ? 'natural' : colourName(d, kind)
    lines.push(`${label}: ${n === m ? `${own?.[0] ?? c} > ${own?.[1] ?? d}` : `${n} > ${m}`}`)
  }
  if (a.expression !== b.expression) lines.push(`Expression: ${cap(a.expression)} > ${cap(b.expression)}`)
  return lines
}


// ---- an area in words (R3) ----
// What a look has in one area of the character's sheet, as a plotpoint's title and description ("Green almond eyes": "Almond eyes, green."). The title is the quality
// in a few words (at most TITLE characters); the description says it in a sentence where there is more to say. An area with nothing in it says so ("No outerwear"),
// since a form that takes something off is a change too. `area` is an id of sheet/areas.ts.
const TITLE = 50, BODY = 255
const cut = (text: string, limit: number): string => (text.length <= limit ? text : `${text.slice(0, limit - 1).replace(/[\s,;:.]+\S*$/, '')}\u2026`)
function hairstyleWords(lib: Lib, look: CreatorLook): string {
  const style = first(lib, look, 'hair')
  if (!style) return 'Bald'
  const fields = HAIRSTYLES.find(([id]) => `hair.${id}` === style)?.[2]
  if (!fields) return `${cap(lower(nameOf(lib, style)))} hair`
  const length = LENGTH_WORDS[fields.hairLength] ?? fields.hairLength
  const texture = fields.hairLength === 'buzzed' ? '' : `${TEXTURE_WORDS[fields.hairTexture] ?? ''} `
  const extras = [STYLE_WORDS[fields.hairStyle ?? 'plain'] ?? '', FRONT_WORDS[fields.hairFront ?? 'none'] ?? '', HAIRLINE_WORDS[fields.hairline ?? ''] ?? ''].filter(Boolean)
  return `${cap(length)} ${texture}hair${extras.length > 0 ? `, ${extras.join(', ')}` : ''}`.replace(/\s+/g, ' ')
}
const NOTHING: Record<string, string> = { top: 'No top', bottoms: 'No bottoms', dress: 'No dress', outerwear: 'No outerwear', shoes: 'Barefoot' }
const GARMENT_OF: Record<string, CreatorCategory> = { top: 'top', bottoms: 'bottom', dress: 'dress', outerwear: 'outer', shoes: 'shoes' }
type Full = Lib & Partial<Pick<CharacterLibrary, 'poses' | 'emotions' | 'expressions'>>

export function areaWords(lib: Full, look: CreatorLook, area: string): { title: string; body: string } {
  const b = bodyOf(look)
  const all = describeLook(lib, look)
  const pick = (cat: CreatorCategory): string => { const id = first(lib, look, cat); return id ? lower(nameOf(lib, id)) : '' }
  const say = (title: string, body = ''): { title: string; body: string } => ({ title: cut(title, TITLE), body: body && body !== title ? cut(body, BODY) : title.length > TITLE ? cut(title, BODY) : '' })
  switch (area) {
    case 'build': return say(`${weightText(weightOf(b))} build${(b.muscle ?? 0) >= 0.45 ? ', muscular' : ''}`, `${all.build}.`)
    case 'height': return say(heightText(b).split(' (')[0], `${heightWords(look)}.`)
    case 'age': return say(cap(AGE_WORDS[b.age] ?? 'an adult'))
    case 'skin': return say(all.skin.split(',')[0], all.skin.includes(',') ? `${all.skin}.` : '')
    case 'limbs': { const text = limbsText(b); return text ? say(text.split(';')[0], `${text}.`) : say('Every limb whole') }
    case 'face-shape': { const shape = pick('head') || 'oval'; return say(`${cap(article(shape))} ${shape} face`) }
    case 'eyes': { const colour = colourName(slotColour(lib, look, 'eyes'), 'eye'), shape = pick('eyes'); return say(`${cap(colour)}${shape ? ` ${shape}` : ''} eyes`, shape ? `${cap(shape)} eyes, ${colour}.` : '') }
    case 'brows': { const name = pick('brows'); return say(name ? `${cap(name)} brows` : 'No brows') }
    case 'nose': { const name = pick('nose'); return say(name ? `${cap(article(name))} ${name} nose` : 'A plain nose') }
    case 'mouth': {
      const name = pick('mouth'), lips = look.colours.lips
      return say(name ? `${cap(article(name))} ${name} mouth` : 'A plain mouth', lips ? `${name ? `${cap(article(name))} ${name} mouth` : 'The mouth'}, the lips ${colourName(lips, 'cloth')}.` : '')
    }
    case 'ears': { const name = pick('ears'); return say(name ? `${cap(name)} ears` : 'Plain ears') }
    case 'marks': return say(all.marks || 'No marks')
    case 'hairstyle': return say(hairstyleWords(lib, look))
    case 'hair-colour': return say(`${cap(colourName(slotColour(lib, look, 'hair'), 'hair'))} hair`)
    case 'facial-hair': { const id = first(lib, look, 'facialHair'); return say(id ? `${cap(article(nameOf(lib, id)))} ${lower(nameOf(lib, id))}` : 'Clean-shaven') }
    case 'top': case 'bottoms': case 'dress': case 'outerwear': case 'shoes': { const id = first(lib, look, GARMENT_OF[area]); return say(id ? cap(garment(lib, look, id)) : NOTHING[area]) }
    case 'accessories': { const list = chosenIn(lib, look, 'accessory').map(id => garment(lib, look, id)); return say(list.length > 0 ? cap(listed(list)) : 'No accessories') }
    case 'stance': return say(lib.poses?.find(p => p.id === look.pose)?.name ?? cap(look.pose || 'standing'))
    case 'emotion': {
      const e = look.emotion ? lib.emotions?.find(x => x.id === look.emotion!.id) : undefined
      if (look.emotion && e) {
        const level = Math.max(0, Math.min(9, Math.round(look.emotion.level)))
        const word = e.words[level <= 2 ? 0 : level <= 6 ? 1 : 2] ?? ''
        return say(`${e.name}, level ${level}${look.emotion.variation && look.emotion.variation !== 'A' ? ` ${look.emotion.variation}` : ''}`, word ? `${cap(word)}.` : '')
      }
      const face = lib.expressions?.find(x => x.id === look.expression)?.name
      return say(face && look.expression !== 'neutral' ? face : 'Calm')
    }
    default: return { title: '', body: '' }
  }
}
