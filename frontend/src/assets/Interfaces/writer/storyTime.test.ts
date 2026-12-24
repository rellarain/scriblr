import { afterEach, describe, expect, it } from 'vitest'
import type { CharacterState, OutlineNode } from '../../../api/types'
import { stateAt, statesInOrder, storyPoints } from './characters/story'
import { holderAt } from './items/itemModel'
import { placeAt } from './maps/mapHistory'
import { atOrBefore, inTimeOrder, isMomentKey, lastAt, momentKey, momentOf, momentOfKey, pointIdOf, pointName, pointSpot, setStorySystems, spotOf, whenAt, whenPatch } from './storyTime'
import { standardSystem } from './timeSystem'

// Things in time (ST10): a scene, a chapter or a moment; by time where both have one, else by the story's order.

const day = (y: number, m: number, d: number) => ({ system: 'standard', values: { year: y, month: m, day: d } })
let order = 0
const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, extra: Partial<OutlineNode> = {}) =>
  ({ id, kind, parentId, order: order++, title: id, synopsis: '', draftRef: null, ...extra } as OutlineNode)

// c1 (1884: s1 in October, s2 undated), c2 (s3 in 1880, a flashback), c3 (nothing dated).
const outline = [
  node('b', 'book', null), node('c1', 'chapter', 'b'), node('s1', 'scene', 'c1', { time: day(1884, 9, 12) }), node('s2', 'scene', 'c1'),
  node('c2', 'chapter', 'b'), node('s3', 'scene', 'c2', { time: day(1880, 0, 1) }), node('c3', 'chapter', 'b'), node('s4', 'scene', 'c3'),
]
const points = storyPoints(outline)
const state = (id: string, extra: Partial<CharacterState>): CharacterState => ({ id, at: '', storyTime: '', mood: id, goal: '', where: '', note: '', inventory: [], ...extra })

afterEach(() => setStorySystems([]))

describe('moment keys and points', () => {
  it('writes a moment as a key and reads it back, and makes and reads a thing\'s point', () => {
    const key = momentKey({ system: 'standard', values: { day: 12, year: 1884, month: 9 } })
    expect(isMomentKey(key) && !isMomentKey('s1')).toBe(true)
    expect(momentOfKey(key)).toEqual(day(1884, 9, 12))
    expect(whenAt(key)).toEqual({ at: '', time: day(1884, 9, 12) })
    expect(whenAt('s1')).toEqual({ at: 's1' })
    expect(whenPatch('s1')).toEqual({ at: 's1' })
    expect('time' in whenPatch('s1')).toBe(true)
    expect(pointIdOf({ at: '', time: day(1884, 9, 12) })).toBe(key)
    expect(pointIdOf({ at: 's2' })).toBe('s2')
  })

  it('gives a chapter its scenes\' times and a thing its own or its point\'s moment', () => {
    setStorySystems([standardSystem()])
    expect(points.find(p => p.id === 'c1')!.moments).toEqual([day(1884, 9, 12)])
    expect(momentOf(points, { at: 'c2' })).toEqual(day(1880, 0, 1))
    expect(momentOf(points, { at: 's2' })).toBeNull()
    expect(pointName(points, momentKey(day(1884, 9, 12)))).toBe('Sunday, October 12, 1884')
  })
})

describe('putting things in order', () => {
  it('works in the story\'s order with no calendars, as before', () => {
    const states = [state('late', { at: 's4' }), state('early', { at: 's1' })]
    expect(statesInOrder(states, points).map(s => s.id)).toEqual(['early', 'late'])
    expect(stateAt(states, points, 's3')!.id).toBe('early')
  })

  it('goes by time where both have one: a flashback scene comes before the chapter read first', () => {
    setStorySystems([standardSystem()])
    const states = [state('in1884', { at: 's1' }), state('in1880', { at: 's3' })]
    expect(statesInOrder(states, points).map(s => s.id)).toEqual(['in1880', 'in1884'])
    // At the flashback (1880) the 1884 state is not true yet.
    expect(stateAt(states, points, 's3')!.id).toBe('in1880')
    expect(stateAt(states, points, 's1')!.id).toBe('in1884')
  })

  it('takes a thing at a moment of its own, and asked at a moment leaves out what has no time', () => {
    setStorySystems([standardSystem()])
    const states = [state('undated', { at: 's2' }), state('moment', { time: day(1882, 5, 1) })]
    const at1883 = momentKey(day(1883, 0, 1))
    expect(stateAt(states, points, at1883)!.id).toBe('moment')
    expect(lastAt(points, states, s => s, momentKey(day(1881, 0, 1)))).toBeNull()
    // Asked at s4 (undated), the undated state at s2 goes by the story; the one at a moment cannot be told apart from it and is left out.
    expect(stateAt(states, points, 's4')!.id).toBe('undated')
    expect(atOrBefore(spotOf(points, { at: 's2' }), pointSpot(points, at1883))).toBeNull()
    // Shown in a list, the undated one takes the time of the last dated scene before it (1884), after the moment in 1882.
    expect(inTimeOrder(points, states, s => s).map(s => s.id)).toEqual(['moment', 'undated'])
  })

  it('moves a map\'s places and an item\'s holders by the same rules', () => {
    setStorySystems([standardSystem()])
    const shape = { id: 'mill', points: [], history: [{ id: 'x', at: '', time: day(1882, 0, 1), state: 'gone' as const, note: '', points: [] }] }
    expect(placeAt(shape as never, points, momentKey(day(1881, 0, 1))).state).toBe('standing')
    expect(placeAt(shape as never, points, 's1').state).toBe('absent')
    expect(placeAt(shape as never, points, 's2').state).toBe('standing')
    const item = { id: 'i', holdings: [{ id: 'h1', holders: ['char:a'], at: '', note: '', amount: null }, { id: 'h2', holders: ['char:b'], at: '', time: day(1883, 0, 1), note: '', amount: null }] }
    expect(holderAt(item as never, points, 's3')!.id).toBe('h1')
    expect(holderAt(item as never, points, 's1')!.id).toBe('h2')
    expect(holderAt(item as never, points, null)!.id).toBe('h2')
  })
})
