import { describe, expect, it } from 'vitest'
import type { CreatorExpression } from '../../../../api/types'
import { starterLibrary } from '../../writer/characters/creator/starterSet'
import { copyOfExpression, moveAt, movesList, neutralAgain, newExpression, setMove } from './expressionModel'

const ex = (moves: CreatorExpression['moves'] = {}): CreatorExpression => ({ id: 'e', name: 'E', moves })

describe('expressions in the Designer (C5b)', () => {
  it('moves a landmark on both sides alike, or on one side keeping the other as it shows', () => {
    let e = setMove(ex(), 'browIn', 'R', [0.01, 0.03], true)
    expect(e.moves).toEqual({ browIn: [0.01, 0.03] })
    expect(moveAt(e, 'browIn', 'L')).toEqual([0.01, 0.03])
    e = setMove(e, 'browIn', 'L', [0, -0.02], false)
    expect(e.moves).toEqual({ 'browIn.R': [0.01, 0.03], 'browIn.L': [0, -0.02] })
    // Back to both alike, and nothing at all when it is back where it was.
    expect(setMove(e, 'browIn', 'R', [0, 0], true).moves).toEqual({})
    // A landmark on the middle line moves up and down only; a move is held within a reach.
    expect(setMove(ex(), 'lipLo', 'R', [0.05, 0.4], false).moves).toEqual({ lipLo: [0, 0.15] })
  })

  it('says what an expression moves, in hundredths of the head', () => {
    const e = ex({ browIn: [-0.012, 0.028], 'mouthCorner.L': [-0.01, 0.002], lipUp: [0, -0.014] })
    expect(movesList(e).map(m => `${m.name}: ${m.text}`)).toEqual(['Inner brow, both: down 3, in 1', 'Mouth corner, the left: in 1', 'Upper lip: up 1'])
    expect(movesList(ex())).toEqual([])
    expect(neutralAgain(e).moves).toEqual({})
  })

  it('makes a new expression and a copy under free ids', () => {
    const lib = starterLibrary()
    expect(newExpression(lib)).toMatchObject({ id: 'expression', name: 'New expression', moves: {} })
    // (R2) A copy of an emotion's face is a plain face: its place in the emotion is its original's.
    const sad = lib.expressions.find(x => x.id === 'sad.5A') as CreatorExpression
    expect(copyOfExpression(lib, sad)).toMatchObject({ id: 'sad.5A.copy', name: 'Sad 5 copy', moves: sad.moves, emotion: null, level: null, variation: null })
  })
})
