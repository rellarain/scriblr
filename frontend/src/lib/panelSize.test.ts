import { describe, expect, it } from 'vitest'
import { atLeastSmall, consoleRoom, oneTileEach, panelSizeOf, panelWidth, sizeLabel, snapPanel, stepPanel } from './panelSize'

const SCREEN = 2000

describe("the panels' sizes, by resizing, in 300px columns", () => {
  it('snaps a dragged width to mini, small, medium (by the column) or max', () => {
    expect(snapPanel(0, SCREEN)).toEqual({ mode: 'mini', columns: 0 })
    expect(snapPanel(140, SCREEN)).toEqual({ mode: 'mini', columns: 0 })
    expect(snapPanel(160, SCREEN)).toEqual({ mode: 'small', columns: 1 })
    expect(snapPanel(440, SCREEN)).toEqual({ mode: 'small', columns: 1 })
    expect(snapPanel(460, SCREEN)).toEqual({ mode: 'medium', columns: 2 })
    expect(snapPanel(1000, SCREEN)).toEqual({ mode: 'medium', columns: 3 })
    expect(snapPanel(1860, SCREEN)).toEqual({ mode: 'max', columns: 6 })
    // a column count that would fill the room is max
    expect(snapPanel(880, 900)).toEqual({ mode: 'max', columns: 3 })
  })

  it('gives each mode its width, never more than there is', () => {
    expect(panelWidth({ mode: 'mini', columns: 0 }, SCREEN)).toBe(0)
    expect(panelWidth({ mode: 'small', columns: 1 }, SCREEN)).toBe(300)
    expect(panelWidth({ mode: 'medium', columns: 3 }, SCREEN)).toBe(900)
    expect(panelWidth({ mode: 'medium', columns: 3 }, 800)).toBe(800)
    expect(panelWidth({ mode: 'max', columns: 0 }, SCREEN)).toBe(SCREEN)
    expect(panelWidth({ mode: 'small', columns: 1 }, 200)).toBe(200)
  })

  it('steps a column at a time with the arrow keys, from mini to max and back', () => {
    let size = snapPanel(0, 1300)
    const seen = [size.mode]
    for (let i = 0; i < 5; i++) { size = stepPanel(size, 1, 1300); seen.push(size.mode) }
    expect(seen).toEqual(['mini', 'small', 'medium', 'medium', 'max', 'max'])
    expect(stepPanel({ mode: 'small', columns: 1 }, -1, 1300)).toEqual({ mode: 'mini', columns: 0 })
    expect(stepPanel({ mode: 'max', columns: 4 }, -1, 1300).mode).toBe('medium')
  })

  it('reads a stored size back, or the width AUI had before it had modes, and never folds below small', () => {
    expect(panelSizeOf({ mode: 'max', columns: 3 })).toEqual({ mode: 'max', columns: 3 })
    expect(panelSizeOf({ mode: 'medium', columns: 1 })).toEqual({ mode: 'medium', columns: 2 })
    expect(panelSizeOf({ mode: 'huge' }, 900)).toEqual({ mode: 'medium', columns: 3 })
    expect(panelSizeOf(undefined, 300)).toEqual({ mode: 'small', columns: 1 })
    expect(panelSizeOf(undefined, undefined)).toEqual({ mode: 'medium', columns: 2 })
    expect(panelSizeOf(null, null, { mode: 'small', columns: 1 })).toEqual({ mode: 'small', columns: 1 })
    expect(atLeastSmall({ mode: 'mini', columns: 0 })).toEqual({ mode: 'small', columns: 1 })
    expect(sizeLabel({ mode: 'medium', columns: 2 })).toBe('Medium, 2 columns')
  })

  it('fits a console to a column, and holds a console to one tile when it has less than two columns', () => {
    expect(consoleRoom(300)).toBe(1)
    expect(consoleRoom(899)).toBe(2)
    expect(consoleRoom(0)).toBe(1)
    expect(oneTileEach(300, 1)).toBe(true)
    expect(oneTileEach(600, 1)).toBe(false)
    expect(oneTileEach(600, 2)).toBe(true)
    expect(oneTileEach(1500, 2)).toBe(false)
  })
})
