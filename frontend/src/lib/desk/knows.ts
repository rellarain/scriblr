import type { Awareness, PlotNode, PlotPlacement } from '../../api/types'

// Who knows of a placed plotpoint (the Writer as a desk, D1): two plain switches, the reader knows and the characters know, and which characters, in
// place of the eye's four stages. A placement from before the desk still says it as `awareness`; the backend's upgrade (desk_rules.py) turns it into
// the switches by the same table.

export interface Knows { reader: boolean; characters: boolean }
type Placed = Pick<PlotPlacement, 'awareness' | 'readerKnows' | 'charactersKnow' | 'knownBy'>

const STAGE: Record<Awareness, Knows> = {
  front: { reader: true, characters: true },
  back: { reader: true, characters: false },
  mid: { reader: false, characters: true },
  off: { reader: false, characters: false },
}

// What is said outright is kept over the old stage; nothing said at all is known to everyone.
export function knows(p: Partial<Placed>): Knows {
  const stage = p.awareness ? STAGE[p.awareness] : STAGE.front
  return { reader: p.readerKnows ?? stage.reader, characters: p.charactersKnow ?? stage.characters }
}

// A plotpoint the reader does not know is drawn hollow.
export const hollow = (p: Partial<Placed>): boolean => !knows(p).reader

// The placement with a switch set: said in the desk's words from then on (the old stage is let go), and nobody is named while the characters do not know.
export function setKnows<P extends Placed>(p: P, to: Partial<Knows>): P {
  const next = { ...knows(p), ...to }
  return { ...p, awareness: null, readerKnows: next.reader, charactersKnow: next.characters, knownBy: next.characters ? p.knownBy ?? [] : [] }
}

// Whether a character knows: the characters must, and where some are picked, this one among them. With nobody picked it is everyone named in the scene
// (`named`: the characters named there; left out, nobody in particular).
export function knownTo(p: Partial<Placed>, characterId: string, named?: readonly string[]): boolean {
  if (!knows(p).characters) return false
  const picked = p.knownBy ?? []
  return picked.length ? picked.includes(characterId) : !!named?.includes(characterId)
}

export interface Learned { pointId: string; chapterId: string; targetId: string }

// What a character knows by each chapter: every plotpoint they come to know, at the first chapter they do, in the order of the chapters.
// `chapterOf` says the chapter a placement's target is in; `namedIn` the characters named in a target's text.
export function whatTheyKnow(
  characterId: string,
  points: Array<Pick<PlotNode, 'id' | 'placements'>>,
  chapterIds: readonly string[],
  chapterOf: (targetId: string) => string | null,
  namedIn?: (targetId: string) => readonly string[],
): Learned[] {
  const at = new Map(chapterIds.map((id, i) => [id, i]))
  const out: Learned[] = []
  for (const point of points) {
    let first: Learned | null = null
    for (const placed of point.placements ?? []) {
      const chapterId = chapterOf(placed.targetId)
      if (!chapterId || !at.has(chapterId) || !knownTo(placed, characterId, namedIn?.(placed.targetId))) continue
      if (!first || (at.get(chapterId) as number) < (at.get(first.chapterId) as number)) first = { pointId: point.id, chapterId, targetId: placed.targetId }
    }
    if (first) out.push(first)
  }
  // A stable sort: plotpoints learned in the same chapter stay in the plot's order.
  return out.sort((a, b) => (at.get(a.chapterId) as number) - (at.get(b.chapterId) as number))
}
