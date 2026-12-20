import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RevisionFlag } from './schedule/scheduleApi'
import { useRevisionFlags } from './useRevisionFlags'

// The project's revision flags: a change made in one list shows in every other, and one that fails says so.

const API = vi.hoisted(() => ({ store: [] as RevisionFlag[] }))
vi.mock('./schedule/scheduleApi', () => {
  const find = (id: string) => { const f = API.store.find(x => x.id === id); if (!f) throw new Error(`revision flag not found: ${id}`); return f }
  const put = (f: RevisionFlag) => { API.store = API.store.map(x => (x.id === f.id ? f : x)); return f }
  return {
    getRevisionFlags: async () => API.store,
    createRevisionFlag: async (_p: string, body: Partial<RevisionFlag>) => { const made = flag({ id: `f${API.store.length + 1}`, ...body }); API.store = [...API.store, made]; return made },
    updateRevisionFlag: async (_p: string, id: string, body: Partial<RevisionFlag>) => put({ ...find(id), ...body }),
    resolveRevisionFlag: async (_p: string, id: string, outcome: string) => put({ ...find(id), resolvedAt: '2026-12-10T10:00:00Z', outcome }),
    reopenRevisionFlag: async (_p: string, id: string) => put({ ...find(id), resolvedAt: null, outcome: '' }),
    deleteRevisionFlag: async (_p: string, id: string) => { const f = find(id); API.store = API.store.filter(x => x.id !== id); return f },
  }
})

function flag(over: Partial<RevisionFlag>): RevisionFlag {
  return {
    id: 'f1', scope: 'passage', type: 'review', note: '', chapterId: 'c1', momentId: 'm1', start: 0, end: 3, snippet: 'She', stale: false,
    mergeWith: null, createdAt: '2026-12-01T09:00:00Z', resolvedAt: null, outcome: '', ...over,
  }
}

beforeEach(() => { API.store = [] })

describe('useRevisionFlags', () => {
  it('shows a change in every list of the project\'s flags, and in no other project\'s', async () => {
    const { result } = renderHook(() => ({ here: useRevisionFlags('p1', true), there: useRevisionFlags('p1', true), else: useRevisionFlags('p2', false) }))
    await act(async () => { await result.current.here.add({ scope: 'passage', type: 'review', note: 'Slow' } as never) })
    expect(result.current.there.flags.map(f => f.note)).toEqual(['Slow'])
    expect(result.current.else.flags).toEqual([])
    await act(async () => { await result.current.there.update('f1', { type: 'change' }) })
    await act(async () => { await result.current.here.resolve('f1', 'Cut') })
    expect(result.current.there.flags[0]).toMatchObject({ type: 'change', outcome: 'Cut' })
    await act(async () => { await result.current.here.reopen('f1') })
    expect(result.current.there.flags[0].resolvedAt).toBeNull()
    await act(async () => { await result.current.there.remove('f1') })
    expect(result.current.here.flags).toEqual([])
  })

  it('says when a change could not be made, and leaves the list as it was', async () => {
    API.store = [flag({})]
    const { result } = renderHook(() => useRevisionFlags('p1', true))
    await waitFor(() => expect(result.current.flags).toHaveLength(1))
    await act(async () => { await result.current.resolve('f9', '') })
    expect(result.current.error).toBe('revision flag not found: f9')
    expect(result.current.flags).toHaveLength(1)
  })
})
