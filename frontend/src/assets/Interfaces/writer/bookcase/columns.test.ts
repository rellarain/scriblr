import { describe, expect, it } from 'vitest'
import { MAX_NEEDS, MINI_RANGE, MINI_WIDTH, fitColumns, hideTile, isShown, moveDivider, nudgeTile, openAtMax, placeTiles, putBeside, readArrangement, setMode, showTile, sideAt, type Arrangement } from './columns'

const drafting: Arrangement = { cols: [{ px: 250, tiles: ['outline'] }, { w: 1, tiles: ['draft'] }, { px: 250, tiles: ['plot'] }], modes: { outline: 'mini', draft: 'max', plot: 'mini' } }
const at = (a: Arrangement, id: string, w = 1100) => placeTiles(a, w, 700).tiles.find(t => t.id === id)!

describe('the open shelf\u2019s columns', () => {
  it('keeps the minis\u2019 width and gives the rest to what is at max', () => {
    expect([at(drafting, 'outline').w, at(drafting, 'draft').w, at(drafting, 'plot').w]).toEqual([250, 1100 - 500 - 16, 250])
    expect(at(drafting, 'draft')).toMatchObject({ x: 258, mode: 'max', auto: false, h: 700 })
  })

  it('shows a tile mini by itself when it is too narrow for max', () => {
    expect(at(drafting, 'draft', 800)).toMatchObject({ mode: 'mini', auto: true })
    expect(at(drafting, 'plot', 800)).toMatchObject({ mode: 'mini', auto: false })
  })

  it('fills the shelf with minis only, and never past its edge', () => {
    const minis: Arrangement = { cols: [{ tiles: ['a'] }, { tiles: ['b'] }], modes: { a: 'mini', b: 'mini' } }
    expect(at(minis, 'a', 600).w).toBe(296)
    const tight = placeTiles(drafting, 400, 500).tiles
    expect(Math.max(...tight.map(t => t.x + t.w))).toBeLessThanOrEqual(400)
  })

  it('opens a tile at max by making the others mini, then closing the furthest', () => {
    const wide: Arrangement = { cols: [{ tiles: ['plot'] }, { tiles: ['outline'] }], modes: { plot: 'max', outline: 'max' } }
    const both = openAtMax(wide, 'draft', 1400)
    expect(placeTiles(both, 1400, 600).tiles.map(t => t.mode)).toEqual(['max', 'max', 'max'])
    const some = openAtMax(wide, 'draft', 1100)
    expect(some.modes).toEqual({ plot: 'mini', outline: 'mini', draft: 'max' })
    const one = openAtMax(wide, 'draft', 600)
    expect(one.cols.flatMap(c => c.tiles)).toEqual(['draft'])
    expect(at(one, 'draft', 600).w).toBeGreaterThanOrEqual(MAX_NEEDS)
  })

  it('closes the tile that was being worked in last', () => {
    const outlining: Arrangement = { cols: [{ tiles: ['outline'] }, { tiles: ['plot'] }], modes: { outline: 'max', plot: 'mini' } }
    const shown = (keep?: string) => openAtMax(outlining, 'draft', 860, keep).cols.flatMap(c => c.tiles)
    expect(shown()).toEqual(['plot', 'draft'])
    expect(shown('outline')).toEqual(['outline', 'draft'])
    expect(openAtMax(outlining, 'draft', 600, 'outline').cols.flatMap(c => c.tiles)).toEqual(['draft'])
  })

  it('hides a tile and opens it again as it was', () => {
    const without = hideTile(drafting, 'plot')
    expect(isShown(without, 'plot')).toBe(false)
    const back = showTile(without, 'plot', 1100)
    expect(at(back, 'plot')).toMatchObject({ mode: 'mini', w: MINI_WIDTH })
    expect(showTile(back, 'plot', 1100)).toBe(back)
    expect(setMode(drafting, 'draft', 'mini', 1100).modes.draft).toBe('mini')
  })

  it('puts a dragged tile beside, over or under another', () => {
    expect(putBeside(drafting, 'plot', 'outline', 'left').cols.map(c => c.tiles)).toEqual([['plot'], ['outline'], ['draft']])
    expect(putBeside(drafting, 'plot', 'outline', 'bottom').cols.map(c => c.tiles)).toEqual([['outline', 'plot'], ['draft']])
    expect(putBeside(drafting, 'plot', 'plot', 'top')).toBe(drafting)
    expect([sideAt(0.1, 0.5), sideAt(0.9, 0.5), sideAt(0.5, 0.2), sideAt(0.5, 0.9)]).toEqual(['left', 'right', 'top', 'bottom'])
  })

  it('moves a divider: a mini column\u2019s own width, else the shares of the two', () => {
    const first = placeTiles(drafting, 1100, 700).dividers[0]
    expect(at(moveDivider(drafting, first, 60), 'outline').w).toBe(310)
    expect(at(moveDivider(drafting, first, -500), 'outline').w).toBe(220)
    const wide: Arrangement = { cols: [{ tiles: ['a'] }, { tiles: ['b'] }], modes: {} }
    const between = placeTiles(wide, 1008, 700).dividers[0]
    expect(at(moveDivider(wide, between, 100), 'a', 1008).w).toBeCloseTo(600)
    const stack: Arrangement = { cols: [{ tiles: ['a', 'b'] }], modes: {} }
    const row = placeTiles(stack, 800, 708).dividers[0]
    expect(at(moveDivider(stack, row, 70), 'a', 800).h).toBeCloseTo(415.2, 0)
  })

  it('moves a tile by the keyboard, past its neighbours or out of a shared column', () => {
    const cols = (a: Arrangement) => a.cols.map(c => c.tiles)
    expect(cols(nudgeTile(drafting, 'draft', 'left'))).toEqual([['draft'], ['outline'], ['plot']])
    expect(nudgeTile(drafting, 'outline', 'left')).toBe(drafting)
    const stack: Arrangement = { cols: [{ tiles: ['a', 'b'] }, { tiles: ['c'] }], modes: {} }
    expect(cols(nudgeTile(stack, 'b', 'top'))).toEqual([['b', 'a'], ['c']])
    expect(cols(nudgeTile(stack, 'b', 'right'))).toEqual([['a'], ['b'], ['c']])
    expect(nudgeTile(stack, 'a', 'top')).toBe(stack)
  })

  it('puts columns a narrow shelf has no room for over one another, the minis first', () => {
    const cols = (w: number) => fitColumns(drafting, w).cols.map(c => c.tiles)
    expect(cols(1100)).toEqual([['outline'], ['draft'], ['plot']])
    expect(fitColumns(drafting, 1100)).toBe(drafting)
    expect(cols(500)).toEqual([['outline', 'plot'], ['draft']])
    expect(cols(300)).toEqual([['outline', 'plot', 'draft']])
    // What is at max keeps a mini's width at least.
    expect(at(fitColumns(drafting, 500), 'draft', 500).w).toBeGreaterThanOrEqual(MINI_RANGE.min)
    expect(at(drafting, 'draft', 690).w).toBeGreaterThanOrEqual(MINI_RANGE.min)
  })

  it('reads a stored arrangement without what it does not know', () => {
    expect(readArrangement(null, ['a'])).toBeNull()
    expect(readArrangement({ cols: [{ tiles: ['a', 'gone', 'a'] }, { tiles: ['gone'] }, { tiles: ['b'] }], modes: { a: 'mini', b: 'odd' } }, ['a', 'b'])).toEqual({ cols: [{ tiles: ['a'] }, { tiles: ['b'] }], modes: { a: 'mini', b: 'max' } })
  })
})
