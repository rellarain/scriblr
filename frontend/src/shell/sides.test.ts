import { describe, expect, it } from 'vitest'
import { railsBySide } from './sides'

describe('railsBySide: where the side interfaces go', () => {
  it('puts each rail on the side the user picked, and shows it only to whom it belongs', () => {
    expect(railsBySide({ aui: true, hui: true }, { hui: 'left', aui: 'right' })).toEqual({ left: ['hui'], right: ['aui'] })
    expect(railsBySide({ aui: false, hui: true }, { hui: 'left', aui: 'right' })).toEqual({ left: ['hui'], right: [] })
    expect(railsBySide({ aui: true, hui: false }, { hui: 'right', aui: 'left' })).toEqual({ left: ['aui'], right: [] })
  })

  it('keeps AUI outermost when both are on one side', () => {
    expect(railsBySide({ aui: true, hui: true }, { hui: 'right', aui: 'right' })).toEqual({ left: [], right: ['aui', 'hui'] })
    expect(railsBySide({ aui: true, hui: true }, { hui: 'left', aui: 'left' })).toEqual({ left: ['aui', 'hui'], right: [] })
  })
})
