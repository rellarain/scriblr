import { describe, expect, it } from 'vitest'
import { RESTING, starterHands } from '../../writer/characters/creator/hand'
import { starterLibrary } from '../../writer/characters/creator/starterSet'
import {
  CURL, DIGITS, HAND_BOX, HAND_VIEWS, REST_ID, copyOfHand, curlOf, dragTip, editorView, jointOf, newHand, posesUsing, setCup, setCurl, setJoint, setSpread, spreadOf, spreadRange, tipOf,
} from './handModel'

// FG5: a hand shape bent in the Designer by a curl and a spread for each digit, by each joint, and by dragging a fingertip on the picture.

const lib = starterLibrary()
const hand = (id: string) => starterHands().find(h => h.id === id)!
const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1])

describe('hand shapes in the Designer (FG5)', () => {
  it('curls a digit as one: every joint by the same share of its full bend, each held within what it can do', () => {
    const open = hand('open'), fist = hand('fist')
    for (const d of DIGITS) expect(curlOf(open, d)).toBeLessThan(0.12)
    for (const d of DIGITS.filter(x => x !== 'thumb')) expect(curlOf(fist, d)).toBeGreaterThan(0.85)
    const half = setCurl(open, 'index', 0.5)
    expect(curlOf(half, 'index')).toBeCloseTo(0.5, 2)
    // What one joint is bent more than another stays.
    expect(half.index.pip - open.index.pip).toBeCloseTo((half.index.mcp - open.index.mcp) * (105 / 90), 0)
    expect(half.middle).toEqual(open.middle)
    expect(half.index.spread).toBe(open.index.spread)
    // It goes no further than its ends, and no joint past what it can do.
    const most = setCurl(fist, 'ring', 5)
    expect(curlOf(most, 'ring')).toBeLessThanOrEqual(CURL.max + 0.01)
    expect(most.ring.mcp).toBeLessThanOrEqual(100)
    expect(most.ring.pip).toBeLessThanOrEqual(120)
    expect(setCurl(open, 'thumb', 0.6).thumb.ip).toBeGreaterThan(open.thumb.ip + 20)
    expect(setCurl(open, 'index', curlOf(open, 'index'))).toBe(open)
  })

  it('spreads a finger from where it lies flat, swings the thumb out, sets one joint and cups the palm', () => {
    const flat = hand('flat')
    expect(spreadOf(setSpread(flat, 'little', 18), 'little')).toBe(18)
    expect(setSpread(flat, 'little', 80).little.spread).toBe(spreadRange('little')[1])
    // (A spread of nothing is left out, as the starter set writes a finger.)
    expect('spread' in setSpread(flat, 'index', 0).index).toBe(false)
    expect(spreadOf(setSpread(flat, 'thumb', 40), 'thumb')).toBe(40)
    expect(setSpread(flat, 'thumb', 40).thumb.out).toBe(40)
    expect(jointOf(setJoint(flat, 'middle', 'pip', 61.26), 'middle', 'pip')).toBe(61.3)
    expect(setJoint(flat, 'thumb', 'twist', 500).thumb.twist).toBe(180)
    expect('twist' in setJoint(hand('fist'), 'thumb', 'twist', 0).thumb).toBe(false)
    expect(setJoint(flat, 'index', 'dip', -50).index.dip).toBe(-10)
    expect(setCup(flat, 0.456).cup).toBe(0.46)
    expect('cup' in setCup(flat, 0)).toBe(false)
    expect(setCup(flat, 3).cup).toBe(1)
  })

  it('bends a digit to follow its fingertip dragged on the picture', () => {
    const open = hand('open')
    for (const view of HAND_VIEWS) {
      const v = editorView(view.turn)
      // Every tip is on the picture.
      for (const d of DIGITS) { const t = tipOf(open, d, v); expect(t[0]).toBeGreaterThan(HAND_BOX.x); expect(t[0]).toBeLessThan(HAND_BOX.w); expect(t[1]).toBeGreaterThan(HAND_BOX.y); expect(t[1]).toBeLessThan(HAND_BOX.h) }
    }
    // From the back, a fingertip dragged toward the palm curls the finger; the others stay.
    const back = editorView(0)
    const tip = tipOf(open, 'index', back), knuckle = [tip[0], tip[1] + 55]
    const curled = dragTip(open, 'index', back, knuckle as [number, number])
    expect(curlOf(curled, 'index')).toBeGreaterThan(curlOf(open, 'index') + 0.25)
    expect(dist(tipOf(curled, 'index', back), knuckle)).toBeLessThan(dist(tip, knuckle) * 0.4)
    expect(curled.middle).toEqual(open.middle)
    expect(curled.thumb).toEqual(open.thumb)
    // Dragged sideways, it spreads.
    const aside = dragTip(open, 'little', back, [tipOf(open, 'little', back)[0] - 12, tipOf(open, 'little', back)[1] + 2])
    expect(Math.abs(spreadOf(aside, 'little') - spreadOf(open, 'little'))).toBeGreaterThan(4)
    // A pointer where the tip already is changes nothing; the thumb follows too.
    expect(dragTip(open, 'ring', back, tipOf(open, 'ring', back))).toBe(open)
    const thumb = tipOf(open, 'thumb', back), to: [number, number] = [thumb[0] - 20, thumb[1] - 14]
    expect(dist(tipOf(dragTip(open, 'thumb', back, to), 'thumb', back), to)).toBeLessThan(dist(thumb, to) * 0.6)
    // From the thumb's side a curl is plain to see: the finger follows there as well.
    const side = editorView(90), from = tipOf(open, 'middle', side), down: [number, number] = [from[0] + 30, from[1] + 40]
    expect(dist(tipOf(dragTip(open, 'middle', side, down), 'middle', side), down)).toBeLessThan(dist(from, down) * 0.5)
  })

  it('makes a new hand shape at rest and a copy, under ids of their own, and knows the poses that use one', () => {
    const fresh = newHand(lib)
    expect(fresh).toMatchObject({ id: 'hand', name: 'New hand shape', thumb: RESTING.thumb, index: RESTING.index })
    expect(newHand({ ...lib, hands: [...lib.hands, fresh] }).id).toBe('hand2')
    expect(copyOfHand(lib, hand('fist'))).toMatchObject({ id: 'fist.copy', name: 'Fist copy', index: hand('fist').index })
    expect(REST_ID).toBe('relaxed')
    // (R2: the emotions' bodies use hand shapes too; these are the stances that do.)
    const stances = (id: string) => posesUsing(lib, id).filter(p => !p.emotion).map(p => p.id)
    expect(stances('flat')).toEqual(['hips'])
    expect(stances('curled')).toEqual(['sitting', 'crossed'])
    expect(stances('spread')).toEqual([])
    expect(posesUsing(lib, 'spread').length).toBeGreaterThan(0)
  })
})
