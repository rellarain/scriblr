import { describe, expect, it } from 'vitest'
import { focusOf, levelSizes } from './levelSizes'

describe('focusOf', () => {
  it('maps each console to its level: the Dash, or the open project (the Book and Draft levels are gone, R2)', () => {
    expect(['shelves', 'shelf'].map(c => focusOf(c as never))).toEqual(['dash', 'project'])
  })
})

describe('levelSizes', () => {
  it('makes the focused level Max and the other Mid beside it', () => {
    expect(levelSizes('project')).toEqual({ dash: 'mid', project: 'max' })
  })

  it('at Dash focus shows the project shelves as the Min project level', () => {
    expect(levelSizes('dash')).toEqual({ dash: 'max', project: 'min' })
  })

  it("applies a level's own Min/Mid toggle, but never to the focused level", () => {
    expect(levelSizes('project', { dash: 'min' })).toEqual({ dash: 'min', project: 'max' })
    expect(levelSizes('project', { project: 'min' })).toEqual({ dash: 'mid', project: 'max' })
  })

  it('ignores a Project toggle while the Dash has the focus (the shelves have no Mid)', () => {
    expect(levelSizes('dash', { project: 'mid' }).project).toBe('min')
  })
})
