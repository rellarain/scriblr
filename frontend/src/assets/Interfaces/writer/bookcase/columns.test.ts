import { describe, expect, it } from 'vitest'
import { TILE_GAP, TILE_MIN, fitColumns, hideTile, isShown, moveDivider, nudgeTile, placeTiles, putBeside, readArrangement, showTile, sideAt, type Arrangement } from './columns'

const drafting: Arrangement = { cols: [{ w: 0.6, tiles: ['outline'] }, { w: 1.6, tiles: ['draft'] }, { w: 0.6, tiles: ['plot'] }] }
const at = (a: Arrangement, id: string, w = 1100) => placeTiles(a, w, 700).tiles.find(t => t.id === id)!

describe('the open shelf\u2019s columns', () => {
  it('gives each column its share of the width, and every tile the column\u2019s height', () => {
    const room = 1400 - 2 * TILE_GAP
    expect(at(drafting, 'outline', 1400).w).toBeCloseTo((room * 0.6) / 2.8)
    expect(at(drafting, 'draft', 1400).w).toBeCloseTo((room * 1.6) / 2.8)
    expect(at(drafting, 'draft', 1400)).toMatchObject({ y: 0, h: 700 })
    expect(at(drafting, 'draft', 1400).x).toBeCloseTo(at(drafting, 'outline', 1400).w + TILE_GAP)
  })

  it('never draws a column narrower than a tile needs while the shelf has the room', () => {
    const lopsided: Arrangement = { cols: [{ w: 0.1, tiles: ['a'] }, { w: 3, tiles: ['b'] }] }
    expect(at(lopsided, 'a', 900).w).toBeCloseTo(TILE_MIN)
    expect(at(lopsided, 'b', 900).w).toBeCloseTo(900 - TILE_GAP - TILE_MIN)
    const tight = placeTiles(drafting, 400, 500).tiles
    expect(Math.max(...tight.map(t => t.x + t.w))).toBeLessThanOrEqual(400.01)
  })

  it('hides a tile, and shows it again beside the one last worked in', () => {
    const without = hideTile(drafting, 'plot')
    expect(isShown(without, 'plot')).toBe(false)
    expect(showTile(without, 'plot', 'outline').cols.map(c => c.tiles)).toEqual([['outline'], ['plot'], ['draft']])
    expect(showTile(without, 'plot').cols.map(c => c.tiles)).toEqual([['outline'], ['draft'], ['plot']])
    expect(showTile(drafting, 'plot')).toBe(drafting)
  })

  it('puts a dragged tile beside, over or under another', () => {
    expect(putBeside(drafting, 'plot', 'outline', 'left').cols.map(c => c.tiles)).toEqual([['plot'], ['outline'], ['draft']])
    expect(putBeside(drafting, 'plot', 'outline', 'bottom').cols.map(c => c.tiles)).toEqual([['outline', 'plot'], ['draft']])
    expect(putBeside(drafting, 'plot', 'plot', 'top')).toBe(drafting)
    expect([sideAt(0.1, 0.5), sideAt(0.9, 0.5), sideAt(0.5, 0.2), sideAt(0.5, 0.9)]).toEqual(['left', 'right', 'top', 'bottom'])
  })

  it('moves a divider: the shares of the two columns, neither under a tile\u2019s width; or the heights of two tiles', () => {
    const wide: Arrangement = { cols: [{ tiles: ['a'] }, { tiles: ['b'] }] }
    const between = placeTiles(wide, 1008, 700).dividers[0]
    expect(at(moveDivider(wide, between, 100), 'a', 1008).w).toBeCloseTo(600)
    expect(at(moveDivider(wide, between, -900), 'a', 1008).w).toBeCloseTo(TILE_MIN)
    const stack: Arrangement = { cols: [{ tiles: ['a', 'b'] }] }
    const row = placeTiles(stack, 800, 708).dividers[0]
    expect(at(moveDivider(stack, row, 70), 'a', 800).h).toBeCloseTo(415.2, 0)
  })

  it('moves a tile by the keyboard, past its neighbours or out of a shared column', () => {
    const cols = (a: Arrangement) => a.cols.map(c => c.tiles)
    expect(cols(nudgeTile(drafting, 'draft', 'left'))).toEqual([['draft'], ['outline'], ['plot']])
    expect(nudgeTile(drafting, 'outline', 'left')).toBe(drafting)
    const stack: Arrangement = { cols: [{ tiles: ['a', 'b'] }, { tiles: ['c'] }] }
    expect(cols(nudgeTile(stack, 'b', 'top'))).toEqual([['b', 'a'], ['c']])
    expect(cols(nudgeTile(stack, 'b', 'right'))).toEqual([['a'], ['b'], ['c']])
    expect(nudgeTile(stack, 'a', 'top')).toBe(stack)
  })

  it('puts columns a narrow shelf has no room for over one another, the narrowest pair first', () => {
    const cols = (w: number) => fitColumns(drafting, w).cols.map(c => c.tiles)
    expect(fitColumns(drafting, 1100)).toBe(drafting)
    expect(cols(600)).toEqual([['outline', 'draft'], ['plot']])
    expect(cols(300)).toEqual([['outline', 'draft', 'plot']])
    const fitted = fitColumns(drafting, 600)
    expect(Math.min(...placeTiles(fitted, 600, 700).tiles.map(t => t.w))).toBeGreaterThanOrEqual(TILE_MIN)
  })

  it('reads a stored arrangement without what it does not know, and one kept from before as shares', () => {
    expect(readArrangement(null, ['a'])).toBeNull()
    expect(readArrangement({ cols: [{ tiles: ['a', 'gone', 'a'] }, { tiles: ['gone'] }, { tiles: ['b'], w: 2 }] }, ['a', 'b'])).toEqual({ cols: [{ tiles: ['a'] }, { tiles: ['b'], w: 2 }] })
    // Before: a mini column of a fixed width, and the tiles' modes.
    expect(readArrangement({ cols: [{ px: 250, tiles: ['a'] }, { w: 1, tiles: ['b'] }], modes: { a: 'mini', b: 'max' } }, ['a', 'b'])).toEqual({ cols: [{ tiles: ['a'], w: 0.5 }, { tiles: ['b'], w: 1 }] })
  })
})
