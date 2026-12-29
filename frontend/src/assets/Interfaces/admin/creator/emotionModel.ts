import type { CharacterLibrary, CreatorEmotion, CreatorEmotionArea, CreatorExpression, CreatorPose } from '../../../../api/types'
import { bodiesOf, bodyAt, faceAt, facesOf, rangeOf, variationsOf, VARIATIONS } from '../../writer/characters/creator/emotions'

// Emotions in the Designer (R2), pure. Poses and expressions are grouped by emotion: each emotion is a grid, its variations down and the levels across. A face
// is made on the Expressions tab and a body on the Poses tab; a cell that is not made is worked out between the made ones, and making one starts from what is
// worked out there.

export type EmotionKind = 'poses' | 'expressions'
export type Cell = 'made' | 'between' | 'none'
type Keyed = { id: string; emotion?: string | null; level?: number | null; variation?: string | null }

const has = (library: CharacterLibrary, emotion?: string | null) => !!emotion && (library.emotions ?? []).some(e => e.id === emotion)
// What is not in an emotion: a stance, a plain face (and one whose emotion was taken out).
export const plainOf = <T extends Keyed>(library: CharacterLibrary, list: T[]): T[] => list.filter(e => !has(library, e.emotion))
export const emotionOfEntry = (library: CharacterLibrary, e: Keyed): CreatorEmotion | undefined => (library.emotions ?? []).find(x => x.id === e.emotion)
// What the Designer calls an entry: "Shocked 7 C", or its own name where it is in no emotion.
export function entryTitle(library: CharacterLibrary, e: Keyed & { name: string }): string {
  const emotion = emotionOfEntry(library, e)
  return emotion ? `${emotion.name} ${e.level}${e.variation ?? ''}` : e.name
}
export const entryAt = <T extends Keyed>(list: T[], emotion: string, level: number, variation: string): T | undefined =>
  list.find(e => e.emotion === emotion && e.level === level && e.variation === variation)

// A cell of an emotion's grid, for faces or for bodies: made; worked out (a face once any of its variation is made; a body between its lowest made level
// and its highest); or nothing there.
export function cellOf(library: CharacterLibrary, kind: EmotionKind, emotion: string, variation: string, level: number): Cell {
  if (entryAt<Keyed>(library[kind], emotion, level, variation)) return 'made'
  if (kind === 'expressions') return facesOf(library, emotion, variation).length > 0 ? 'between' : 'none'
  const made = bodiesOf(library, emotion, variation).map(b => b.level)
  return made.length > 0 && level > made[0] && level < made[made.length - 1] ? 'between' : 'none'
}
// The rows of an emotion's grid: its variations, and the next letter free to start one.
export function gridRows(library: CharacterLibrary, emotion: string): string[] {
  const made = variationsOf(library, emotion)
  const next = VARIATIONS.find(v => !made.includes(v))
  return next ? [...made, next] : made
}

const freeId = (ids: string[], stem: string): string => {
  if (!ids.includes(stem)) return stem
  let n = 2
  while (ids.includes(`${stem}-${n}`)) n += 1
  return `${stem}-${n}`
}
// A face made at a cell: what is worked out there (a variation with no face of its own starts from variation A's).
export function makeFace(library: CharacterLibrary, emotion: string, level: number, variation: string): CreatorExpression {
  const f = faceAt(library, { id: emotion, level, variation })
  const name = emotionOfEntry(library, { id: '', emotion })?.name ?? 'Emotion'
  return {
    id: freeId(library.expressions.map(e => e.id), `${emotion}.${level}${variation}`), name: `${name} ${level}${variation === 'A' ? '' : variation}`, moves: f.moves,
    ...(f.tilt ? { tilt: f.tilt } : {}), ...(f.nod ? { nod: f.nod } : {}), ...(f.marks.length ? { marks: f.marks } : {}), emotion, level, variation,
  }
}
// A body made at a cell: what is worked out there; outside its made levels the nearest made one; with none made yet, standing, taking in the arms and hands.
export function makeBody(library: CharacterLibrary, emotion: string, level: number, variation: string): CreatorPose {
  const keys = bodiesOf(library, emotion, variation)
  const near = bodyAt(library, { id: emotion, level, variation }) ?? [...keys].sort((a, b) => Math.abs(a.level - level) - Math.abs(b.level - level))[0]
  const base: CreatorPose = near ? structuredClone(near) : { id: '', name: 'New variation', angles: {}, areas: ['arms', 'hands'] }
  return { ...base, id: freeId(library.poses.map(p => p.id), `${emotion}.${level}${variation}`), emotion, level, variation, areas: base.areas ?? ['arms', 'hands'] }
}
// An entry moved to another emotion, level or variation, or out of every emotion (`null`). A cell another entry has is not taken.
export function moveEntry<T extends Keyed>(list: T[], entry: T, to: { emotion: string; level: number; variation: string } | null): T {
  if (!to) return { ...entry, emotion: null, level: null, variation: null }
  const there = entryAt(list, to.emotion, to.level, to.variation)
  return there && there.id !== entry.id ? entry : { ...entry, ...to }
}
export const taken = (list: Keyed[], entry: Keyed, emotion: string, level: number, variation: string): boolean => {
  const there = entryAt(list, emotion, level, variation)
  return !!there && there.id !== entry.id
}
export function setArea(pose: CreatorPose, area: CreatorEmotionArea, on: boolean): CreatorPose {
  const now = new Set(pose.areas ?? [])
  if (on) now.add(area); else now.delete(area)
  return { ...pose, areas: (['arms', 'hands', 'legs'] as CreatorEmotionArea[]).filter(a => now.has(a)) }
}

// A new emotion, under an id no emotion has.
export function newEmotion(library: CharacterLibrary): CreatorEmotion {
  return { id: freeId((library.emotions ?? []).map(e => e.id), 'emotion'), name: 'New emotion', words: ['', '', ''] }
}
export const setWord = (emotion: CreatorEmotion, at: number, word: string): CreatorEmotion => {
  const words = [0, 1, 2].map(i => emotion.words?.[i] ?? '')
  words[at] = word.slice(0, 40)
  return { ...emotion, words }
}
// How many faces and bodies an emotion has (said before it is taken out: they stay, in no emotion).
export const countIn = (library: CharacterLibrary, emotion: string): number => [...library.poses, ...library.expressions].filter(e => e.emotion === emotion).length
// What a variation's bodies run from and to, as words ("4 to 9"; none for a face alone).
export const rangeText = (library: CharacterLibrary, emotion: string, variation: string): string => {
  const made = bodiesOf(library, emotion, variation)
  const g = made.length > 0 ? rangeOf(library, emotion, variation) : null
  return g ? (g[0] === g[1] ? `at ${g[0]}` : `${g[0]} to ${g[1]}`) : ''
}
