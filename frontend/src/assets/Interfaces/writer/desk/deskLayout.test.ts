import { describe, expect, it } from 'vitest'
import { FIRST_LAYOUT, PLACE_OF, TILE_OF, readLayout, withTab, withTile, withWidth } from './deskLayout'

describe('what a project’s desk remembers', () => {
  it('starts on the Outline and the Plot', () => {
    expect(FIRST_LAYOUT).toEqual({ left: 'outline', right: 'plot', lw: 292, rw: 332 })
    expect(readLayout(null)).toEqual(FIRST_LAYOUT)
    expect(readLayout('nonsense')).toEqual(FIRST_LAYOUT)
  })

  it('reads a kept layout safely: known tabs, widths within their limits', () => {
    expect(readLayout({ left: 'project', right: 'notes', lw: 300.4, rw: 400 })).toEqual({ left: 'project', right: 'notes', lw: 300, rw: 400 })
    expect(readLayout({ left: 'plot', right: 'outline', lw: 10, rw: 9999 })).toEqual({ left: 'outline', right: 'plot', lw: 240, rw: 520 })
    expect(readLayout({ lw: 'wide', rw: Number.NaN })).toEqual(FIRST_LAYOUT)
  })

  it('has a place for each of the bookcase’s tiles', () => {
    expect(PLACE_OF).toEqual({
      settings: { side: 'left', tab: 'project' }, outline: { side: 'left', tab: 'outline' }, draft: { side: 'centre' },
      plot: { side: 'right', tab: 'plot' }, scratch: { side: 'right', tab: 'notes' },
    })
    expect(TILE_OF).toEqual({ project: 'settings', outline: 'outline', plot: 'plot', notes: 'scratch' })
  })

  it('brings a tile’s tab forward, and changes nothing for the Draft', () => {
    expect(withTile(FIRST_LAYOUT, 'settings')).toMatchObject({ left: 'project', right: 'plot' })
    expect(withTile(FIRST_LAYOUT, 'scratch')).toMatchObject({ left: 'outline', right: 'notes' })
    expect(withTile(FIRST_LAYOUT, 'draft')).toBe(FIRST_LAYOUT)
  })

  it('chooses a side’s tab, and keeps a width within its limits', () => {
    expect(withTab(FIRST_LAYOUT, 'left', 'project').left).toBe('project')
    expect(withTab(FIRST_LAYOUT, 'right', 'notes').right).toBe('notes')
    // A tab that is not that side's changes nothing.
    expect(withTab(FIRST_LAYOUT, 'left', 'notes')).toBe(FIRST_LAYOUT)
    expect(withWidth(FIRST_LAYOUT, 'left', 350)).toMatchObject({ lw: 350, rw: 332 })
    expect(withWidth(FIRST_LAYOUT, 'right', 80).rw).toBe(240)
  })
})
