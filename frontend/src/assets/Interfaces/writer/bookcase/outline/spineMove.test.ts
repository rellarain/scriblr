import { describe, expect, it } from 'vitest'
import type { OutlineNode } from '../../../../../api/types'
import type { ShelfGroup } from '../../outlineTree'
import { spineStep } from './spineMove'

const n = (id: string) => ({ id } as OutlineNode)
const groups: ShelfGroup[] = [{ series: n('s1'), books: [n('a'), n('b')] }, { series: null, books: [n('x'), n('y')] }, { series: n('s2'), books: [] }]

describe('a book moved along the shelf by the keys', () => {
  it('goes one place, within its series or out of it', () => {
    expect(spineStep(groups, 'a', 1)).toEqual({ parentId: 's1', beforeId: null })
    expect(spineStep(groups, 'b', -1)).toEqual({ parentId: 's1', beforeId: 'a' })
    expect(spineStep(groups, 'b', 1)).toEqual({ parentId: null, beforeId: 'x' })
    expect(spineStep(groups, 'x', 1)).toEqual({ parentId: null, beforeId: 's2' })
    expect(spineStep(groups, 'x', -1)).toEqual({ parentId: 's1', beforeId: null })
    expect(spineStep(groups, 'y', 1)).toEqual({ parentId: 's2', beforeId: null })
    expect(spineStep(groups, 'a', -1)).toEqual({ parentId: null, beforeId: 's1' })
    expect(spineStep([{ series: null, books: [n('x')] }], 'x', 1)).toBeNull()
  })
})
