import type { CreatorBodySliders, CreatorCategory, CreatorLook, CreatorSlot, LookChange } from '../../../../../api/types'

// A character's areas (R3; docs/requirements/characters-maps-items.md, section 13): the general areas (the Character element's fieldsets) and the specific areas (its
// fields), built in. The backend's list (storage/character_areas.py) is the same one: areas.test.ts reads it. An area of a look is a part of how the character is
// drawn, with the parts a plotpoint can tick; an area of words holds plotpoints the writer writes. An area holds from where its plotpoint is placed until it changes
// ('on'), or only where it is placed ('here'). Pure.

export type Hold = 'on' | 'here'
// A part of an area: the keys of a look it is (a garment's colour is its chosen part's own colour).
export interface AreaPart { id: string; name: string; cats?: CreatorCategory[]; slots?: CreatorSlot[]; body?: Array<keyof CreatorBodySliders>; pose?: true; emotion?: true; colour?: CreatorCategory[] }
export interface Area { id: string; set: string; name: string; look: boolean; hold: Hold; parts: AreaPart[] }

export const CHARACTER_NODE_ID = 'el-character'
export const SETS: Array<{ id: string; name: string }> = [
  { id: 'body', name: 'Body' }, { id: 'face', name: 'Face' }, { id: 'hair', name: 'Hair' }, { id: 'clothes', name: 'Clothes' }, { id: 'accessories', name: 'Accessories' },
  { id: 'pose-and-emotion', name: 'Pose and emotion' }, { id: 'identity', name: 'Identity' }, { id: 'personality', name: 'Personality' }, { id: 'background', name: 'Background' },
  { id: 'manner', name: 'Manner' }, { id: 'story', name: 'Story' }, { id: 'inventory', name: 'Inventory' },
]

const look = (id: string, set: string, name: string, parts: AreaPart[], hold: Hold = 'on'): Area => ({ id, set, name, look: true, hold, parts })
const words = (id: string, set: string, name: string): Area => ({ id, set, name, look: false, hold: 'on', parts: [] })
const shape = (cat: CreatorCategory, name = 'Shape'): AreaPart => ({ id: 'shape', name, cats: [cat] })
const garment = (id: string, name: string, cat: CreatorCategory): Area => look(id, 'clothes', name, [{ id: 'garment', name: 'Garment', cats: [cat] }, { id: 'colour', name: 'Colour', colour: [cat] }], 'here')

export const AREAS: Area[] = [
  look('build', 'body', 'Build', [
    { id: 'weight', name: 'Weight', body: ['weight', 'build', 'sits'] }, { id: 'muscle', name: 'Muscle', body: ['muscle'] },
    { id: 'frame', name: 'Frame', body: ['shoulders', 'hips', 'chest', 'neck', 'waist', 'thighs', 'calves', 'legs', 'stature'] }, { id: 'pregnancy', name: 'Pregnancy', body: ['pregnant'] },
  ]),
  look('height', 'body', 'Height', [{ id: 'height', name: 'Height', body: ['cm', 'height'] }]),
  look('age', 'body', 'Age', [{ id: 'age', name: 'Age', body: ['age'] }]),
  look('skin', 'body', 'Skin', [{ id: 'colour', name: 'Colour', slots: ['skin'] }]),
  look('limbs', 'body', 'Limbs', [{ id: 'limbs', name: 'Limbs', body: ['limbs'] }]),
  words('in-words', 'body', 'In words'),
  look('face-shape', 'face', 'Face shape', [shape('head')]),
  look('eyes', 'face', 'Eyes', [shape('eyes'), { id: 'colour', name: 'Colour', slots: ['eyes'] }]),
  look('brows', 'face', 'Brows', [shape('brows')]),
  look('nose', 'face', 'Nose', [shape('nose')]),
  look('mouth', 'face', 'Mouth', [shape('mouth'), { id: 'colour', name: 'Lip colour', slots: ['lips'] }]),
  look('ears', 'face', 'Ears', [shape('ears')]),
  look('marks', 'face', 'Marks', [{ id: 'marks', name: 'Marks', cats: ['marks'] }]),
  look('hairstyle', 'hair', 'Hairstyle', [shape('hair', 'Style')], 'here'),
  look('hair-colour', 'hair', 'Hair colour', [{ id: 'colour', name: 'Colour', slots: ['hair'] }]),
  look('facial-hair', 'hair', 'Facial hair', [shape('facialHair', 'Style')], 'here'),
  garment('top', 'Top', 'top'), garment('bottoms', 'Bottoms', 'bottom'), garment('dress', 'Dress', 'dress'), garment('outerwear', 'Outerwear', 'outer'), garment('shoes', 'Shoes', 'shoes'),
  words('style', 'clothes', 'Style'),
  look('accessories', 'accessories', 'Accessories', [{ id: 'accessories', name: 'Accessories', cats: ['accessory'], colour: ['accessory'] }], 'here'),
  look('stance', 'pose-and-emotion', 'Stance', [{ id: 'stance', name: 'Stance', pose: true }], 'here'),
  look('emotion', 'pose-and-emotion', 'Emotion', [{ id: 'emotion', name: 'Emotion', emotion: true }], 'here'),
  words('role', 'identity', 'Role'), words('occupation', 'identity', 'Occupation'), words('in-a-sentence', 'identity', 'In a sentence'),
  words('personality', 'personality', 'Personality'), words('what-they-want', 'personality', 'What they want'), words('why-they-want-it', 'personality', 'Why they want it'),
  words('what-they-fear', 'personality', 'What they fear'), words('their-flaw', 'personality', 'Their flaw'), words('their-strength', 'personality', 'Their strength'),
  words('history', 'background', 'History'),
  words('voice', 'manner', 'Voice'), words('bearing', 'manner', 'Bearing'),
  words('arc', 'story', 'Arc'), words('life-events', 'story', 'Life events'),
  words('belongings', 'inventory', 'Belongings'),
]
// The look's other colours (the clothes' shared colours of an older look): no area of the sheet, but a form may change them, so nothing of a look is left out.
export const OTHER: Area = look('colours', '', 'Colours', [{ id: 'colours', name: 'Colours', slots: ['cloth1', 'cloth2', 'cloth3', 'accent', 'metal', 'white', 'dark'] }])
export const LOOK_AREAS: Area[] = AREAS.filter(a => a.look)
const BY_ID = new Map([...AREAS, OTHER].map(a => [a.id, a]))
export const areaOf = (id: string | null | undefined): Area | undefined => (id ? BY_ID.get(id) : undefined)

export const setId = (set: string): string => `${CHARACTER_NODE_ID}-s-${set}`
export const fieldId = (area: string): string => `${CHARACTER_NODE_ID}-f-${area}`
const FIELD = `${CHARACTER_NODE_ID}-f-`
// The built-in area a field is, if it is one.
export const areaOfField = (field: string | null | undefined): Area | undefined => (field?.startsWith(FIELD) ? BY_ID.get(field.slice(FIELD.length)) : undefined)
export const setName = (set: string): string => SETS.find(s => s.id === set)?.name ?? set
export const areasIn = (set: string): Area[] => AREAS.filter(a => a.set === set)

// ---- an area's part of a look ----
type Loose = Record<string, unknown>
const partsOf = (area: Area, only?: readonly string[] | null): AreaPart[] => (only ? area.parts.filter(p => only.includes(p.id)) : area.parts)

// What a look has in an area (or in some of its parts): the chosen parts, their own colours, the colours, the body's numbers, the pose, the emotion.
export function valueOf(l: CreatorLook, area: Area, only?: readonly string[] | null): LookChange {
  const out: LookChange = {}
  for (const p of partsOf(area, only)) {
    for (const c of p.cats ?? []) (out.parts ??= {})[c] = [...(l.parts[c] ?? [])]
    for (const s of p.slots ?? []) (out.colours ??= {})[s] = l.colours[s] ?? null
    for (const c of p.colour ?? []) for (const id of l.parts[c] ?? []) if (l.partColours?.[id]) (out.partColours ??= {})[id] = l.partColours[id]
    for (const k of p.body ?? []) ((out.body ??= {}) as Loose)[k] = (l.body as unknown as Loose)[k] ?? null
    if (p.pose) out.pose = l.pose
    if (p.emotion) { out.emotion = l.emotion ?? null; out.expression = l.expression }
  }
  return out
}

// A look with an area (or some of its parts) as a change has it.
export function withValue(l: CreatorLook, area: Area, change: LookChange, only?: readonly string[] | null): CreatorLook {
  const out: CreatorLook = { ...l, parts: { ...l.parts }, colours: { ...l.colours }, partColours: { ...l.partColours }, body: { ...l.body } }
  for (const p of partsOf(area, only)) {
    for (const c of p.cats ?? []) if (change.parts && c in change.parts) out.parts[c] = [...(change.parts[c] ?? [])]
    for (const s of p.slots ?? []) {
      if (!change.colours || !(s in change.colours)) continue
      const v = change.colours[s]
      if (v) out.colours[s] = v
      else delete out.colours[s]
    }
    for (const c of p.colour ?? []) {
      for (const id of out.parts[c] ?? []) {
        const v = change.partColours?.[id]
        if (v) out.partColours![id] = v
        else delete out.partColours![id]
      }
    }
    for (const k of p.body ?? []) {
      if (!change.body || !(k in change.body)) continue
      const v = (change.body as Loose)[k]
      if (v === null || v === undefined) delete (out.body as unknown as Loose)[k]
      else (out.body as unknown as Loose)[k] = v
    }
    if (p.pose && change.pose !== undefined) out.pose = change.pose
    if (p.emotion && (change.emotion !== undefined || change.expression !== undefined)) { out.emotion = change.emotion ?? null; out.expression = change.expression ?? out.expression }
  }
  // (A colour kept for a part that is no longer chosen would come back with the part: it goes with it.)
  const chosen = new Set(Object.values(out.parts).flat())
  for (const id of Object.keys(out.partColours ?? {})) if (!chosen.has(id)) delete out.partColours![id]
  return out
}

const canon = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(canon)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Loose).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, canon(x)]))
  return v ?? null
}
export const sameValue = (a: LookChange, b: LookChange): boolean => JSON.stringify(canon(a)) === JSON.stringify(canon(b))
export const sameIn = (a: CreatorLook, b: CreatorLook, area: Area, only?: readonly string[] | null): boolean => sameValue(valueOf(a, area, only), valueOf(b, area, only))

// Whether a look has something in an area to speak of: a category with nothing chosen (no outerwear, no facial hair, no marks) and a calm face have nothing; the body,
// the colours and the stance always have.
export function hasSomething(l: CreatorLook, area: Area): boolean {
  if (!area.look) return false
  if (area.id === 'limbs') return Object.keys(l.body.limbs ?? {}).length > 0
  if (area.id === 'emotion') return !!l.emotion || (l.expression !== '' && l.expression !== 'neutral')
  const cats = area.parts.flatMap(p => p.cats ?? [])
  // (A face's own parts are drawn even with nothing chosen: the library's first. Only what may be left off can be nothing.)
  const optional: CreatorCategory[] = ['hair', 'facialHair', 'marks', 'top', 'bottom', 'dress', 'outer', 'shoes', 'accessory']
  if (cats.length > 0 && cats.every(c => optional.includes(c))) return cats.some(c => (l.parts[c] ?? []).length > 0)
  return true
}

// The parts of an area a plotpoint states: every one unless it says which.
export const statedParts = (area: Area, stated: readonly string[] | null | undefined): string[] => (stated ? area.parts.filter(p => stated.includes(p.id)).map(p => p.id) : area.parts.map(p => p.id))
