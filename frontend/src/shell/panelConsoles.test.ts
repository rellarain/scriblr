import { describe, expect, it } from 'vitest'
import { openConsoles, withClosed, withOpened } from './panelConsoles'

const IDS = ['settings', 'queue', 'chat', 'outbox']

describe("a panel's open consoles (the shell round, SH3)", () => {
  it('opens a console beside the others while there is a column for it, else in place of the one opened longest ago', () => {
    expect(withOpened([], 'queue', 1)).toEqual(['queue'])
    expect(withOpened(['queue'], 'outbox', 1)).toEqual(['outbox'])
    expect(withOpened(['queue'], 'outbox', 2)).toEqual(['queue', 'outbox'])
    expect(withOpened(['queue', 'outbox'], 'settings', 2)).toEqual(['outbox', 'settings'])
    // opening one already open moves it to the newest
    expect(withOpened(['queue', 'outbox'], 'queue', 2)).toEqual(['outbox', 'queue'])
  })

  it('closes one, folding the panel when none is left', () => {
    expect(withClosed(['queue', 'outbox'], 'queue')).toEqual(['outbox'])
    expect(withClosed(['queue'], 'queue')).toEqual([])
  })

  it('reads a saved list: known consoles only, the latest that fit', () => {
    expect(openConsoles(['queue', 'gone', 'outbox', 'settings'], IDS, 2)).toEqual(['outbox', 'settings'])
    expect(openConsoles('nonsense', IDS, 3)).toEqual([])
    expect(openConsoles(['queue', 7], IDS, 0)).toEqual(['queue'])
  })
})
