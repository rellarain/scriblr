import { describe, expect, it } from 'vitest'
import { DRAFT_MIN, NARROW_UNDER, SIDE_MIN, deskFrame, dragSide, isNarrow, type DeskIn } from './deskFrame'

const desk = (over: Partial<DeskIn> = {}) => deskFrame({ width: 1308, height: 800, lw: 292, rw: 332, wide: { left: null, right: null }, fold: false, drawer: null, ...over })
const xw = (b: { x: number; w: number }) => [b.x, b.w]

describe('where the desk’s three sections are', () => {
  it('puts a side on each hand and the Draft between, as the boards have it', () => {
    const f = desk()
    expect([f.narrow, f.folded]).toEqual([false, false])
    expect(f.left).toMatchObject({ state: 'open', box: { x: 4, y: 4, w: 292, h: 792 }, strip: null, inner: 292 })
    expect(f.right).toMatchObject({ state: 'open', box: { x: 972, y: 4, w: 332, h: 792 }, strip: null, inner: 332 })
    expect(f.draft).toEqual({ x: 300, y: 4, w: 668, h: 792 })
    expect(xw(f.dividers.left!)).toEqual([296, 4])
    expect(xw(f.dividers.right!)).toEqual([968, 4])
  })

  it('takes the sides in, the wider by more, to leave the Draft its room', () => {
    const f = desk({ width: 1042 })
    expect([f.lw, f.rw]).toEqual([264, 282])
    expect(f.draft.w).toBe(DRAFT_MIN)
    const least = desk({ width: NARROW_UNDER })
    expect([least.lw, least.rw, least.draft.w, least.folded]).toEqual([SIDE_MIN, SIDE_MIN, DRAFT_MIN, false])
    // A width kept from a wider window, or a wild one, is brought within its limits.
    expect(desk({ lw: 20, rw: 9000 }).lw).toBe(SIDE_MIN)
    expect(desk({ lw: 20, rw: 9000 }).rw).toBe(520)
  })

  it('widens a side over the Draft, which stays where it is', () => {
    const full = desk({ wide: { left: 'full', right: null } })
    expect(full.left).toMatchObject({ state: 'wide', box: { x: 4, w: 964 }, inner: 964 })
    expect(full.draft).toEqual(desk().draft)
    expect(full.right.box).toEqual(desk().right.box)
    expect(full.dividers).toEqual({ left: null, right: null })

    expect(xw(desk({ wide: { left: 640, right: null } }).left.box)).toEqual([4, 640])
    expect(xw(desk({ wide: { left: null, right: 760 } }).right.box)).toEqual([544, 760])
    // Never narrower than its own column, never past the other side.
    expect(desk({ wide: { left: 100, right: null } }).left.box.w).toBe(292)
    expect(xw(desk({ wide: { left: null, right: 5000 } }).right.box)).toEqual([300, 1004])
  })

  it('shares the room between two widened sides', () => {
    const both = desk({ wide: { left: 'full', right: 'full' } })
    expect(xw(both.left.box)).toEqual([4, 648])
    expect(xw(both.right.box)).toEqual([656, 648])
    const fits = desk({ wide: { left: 640, right: 400 } })
    expect([fits.left.box.w, fits.right.box.w]).toEqual([640, 400])
    const tight = desk({ wide: { left: 900, right: 760 } })
    expect([tight.left.box.w, tight.right.box.w]).toEqual([703, 593])
    expect(tight.left.box.x + tight.left.box.w + 4).toBe(tight.right.box.x)
  })

  it('folds the sides to their strips in a window too narrow for three', () => {
    expect([isNarrow(NARROW_UNDER - 1), isNarrow(NARROW_UNDER)]).toEqual([true, false])
    const f = desk({ width: 892 })
    expect([f.narrow, f.folded]).toEqual([true, true])
    expect(xw(f.draft)).toEqual([40, 812])
    expect(f.left).toMatchObject({ state: 'strip', strip: { x: 4, w: 32 }, box: { x: 40, w: 0 }, inner: 292 })
    expect(f.right).toMatchObject({ state: 'strip', strip: { x: 856, w: 32 }, box: { x: 852, w: 0 }, inner: 332 })
    expect(f.dividers).toEqual({ left: null, right: null })
  })

  it('slides a folded side back over the Draft as a drawer', () => {
    const right = desk({ width: 892, drawer: 'right' })
    expect(right.right).toMatchObject({ state: 'drawer', box: { x: 520, w: 332 }, inner: 332 })
    expect(right.left.state).toBe('strip')
    expect(xw(right.draft)).toEqual([40, 812])
    const left = desk({ width: 892, drawer: 'left' })
    expect(left.left).toMatchObject({ state: 'drawer', box: { x: 40, w: 292 } })
    // Widened, a drawer has the Draft's whole room; and it is never wider than that.
    expect(desk({ width: 892, drawer: 'left', wide: { left: 'full', right: null } }).left.box.w).toBe(812)
    expect(desk({ width: 360, drawer: 'left' }).left.box.w).toBe(280)
  })

  it('folds for only the page whatever the width, and a drawer is only of a folded desk', () => {
    const f = desk({ fold: true })
    expect([f.narrow, f.folded]).toEqual([false, true])
    expect(xw(f.draft)).toEqual([40, 1228])
    expect([desk({ drawer: 'left' }).left.state, desk({ drawer: 'left' }).left.box.w]).toEqual(['open', 292])
  })

  it('drags a side’s inner edge within what it may be', () => {
    const f = desk()
    expect(f.range).toEqual({ left: { min: 240, max: 480 }, right: { min: 240, max: 520 } })
    expect(dragSide(f, 'left', 50)).toBe(342)
    expect(dragSide(f, 'left', 300)).toBe(480)
    expect(dragSide(f, 'left', -300)).toBe(240)
    // The right side's inner edge is its left: dragged left, it is wider.
    expect(dragSide(f, 'right', -50)).toBe(382)
    expect(dragSide(f, 'right', 500)).toBe(240)
  })
})
