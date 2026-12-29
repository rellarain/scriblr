import { describe, expect, it } from 'vitest'
import type { CharacterLibrary, CreatorExpression, CreatorPose } from '../../../../api/types'
import { faceAt } from '../../writer/characters/creator/emotions'
import { starterLibrary } from '../../writer/characters/creator/starterSet'
import { applyLayer, EMPTY_LAYER, statusIn, withEntry, withoutEntry } from './editorModel'
import { cellOf, countIn, entryAt, entryTitle, gridRows, makeBody, makeFace, moveEntry, newEmotion, plainOf, rangeText, setArea, setWord, taken } from './emotionModel'
import { moveAt, setHead, setMark, setMove } from './expressionModel'

// R2: emotions in the Designer. An emotion is a grid: its variations down, the levels across; a face or a body is made at a cell, starting from what is
// worked out there.

const lib = starterLibrary()

describe('an emotion’s grid in the Designer (R2)', () => {
  it('knows what is made, what is worked out and what is not there, for faces and for bodies', () => {
    expect([0, 2, 4, 5, 9].map(l => cellOf(lib, 'expressions', 'shocked', 'A', l))).toEqual(['between', 'made', 'between', 'made', 'made'])
    // A variation with no face of its own has variation A's: nothing is made on its row.
    expect(cellOf(lib, 'expressions', 'shocked', 'B', 5)).toBe('none')
    // A body is there from its lowest made level to its highest.
    expect([3, 4, 6, 9].map(l => cellOf(lib, 'poses', 'shocked', 'B', l))).toEqual(['none', 'made', 'between', 'made'])
    expect([6, 7, 8, 9].map(l => cellOf(lib, 'poses', 'shocked', 'C', l))).toEqual(['none', 'made', 'between', 'made'])
    // Its rows: its variations and the next letter free.
    expect(gridRows(lib, 'shocked')).toEqual(['A', 'B', 'C', 'D'])
    expect(gridRows(lib, 'angry')).toEqual(['A', 'B', 'C', 'D', 'E'])
    expect(rangeText(lib, 'shocked', 'C')).toBe('7 to 9')
    expect(rangeText(lib, 'shocked', 'A')).toBe('')
    expect(entryTitle(lib, entryAt(lib.poses, 'shocked', 9, 'C')!)).toBe('Shocked 9C')
    expect(entryTitle(lib, lib.poses[0])).toBe('Standing')
    expect(plainOf(lib, lib.poses).map(p => p.id)).toEqual(['standing', 'sitting', 'walking', 'crossed', 'hips', 'pointing'])
    expect(plainOf(lib, lib.expressions).map(e => e.id)).toEqual(['neutral'])
  })

  it('makes a face where one is worked out, starting from it, and a body from the nearest made', () => {
    const face = makeFace(lib, 'shocked', 7, 'A')
    expect(face).toMatchObject({ id: 'shocked.7A', name: 'Shocked 7', emotion: 'shocked', level: 7, variation: 'A' })
    expect(face.moves).toEqual(faceAt(lib, { id: 'shocked', level: 7, variation: 'A' }).moves)
    // A face of its own for a variation that had variation A's starts from A's.
    expect(makeFace(lib, 'shocked', 9, 'C')).toMatchObject({ id: 'shocked.9C', name: 'Shocked 9C', moves: entryAt(lib.expressions, 'shocked', 9, 'A')!.moves })
    // An id that is taken is not given again.
    expect(makeFace(lib, 'shocked', 9, 'A').id).toBe('shocked.9A-2')
    const body = makeBody(lib, 'shocked', 8, 'C')
    expect(body).toMatchObject({ id: 'shocked.8C', emotion: 'shocked', level: 8, variation: 'C', areas: ['arms', 'hands', 'legs'] })
    // Outside its made levels: a copy of the nearest; a new variation: standing, taking in the arms and hands.
    expect(makeBody(lib, 'shocked', 5, 'C').angles).toEqual(entryAt(lib.poses, 'shocked', 7, 'C')!.angles)
    expect(makeBody(lib, 'shocked', 6, 'D')).toMatchObject({ id: 'shocked.6D', angles: {}, areas: ['arms', 'hands'] })
    // Made, it is part of the grid.
    const next: CharacterLibrary = { ...lib, poses: [...lib.poses, body] }
    expect(cellOf(next, 'poses', 'shocked', 'C', 8)).toBe('made')
  })

  it('moves an entry to another cell or out of every emotion, but not onto one that is taken', () => {
    const face = entryAt(lib.expressions, 'shocked', 5, 'A') as CreatorExpression
    expect(moveEntry(lib.expressions, face, { emotion: 'shocked', level: 6, variation: 'A' })).toMatchObject({ id: 'shocked.5A', level: 6 })
    expect(taken(lib.expressions, face, 'shocked', 9, 'A')).toBe(true)
    expect(taken(lib.expressions, face, 'shocked', 5, 'A')).toBe(false)
    expect(moveEntry(lib.expressions, face, { emotion: 'shocked', level: 9, variation: 'A' })).toBe(face)
    expect(moveEntry(lib.expressions, face, null)).toMatchObject({ emotion: null, level: null, variation: null })
    const body = entryAt(lib.poses, 'shocked', 9, 'C') as CreatorPose
    expect(setArea(body, 'legs', false).areas).toEqual(['arms', 'hands'])
    expect(setArea(setArea(body, 'legs', false), 'legs', true).areas).toEqual(['arms', 'hands', 'legs'])
  })

  it('adds an emotion, gives it its words, and keeps its faces and bodies when it is taken out', () => {
    const e = newEmotion(lib)
    expect(e).toEqual({ id: 'emotion', name: 'New emotion', words: ['', '', ''] })
    expect(setWord(e, 2, 'beside themself').words).toEqual(['', '', 'beside themself'])
    const draft = withEntry('emotions', EMPTY_LAYER, lib, e)
    expect(statusIn('emotions', draft, lib, 'emotion')).toBe('new')
    expect(applyLayer(lib, draft).emotions).toHaveLength(25)
    expect(newEmotion(applyLayer(lib, draft)).id).toBe('emotion-2')
    // Taken out: its faces and bodies stay, in no emotion (the plain ones' list has them).
    const gone = applyLayer(lib, withoutEntry('emotions', EMPTY_LAYER, lib, 'bored'))
    expect(gone.emotions.some(x => x.id === 'bored')).toBe(false)
    expect(countIn(lib, 'bored')).toBe(7)
    expect(plainOf(gone, gone.poses).filter(p => p.emotion === 'bored')).toHaveLength(4)
    expect(entryTitle(gone, entryAt(gone.poses, 'bored', 9, 'B')!)).toBe('The head on a fist')
    // A library or a layer from before has no emotions: it reads as none.
    const before = { ...lib } as Partial<CharacterLibrary>
    delete before.emotions
    expect(statusIn('emotions', EMPTY_LAYER, before as CharacterLibrary, 'happy')).toBe('published')
    expect(applyLayer(before as CharacterLibrary, EMPTY_LAYER).emotions).toEqual([])
  })
})

describe('what a face has beside its landmarks (R2)', () => {
  it('turns both eyes the same way when the gaze is moved with the mirror on', () => {
    const ex: CreatorExpression = { id: 'x', name: 'X', moves: {} }
    // Dragged on the right eye: both look to the picture's right.
    const right = setMove(ex, 'gaze', 'R', [0.04, 0.01], true)
    expect(right.moves).toEqual({ gaze: [0.04, 0.01] })
    expect(moveAt(right, 'gaze', 'R')).toEqual([0.04, 0.01])
    expect(moveAt(right, 'gaze', 'L')).toEqual([-0.04, 0.01])
    // Dragged on the left eye away from the middle: both look to the picture's left.
    expect(setMove(ex, 'gaze', 'L', [0.04, 0], true).moves).toEqual({ gaze: [-0.04, 0] })
    // One eye alone: the other keeps what it showed.
    const one = setMove(right, 'gaze', 'R', [0, 0], false)
    expect(one.moves).toEqual({ 'gaze.L': [-0.04, 0.01] })
    // The teeth move up and down only.
    expect(setMove(ex, 'teeth', 'R', [0.05, -0.02], true).moves).toEqual({ teeth: [0, -0.02] })
  })

  it('has the head’s own tilt and nod within their reach, and the marks it brings', () => {
    const ex: CreatorExpression = { id: 'x', name: 'X', moves: {} }
    expect(setHead(ex, { tilt: 7.26 })).toMatchObject({ tilt: 7.3 })
    expect(setHead(ex, { tilt: 90 }).tilt).toBe(20)
    expect(setHead(ex, { nod: -0.2 }).nod).toBe(-0.06)
    expect(setHead({ ...ex, tilt: 5 }, { tilt: 0 }).tilt).toBeNull()
    expect(setMark(setMark(ex, 'marks.blush', true), 'marks.tears', true).marks).toEqual(['marks.blush', 'marks.tears'])
    expect(setMark({ ...ex, marks: ['marks.blush'] }, 'marks.blush', false).marks).toEqual([])
  })
})
