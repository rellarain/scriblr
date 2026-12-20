import { describe, expect, it } from 'vitest'
import { changeChapterOnBackend, registerOpenDraft } from './draftInserts'

describe('changeChapterOnBackend', () => {
  it('has an open draft save first and read the chapter again after the change, even when it fails, until it closes', async () => {
    const order: string[] = []
    const close = registerOpenDraft('p1', 'c1', { save: async () => { order.push('save') }, reload: () => { order.push('reload') } })
    expect(await changeChapterOnBackend('p1', 'c1', async () => { order.push('write'); return 7 })).toBe(7)
    await expect(changeChapterOnBackend('p1', 'c1', async () => { throw new Error('no') })).rejects.toThrow('no')
    expect(order).toEqual(['save', 'write', 'reload', 'save', 'reload'])
    close()
    await changeChapterOnBackend('p1', 'c1', async () => { order.push('write') })
    expect(order.at(-1)).toBe('write')
    expect(order).toHaveLength(6)
  })
})
