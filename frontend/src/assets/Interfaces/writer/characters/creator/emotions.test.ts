import { describe, expect, it } from 'vitest'
import type { CharacterLibrary, CreatorLook, CreatorPose } from '../../../../../api/types'
import { areasOf, blendMoves, bodiesOf, bodyAt, emotionOf, faceAt, facesOf, offeredAt, pickIn, posedOf, rangeOf, stancesOf, variationsOf, withEmotion, wordOf } from './emotions'
import { figureOf, skeletonOf, trunkOf } from './figure'
import { mix } from './geometry'
import { defaultLook, partsIn, rollLook } from './look'
import { colourOf, keptInside, layoutOf, renderLook } from './render'
import { MARK } from './starterEmotions'
import { starterLibrary } from './starterSet'

// R2: emotions. Poses and expressions are grouped by emotion, each at a level from 0 to 9 and in a variation from A to Z; a level that is not made is worked
// out between the made ones; a variation lays what it takes in over the look's stance; and the figure can look aside, nod, and raise or drop its shoulders.

const lib = starterLibrary()
const d0 = defaultLook()
const look = (more: Partial<CreatorLook> = {}): CreatorLook => ({ ...d0, ...more })
const pick = (id: string, level: number, variation = 'A') => ({ id, level, variation })
const A = (p: CreatorPose | undefined) => (p?.angles ?? {}) as Record<string, number>

describe('the starter set’s emotions (seed 10)', () => {
  it('has twenty-four emotions, each with three words, its face made at three levels and a body or more', () => {
    expect(lib.emotions).toHaveLength(24)
    expect(lib.emotions.slice(0, 3).map(e => e.name)).toEqual(['Happy', 'Excited', 'Loving'])
    for (const e of lib.emotions) {
      expect(e.words).toHaveLength(3)
      expect(e.words.every(w => w.length > 0)).toBe(true)
      expect(facesOf(lib, e.id, 'A').map(f => f.level)).toEqual([2, 5, 9])
      const bodies = variationsOf(lib, e.id).filter(v => v !== 'A')
      expect(bodies.length).toBeGreaterThanOrEqual(2)
      // Each body is made at the level its gesture begins and at 9.
      for (const v of bodies) { const made = bodiesOf(lib, e.id, v).map(b => b.level); expect(made).toHaveLength(2); expect(made[1]).toBe(9); expect(made[0]).toBeLessThan(9) }
    }
    expect(new Set(lib.poses.map(p => p.id)).size).toBe(lib.poses.length)
    expect(new Set(lib.expressions.map(e => e.id)).size).toBe(lib.expressions.length)
    // The six stances and the plain face are as they were.
    expect(stancesOf(lib).map(p => p.id)).toEqual(['standing', 'sitting', 'walking', 'crossed', 'hips', 'pointing'])
    expect(lib.expressions.filter(e => !e.emotion).map(e => e.id)).toEqual(['neutral'])
  })

  it('names hand shapes and passing marks the library has, and keeps the marks out of the writer’s tiles and the dice', () => {
    const hands = new Set(lib.hands.map(h => h.id)), parts = new Set(lib.parts.map(p => p.id))
    for (const p of lib.poses) for (const h of Object.values(p.hands ?? {})) expect(hands.has(h!.shape)).toBe(true)
    for (const e of lib.expressions) for (const m of e.marks ?? []) expect(parts.has(m)).toBe(true)
    const passing = lib.parts.filter(p => p.passing).map(p => p.id)
    expect(passing).toEqual([MARK.blush, MARK.tears, MARK.sweat])
    expect(partsIn(lib, 'marks').some(p => p.passing)).toBe(false)
    for (let seed = 1; seed < 40; seed += 1) { let n = seed; const rolled = rollLook(lib, d0, () => { n = (n * 9301 + 49297) % 233280; return n / 233280 }); expect((rolled.parts.marks ?? []).some(id => passing.includes(id))).toBe(false) }
  })

  it('draws every emotion at every level and in every variation offered there, on two stances', () => {
    let n = 0
    for (const e of lib.emotions) for (const level of [0, 3, 6, 9]) for (const v of offeredAt(lib, e.id, level)) for (const pose of ['standing', 'sitting']) {
      const d = renderLook(lib, look({ pose, emotion: pick(e.id, level, v) }))
      expect(d.shapes.length).toBeGreaterThan(60)
      for (const s of d.shapes) expect(s.d.includes('NaN')).toBe(false)
      n += 1
    }
    expect(n).toBeGreaterThan(300)
  }, 120000)
})

describe('a level that is not made', () => {
  it('is worked out between the made ones, level 0 a trace and never a calm face', () => {
    const at = (level: number) => faceAt(lib, pick('happy', level)).moves['mouthCorner.R'] ?? faceAt(lib, pick('happy', level)).moves.mouthCorner
    expect(faceAt(lib, pick('happy', 5)).moves.mouthCorner).toEqual([0.035, -0.04])
    // Between 5 and 9: half way at 7.
    expect(at(7)[0]).toBeCloseTo((0.035 + 0.062) / 2, 4)
    // Under the lowest made level (2): a third of it at 0, two thirds at 1.
    expect(at(0)[0]).toBeCloseTo(0.02 / 3, 4)
    expect(at(1)[0]).toBeCloseTo((0.02 * 2) / 3, 4)
    for (const e of lib.emotions) expect(Object.keys(faceAt(lib, pick(e.id, 0)).moves).length).toBeGreaterThan(0)
    // The head's tilt and nod are worked out with it, and the marks come with the nearer level.
    expect(faceAt(lib, pick('shy', 7)).nod).toBeCloseTo(0.035, 4)
    expect(faceAt(lib, pick('sad', 6)).marks).toEqual([])
    expect(faceAt(lib, pick('sad', 8)).marks).toEqual([MARK.tears])
  })

  it('turns both eyes the same way on the page', () => {
    const m = blendMoves({}, { gaze: [0.06, 0.01], browIn: [0.01, -0.02] }, 0.5)
    expect(m['gaze.R']).toEqual([0.03, 0.005])
    expect(m['gaze.L']).toEqual([-0.03, 0.005])
    // (A brow's move is mirrored: the same for both sides.)
    expect(m['browIn.R']).toEqual(m['browIn.L'])
  })

  it('has a body only from its lowest made level to its highest', () => {
    expect(rangeOf(lib, 'shocked', 'A')).toEqual([0, 9])
    expect(rangeOf(lib, 'shocked', 'C')).toEqual([7, 9])
    expect(bodyAt(lib, pick('shocked', 6, 'C'))).toBeNull()
    expect(bodyAt(lib, pick('shocked', 9, 'C'))?.id).toBe('shocked.9C')
    // Scared B: the hands come up from 4 to 9.
    const low = A(bodyAt(lib, pick('scared', 4, 'B'))!), mid = A(bodyAt(lib, pick('scared', 6, 'B'))!), top = A(bodyAt(lib, pick('scared', 9, 'B'))!)
    expect(mid.elbowR).toBeGreaterThan(low.elbowR)
    expect(mid.elbowR).toBeLessThan(top.elbowR)
    expect(variationsOf(lib, 'angry')).toEqual(['A', 'B', 'C', 'D'])
    expect(offeredAt(lib, 'angry', 2)).toEqual(['A'])
    expect(offeredAt(lib, 'angry', 5)).toEqual(['A', 'B', 'C'])
    expect(offeredAt(lib, 'angry', 8)).toEqual(['A', 'B', 'C', 'D'])
    expect(areasOf(lib, 'angry', 'A')).toEqual([])
    expect(areasOf(lib, 'angry', 'B')).toEqual(['arms', 'hands'])
    expect(areasOf(lib, 'angry', 'D')).toEqual(['arms', 'hands', 'legs'])
  })

  it('says the emotion’s word for the level', () => {
    const angry = lib.emotions.find(e => e.id === 'angry')
    expect([0, 2, 3, 6, 7, 9].map(l => wordOf(angry, l))).toEqual(['annoyed', 'annoyed', 'angry', 'angry', 'furious', 'furious'])
    expect(wordOf({ name: 'Wistful', words: ['', '', ''] }, 5)).toBe('wistful')
  })
})

describe('a look’s emotion over its stance', () => {
  it('draws a look with no emotion by its pose and its expression, as they are', () => {
    const p = posedOf(lib, look({ pose: 'hips' }))
    expect(p.pose).toBe(lib.poses.find(x => x.id === 'hips'))
    expect(p).toMatchObject({ moves: {}, nod: 0, marks: [] })
    // An emotion the library does not have is none.
    expect(emotionOf(lib, look({ emotion: pick('wistful', 5) }))).toBeNull()
    expect(renderLook(lib, look({ pose: 'hips', emotion: pick('wistful', 5) })).shapes).toEqual(renderLook(lib, look({ pose: 'hips' })).shapes)
  })

  it('reads an expression of before as the nearest emotion, unless the library still has that expression', () => {
    expect(emotionOf(lib, look({ expression: 'happy' }))).toEqual(pick('happy', 5))
    expect(emotionOf(lib, look({ expression: 'surprised' }))).toEqual(pick('shocked', 5))
    expect(emotionOf(lib, look({ expression: 'thinking' }))).toEqual(pick('pensive', 5))
    expect(emotionOf(lib, look({ expression: 'neutral' }))).toBeNull()
    const own: CharacterLibrary = { ...lib, expressions: [...lib.expressions, { id: 'happy', name: 'My happy', moves: { lipLo: [0, 0.02] } }] }
    expect(emotionOf(own, look({ expression: 'happy' }))).toBeNull()
    expect(posedOf(own, look({ expression: 'happy' })).moves).toEqual({ lipLo: [0, 0.02] })
  })

  it('takes from the emotion what its variation takes in, and from the stance the rest', () => {
    const sitting = lib.poses.find(p => p.id === 'sitting')!
    // The face only: the stance whole.
    const a = posedOf(lib, look({ pose: 'sitting', emotion: pick('shocked', 9, 'A') }))
    expect(A(a.pose)).toEqual(A(sitting))
    expect(Object.keys(a.moves).length).toBeGreaterThan(4)
    // The arms and hands: the legs stay as sitting has them.
    const body = bodyAt(lib, pick('shocked', 9, 'B'))!
    const b = posedOf(lib, look({ pose: 'sitting', emotion: pick('shocked', 9, 'B') })).pose!
    for (const j of ['hipR', 'hipL', 'kneeR', 'kneeL']) expect(A(b)[j]).toBe(A(sitting)[j])
    for (const j of ['shoulderR', 'elbowR', 'wristL']) expect(A(b)[j]).toBe(A(body)[j])
    expect(b.front).toMatchObject({ legR: true, legL: true })
    expect(b.hands?.R?.shape).toBe('spread')
    expect((b.torso as Record<string, number>).raise).toBe(0.3)
    // The legs too: the stance gives nothing but the head.
    const whole = bodyAt(lib, pick('shocked', 9, 'C'))!
    const c = posedOf(lib, look({ pose: 'sitting', emotion: pick('shocked', 9, 'C') })).pose!
    expect(A(c)).toEqual(A(whole))
    expect(c.front?.legR).toBeUndefined()
    // The face's own tilt is added to the head's.
    expect((posedOf(lib, look({ emotion: pick('curious', 9) })).pose?.torso as Record<string, number>).head).toBe(10)
    // Both hands to the mouth: the hands are up at the face.
    const F = figureOf(lib.body), sk = skeletonOf(F, c, trunkOf(F, c))
    expect(sk.R.fingertips[1]).toBeLessThan(F.head.chin)
    expect(sk.L.fingertips[1]).toBeLessThan(F.head.chin)
  })

  it('keeps a pick to what is made: a variation not offered at the level gives way to the face alone', () => {
    expect(pickIn(lib, 'angry', 8, 'D')).toEqual(pick('angry', 8, 'D'))
    expect(pickIn(lib, 'angry', 2, 'D')).toEqual(pick('angry', 2, 'A'))
    expect(pickIn(lib, 'angry', 14, 'B')).toEqual(pick('angry', 9, 'B'))
    const picked = withEmotion(lib, d0, { id: 'angry' })
    expect(picked.emotion).toEqual(pick('angry', 5))
    const higher = withEmotion(lib, withEmotion(lib, picked, { level: 8 }), { variation: 'D' })
    expect(higher.emotion).toEqual(pick('angry', 8, 'D'))
    expect(withEmotion(lib, higher, { level: 1 }).emotion).toEqual(pick('angry', 1, 'A'))
    expect(withEmotion(lib, higher, { id: 'sad' }).emotion).toEqual(pick('sad', 8, 'A'))
    expect(withEmotion(lib, higher, null).emotion).toBeNull()
    expect(withEmotion(lib, d0, { level: 3 })).toBe(d0)
  })
})

describe('what the figure can do for an emotion', () => {
  it('looks aside with the iris kept inside the eye', () => {
    const square: Array<[number, number]> = [[0, 0], [10, 0], [10, 4], [0, 4]]
    const circle = Array.from({ length: 24 }, (_, i): [number, number] => [8 + 3 * Math.cos((i / 24) * Math.PI * 2), 2 + 3 * Math.sin((i / 24) * Math.PI * 2)])
    const kept = keptInside(circle, square, 0)
    expect(kept.length).toBeGreaterThan(8)
    for (const [x, y] of kept) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(10); expect(y).toBeGreaterThanOrEqual(-1e-6); expect(y).toBeLessThanOrEqual(4 + 1e-6) }
    // Every eye's iris, pupil and lights follow the gaze and are kept in the white.
    for (const eye of lib.parts.filter(p => p.category === 'eyes')) {
      const white = eye.shapes.findIndex(s => s.slot === 'white' && s.tone === 'base' && s.points.length >= 10)
      const following = eye.shapes.filter(s => s.clip === white)
      expect(following.length).toBeGreaterThanOrEqual(3)
      for (const s of following) expect(Object.values(s.pins ?? {}).every(p => 'follow' in p && p.follow.gaze === 1)).toBe(true)
    }
    // Looking aside moves the iris and nothing but the eyes; a look with no gaze draws its eyes as it did.
    const aside = renderLook(lib, look({ emotion: pick('suspicious', 9) })), calm = renderLook(lib, look())
    expect(layoutOf(lib, look({ emotion: pick('suspicious', 9) })).gazed).toBe(true)
    expect(layoutOf(lib, look()).gazed).toBe(false)
    expect(aside.shapes.filter(s => s.part.startsWith('hair.')).map(s => s.d)).not.toEqual([])
    expect(aside.shapes.filter(s => s.part.startsWith('eyes.')).map(s => s.d)).not.toEqual(calm.shapes.filter(s => s.part.startsWith('eyes.')).map(s => s.d))
  })

  it('nods: the features move down the head, the head’s own shape and the hair stay', () => {
    const own: CharacterLibrary = { ...lib, expressions: [...lib.expressions, { id: 'down', name: 'Down', moves: {}, nod: 0.04 }, { id: 'up', name: 'Up', moves: {}, nod: -0.04 }] }
    const calm = renderLook(own, look()), down = renderLook(own, look({ expression: 'down' })), up = renderLook(own, look({ expression: 'up' }))
    const of = (d: typeof calm, stem: string) => d.shapes.filter(s => s.part.startsWith(stem)).map(s => s.d)
    for (const stem of ['head.', 'hair.', 'body.']) expect(of(down, stem)).toEqual(of(calm, stem))
    const top = (d: typeof calm, stem: string) => Math.min(...d.shapes.filter(s => s.part.startsWith(stem)).flatMap(s => (s.d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number).filter((_, i) => i % 2 === 1)))
    for (const stem of ['eyes.', 'nose.', 'mouth.', 'brows.']) { expect(top(down, stem)).toBeGreaterThan(top(calm, stem)); expect(top(up, stem)).toBeLessThan(top(calm, stem)) }
    // The ears go the other way, a little.
    expect(top(down, 'ears.')).toBeLessThan(top(calm, 'ears.'))
  })

  it('raises and drops the shoulders, and leaves a pose with no raise as it was', () => {
    const F = figureOf(lib.body), jx = F.shoulder[0] - 100, y = F.shoulder[1]
    const at = (raise: number) => trunkOf(F, { id: 'p', name: 'p', angles: {}, torso: { raise } }).at(jx, y)[1]
    expect(at(1)).toBeLessThan(y - 10)
    expect(at(-1)).toBeGreaterThan(y + 10)
    expect(trunkOf(F, { id: 'p', name: 'p', angles: {} }).moved).toBe(false)
    // The neck's base and the hips do not move with them.
    const T = trunkOf(F, { id: 'p', name: 'p', angles: {}, torso: { raise: 1 } })
    expect(T.at(0, F.neck.base)).toEqual([100, F.neck.base])
    expect(T.at(F.hip[0] - 100, F.hip[1])[1]).toBeCloseTo(F.hip[1], 5)
  })

  it('draws the passing marks an emotion brings, in their own colours, and only then', () => {
    const blushOf = (l: CreatorLook) => renderLook(lib, l).shapes.filter(s => s.part === MARK.blush)
    expect(blushOf(look())).toHaveLength(0)
    expect(blushOf(look({ emotion: pick('shy', 3) }))).toHaveLength(0)
    const blush = blushOf(look({ emotion: pick('shy', 7) }))
    expect(blush).toHaveLength(2)
    expect(blush[0].fill).toBe(mix(colourOf(lib, d0, 'skin'), '#d9534f', 0.2))
    const tears = renderLook(lib, look({ emotion: pick('sad', 9) })).shapes.filter(s => s.part === MARK.tears)
    expect(tears.map(s => s.fill)).toEqual(['#d5ecf6', '#d5ecf6'])
    // An open mouth can cover its teeth: a shocked one shows fewer than a scared one.
    const teeth = (id: string) => { const d = renderLook(lib, look({ emotion: pick(id, 9) })); return d.shapes.filter(s => s.part.startsWith('mouth.')).length }
    expect(teeth('shocked')).toBe(teeth('scared'))
  })
})
