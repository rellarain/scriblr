import type { CharacterLibrary, CreatorExpression } from '../../../../api/types'
import { landmarkName } from './drawModel'

// Expressions in the Designer (C5b), pure. An expression keeps how far each face landmark moves, in the head's frame (across away from the middle, and down): one
// move for both sides (mirrored), or one for a side ("browIn.R", the right as the picture shows it). The eyes, brows and mouths follow their landmarks by their pins.

export type FaceSide = 'R' | 'L'
// The landmarks an expression moves, in the order the panel lists them; those on the middle line move up and down only.
export const FACE_LANDMARKS = ['browIn', 'browOut', 'lidUp', 'lidShut', 'lidLo', 'lidLoShut', 'mouthCorner', 'lipUp', 'lipLo'] as const
export const CENTRE = new Set(['lipUp', 'lipLo', 'noseTip'])
export const MOVE_MAX = 0.15

const r4 = (n: number) => Math.round(n * 10000) / 10000
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

export function moveAt(ex: CreatorExpression, id: string, side: FaceSide): [number, number] {
  return ex.moves[`${id}.${side}`] ?? ex.moves[id] ?? [0, 0]
}

// A landmark moved (to `move`): with the mirror, both sides alike; else the side given, the other keeping its own move.
export function setMove(ex: CreatorExpression, id: string, side: FaceSide, move: [number, number], mirror: boolean): CreatorExpression {
  const m: [number, number] = [CENTRE.has(id) ? 0 : r4(clamp(move[0], -MOVE_MAX, MOVE_MAX)), r4(clamp(move[1], -MOVE_MAX, MOVE_MAX))]
  const moves = { ...ex.moves }
  const zero = m[0] === 0 && m[1] === 0
  if (mirror || CENTRE.has(id)) {
    delete moves[`${id}.R`]
    delete moves[`${id}.L`]
    if (zero) delete moves[id]
    else moves[id] = m
  } else {
    const other: FaceSide = side === 'R' ? 'L' : 'R'
    // The other side keeps the move it shows now.
    if (moves[id] && !moves[`${id}.${other}`]) moves[`${id}.${other}`] = moves[id]
    delete moves[id]
    if (zero) delete moves[`${id}.${side}`]
    else moves[`${id}.${side}`] = m
    if (moves[`${id}.${other}`] && moves[`${id}.${other}`][0] === 0 && moves[`${id}.${other}`][1] === 0) delete moves[`${id}.${other}`]
  }
  return { ...ex, moves }
}

// What an expression moves, in words, as hundredths of the head's height: "Inner brows: down 3" (both alike), "Mouth corner, the left: up 1, in 2".
export function movesList(ex: CreatorExpression): Array<{ key: string; name: string; text: string }> {
  const words = (m: [number, number]) => {
    const out: string[] = []
    const v = Math.round(m[1] * 100), u = Math.round(m[0] * 100)
    if (v) out.push(`${v > 0 ? 'down' : 'up'} ${Math.abs(v)}`)
    if (u) out.push(`${u > 0 ? 'out' : 'in'} ${Math.abs(u)}`)
    return out.join(', ') || 'a little'
  }
  const order = (key: string) => FACE_LANDMARKS.indexOf(key.split('.')[0] as typeof FACE_LANDMARKS[number])
  return Object.keys(ex.moves).sort((a, b) => order(a) - order(b) || a.localeCompare(b)).map(key => {
    const [id, side] = key.split('.')
    const name = side ? `${landmarkName(id)}, the ${side === 'R' ? 'right' : 'left'}` : CENTRE.has(id) ? landmarkName(id) : `${landmarkName(id)}, both`
    return { key, name, text: words(ex.moves[key]) }
  })
}

function freeId(library: CharacterLibrary, stem: string): string {
  const ids = new Set(library.expressions.map(e => e.id))
  if (!ids.has(stem)) return stem
  let n = 2
  while (ids.has(`${stem}${n}`)) n += 1
  return `${stem}${n}`
}
export const newExpression = (library: CharacterLibrary): CreatorExpression => ({ id: freeId(library, 'expression'), name: 'New expression', moves: {} })
export const copyOfExpression = (library: CharacterLibrary, ex: CreatorExpression): CreatorExpression => ({ ...structuredClone(ex), id: freeId(library, `${ex.id}.copy`), name: `${ex.name} copy`.slice(0, 60) })
export const neutralAgain = (ex: CreatorExpression): CreatorExpression => ({ ...ex, moves: {} })
