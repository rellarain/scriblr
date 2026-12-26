import { describe, expect, it } from 'vitest'
import { CASE_W, CONSOLE_W, EDGE, MIN_SHELVES, RAIL, RAIL_EDGE, bookcaseFrame, moveShelf, shelfOrder, shelfPlace, type FrameIn } from './frame'

const base: FrameIn = { width: 1440, height: 860, order: ['a', 'b', 'c'], open: null, shelvesW: 396, hideCase: false, console: false }
const right = (b: { x: number; w: number }) => b.x + b.w

describe('the bookcase\u2019s frame', () => {
  it('stacks the shelves before the rail, the Schedule taking the rest', () => {
    const f = bookcaseFrame(base)
    expect(f.rail.x).toBe(1440 - EDGE - RAIL)
    expect(right(f.shelves.a)).toBe(f.rail.x - EDGE)
    expect(f.schedule.w).toBe(f.shelves.a.x - 8 - EDGE)
    expect([f.shelves.a.y, f.shelves.b.y - f.shelves.a.y]).toEqual([EDGE, f.shelves.a.h + 8])
    expect(f.newRow.y).toBe(f.shelves.c.y + f.shelves.c.h + 8)
    expect(f.stackH).toBeLessThanOrEqual(860)
  })

  it('gives the open shelf everything between the Schedule and the rail', () => {
    const f = bookcaseFrame({ ...base, open: 'b' })
    expect(f.shelves.b).toEqual({ x: EDGE + CASE_W + EDGE, y: EDGE, w: 1440 - 3 * EDGE - RAIL - CASE_W - EDGE, h: 848 })
    expect(f.scheduleHidden).toBe(false)
    expect(bookcaseFrame({ ...base, open: 'b', hideCase: true }).shelves.b.x).toBe(EDGE)
  })

  it('makes the rail a thin edge in a sitting, the open shelf taking its room', () => {
    const usual = bookcaseFrame({ ...base, open: 'b', hideCase: true }), sitting = bookcaseFrame({ ...base, open: 'b', hideCase: true, edge: true })
    expect([sitting.rail.w, right(sitting.rail)]).toEqual([RAIL_EDGE, 1440 - EDGE])
    expect(sitting.shelves.b.w - usual.shelves.b.w).toBe(RAIL - RAIL_EDGE)
  })

  it('puts a console between the shelves and the rail, open or not', () => {
    for (const open of [null, 'b']) {
      const f = bookcaseFrame({ ...base, open, console: true })
      expect(right(f.console)).toBe(f.rail.x - EDGE)
      expect(right(open ? f.shelves.b : f.shelves.a)).toBe(f.console.x - EDGE)
      expect(f.console.w).toBe(CONSOLE_W)
    }
  })

  it('moves the Schedule aside in a small window, only while a console is open beside a project', () => {
    const small = { ...base, width: 1100 }
    expect(bookcaseFrame({ ...small, open: 'a', console: true })).toMatchObject({ aside: true, scheduleHidden: true })
    expect(bookcaseFrame({ ...small, open: 'a' }).aside).toBe(false)
    expect(bookcaseFrame({ ...small, console: true })).toMatchObject({ aside: false, scheduleHidden: false })
  })

  it('holds the shelves\u2019 width to its range', () => {
    expect(bookcaseFrame({ ...base, shelvesW: 50 }).shelvesW).toBe(MIN_SHELVES)
    const f = bookcaseFrame({ ...base, shelvesW: 5000 })
    expect(f.shelvesW).toBe(f.shelvesRange.max)
  })

  it('lets many shelves run past the frame rather than squeezing them', () => {
    const many = bookcaseFrame({ ...base, order: Array.from({ length: 9 }, (_, i) => `p${i}`) })
    expect(many.shelves.p0.h).toBe(168)
    expect(many.stackH).toBeGreaterThan(860)
  })
})

describe('the shelves\u2019 order', () => {
  it('keeps the writer\u2019s, with new projects after it and gone ones left out', () => {
    expect(shelfOrder(['c', 'x', 'a', 'c'], ['a', 'b', 'c'])).toEqual(['c', 'a', 'b'])
    expect(moveShelf(['a', 'b', 'c'], 'a', 2)).toEqual(['b', 'c', 'a'])
    expect([shelfPlace(0, 300, 200, 3), shelfPlace(0, 2000, 200, 3), shelfPlace(1, -90, 200, 3)]).toEqual([1, 2, 1])
  })
})
