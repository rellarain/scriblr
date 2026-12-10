import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RevisionFlag } from './schedule/scheduleApi'
import { __resetFlagHistoryForTests, redoFlags, undoFlags, useFlagHistory } from './review/flagHistory'
import { useRevisionFlags } from './useRevisionFlags'

// Review's Undo and Redo of the revision flags (review/flagHistory.ts): each change made in Review's lists is a step, undone and done again on the
// backend, and every list of the project's flags shows it.

const API = vi.hoisted(() => ({ store: [] as RevisionFlag[], calls: [] as string[] }))
vi.mock('./schedule/scheduleApi', () => {
  const find = (id: string) => {
    const f = API.store.find(x => x.id === id)
    if (!f) throw new Error(`revision flag not found: ${id}`)
    return f
  }
  const put = (f: RevisionFlag) => { API.store = API.store.map(x => (x.id === f.id ? f : x)); return f }
  return {
    getRevisionFlags: async () => API.store,
    createRevisionFlag: async (_p: string, body: Partial<RevisionFlag>) => {
      API.calls.push('create')
      const made = flag({ id: `f${API.store.length + 1}`, ...body })
      API.store = [...API.store, made]
      return made
    },
    updateRevisionFlag: async (_p: string, id: string, body: Partial<RevisionFlag>) => {
      API.calls.push(`patch ${id} ${JSON.stringify(body)}`)
      const f = find(id)
      const next = { ...f, ...body }
      if (body.type && body.type !== 'merge' && !('mergeWith' in body)) next.mergeWith = null
      if ('resolvedAt' in body && body.resolvedAt === null) next.outcome = ''
      return put(next)
    },
    resolveRevisionFlag: async (_p: string, id: string, outcome: string) => put({ ...find(id), resolvedAt: '2026-12-10T10:00:00Z', outcome }),
    reopenRevisionFlag: async (_p: string, id: string) => put({ ...find(id), resolvedAt: null, outcome: '' }),
    deleteRevisionFlag: async (_p: string, id: string) => {
      API.calls.push(`delete ${id}`)
      const f = find(id)
      API.store = API.store.filter(x => x.id !== id)
      return f
    },
    restoreRevisionFlag: async (_p: string, f: RevisionFlag) => {
      API.calls.push(`restore ${f.id}`)
      if (API.store.some(x => x.id === f.id)) throw new Error('already there')
      API.store = [...API.store, f]
      return f
    },
  }
})

function flag(over: Partial<RevisionFlag>): RevisionFlag {
  return {
    id: 'f1', scope: 'passage', type: 'review', note: '', chapterId: 'c1', momentId: 'm1', start: 0, end: 3, snippet: 'She', stale: false,
    mergeWith: null, createdAt: '2026-12-01T09:00:00Z', resolvedAt: null, outcome: '', ...over,
  }
}

beforeEach(() => { API.store = []; API.calls = []; __resetFlagHistoryForTests() })

function setup(undoable = true) {
  return renderHook(() => ({ flags: useRevisionFlags('p1', true, { undoable }), other: useRevisionFlags('p1', true), history: useFlagHistory('p1') }))
}

describe('useRevisionFlags with Review\'s Undo', () => {
  it('undoes a flag made (deleted) and does it again (put back with its id), in every list', async () => {
    const { result } = setup()
    await act(async () => { await result.current.flags.add({ scope: 'passage', type: 'review', chapterId: 'c1', momentId: 'm1', start: 0, end: 3 }) })
    expect(result.current.other.flags.map(f => f.id)).toEqual(['f1'])
    expect(result.current.history.canUndo).toBe(true)
    await act(async () => { await undoFlags('p1') })
    expect(API.calls).toContain('delete f1')
    expect(result.current.flags.flags).toEqual([])
    expect(result.current.other.flags).toEqual([])
    expect(result.current.history).toMatchObject({ canUndo: false, canRedo: true })
    await act(async () => { await redoFlags('p1') })
    expect(API.calls).toContain('restore f1')
    expect(result.current.flags.flags.map(f => f.id)).toEqual(['f1'])
    expect(result.current.history).toMatchObject({ canUndo: true, canRedo: false })
  })

  it('undoes a delete by putting the flag back as it was', async () => {
    API.store = [flag({ note: 'Check this', resolvedAt: '2026-12-02T09:00:00Z', outcome: 'cut' })]
    const { result } = setup()
    await waitFor(() => expect(result.current.flags.flags).toHaveLength(1))
    await act(async () => { await result.current.flags.remove('f1') })
    expect(result.current.flags.flags).toEqual([])
    await act(async () => { await undoFlags('p1') })
    expect(result.current.flags.flags).toEqual([flag({ note: 'Check this', resolvedAt: '2026-12-02T09:00:00Z', outcome: 'cut' })])
    await act(async () => { await redoFlags('p1') })
    expect(API.store).toEqual([])
  })

  it("undoes a change of kind, bringing back a merge's second passage", async () => {
    const second = { momentId: 'm2', start: 0, end: 4, snippet: 'They', stale: false }
    API.store = [flag({ type: 'merge', mergeWith: second })]
    const { result } = setup()
    await waitFor(() => expect(result.current.flags.flags).toHaveLength(1))
    await act(async () => { await result.current.flags.update('f1', { type: 'simplify' }) })
    expect(result.current.flags.flags[0]).toMatchObject({ type: 'simplify', mergeWith: null })
    await act(async () => { await undoFlags('p1') })
    expect(result.current.flags.flags[0]).toMatchObject({ type: 'merge', mergeWith: second })
    await act(async () => { await redoFlags('p1') })
    expect(result.current.flags.flags[0]).toMatchObject({ type: 'simplify', mergeWith: null })
  })

  it('undoes a note, a resolve and a reopen', async () => {
    API.store = [flag({ note: 'old' })]
    const { result } = setup()
    await waitFor(() => expect(result.current.flags.flags).toHaveLength(1))
    await act(async () => { await result.current.flags.update('f1', { note: 'new' }) })
    await act(async () => { await result.current.flags.resolve('f1', 'done it') })
    await act(async () => { await result.current.flags.reopen('f1') })
    expect(result.current.flags.flags[0]).toMatchObject({ note: 'new', resolvedAt: null })
    await act(async () => { await undoFlags('p1') })
    expect(result.current.flags.flags[0]).toMatchObject({ resolvedAt: '2026-12-10T10:00:00Z', outcome: 'done it' })
    await act(async () => { await undoFlags('p1') })
    expect(result.current.flags.flags[0]).toMatchObject({ resolvedAt: null, outcome: '' })
    await act(async () => { await undoFlags('p1') })
    expect(result.current.flags.flags[0]).toMatchObject({ note: 'old' })
    expect(result.current.history.canUndo).toBe(false)
  })

  it('a new change takes Redo away; a list outside Review records nothing', async () => {
    const { result } = setup()
    await act(async () => { await result.current.flags.add({ scope: 'project', type: 'review' }) })
    await act(async () => { await undoFlags('p1') })
    expect(result.current.history.canRedo).toBe(true)
    await act(async () => { await result.current.flags.add({ scope: 'project', type: 'add' }) })
    expect(result.current.history).toMatchObject({ canUndo: true, canRedo: false })
    await act(async () => { await result.current.other.add({ scope: 'project', type: 'remove' }) })
    await act(async () => { await undoFlags('p1') })
    // The step undone is Review's own (the flag it made), not the one made outside it.
    expect(result.current.flags.flags.map(f => f.type)).toEqual(['remove'])
  })

  it('drops a step that can no longer be made, saying why', async () => {
    const { result } = setup()
    await act(async () => { await result.current.flags.add({ scope: 'project', type: 'review' }) })
    API.store = [] // deleted outside Review
    await act(async () => { await undoFlags('p1') })
    expect(result.current.flags.error).toMatch(/^Could not undo that: revision flag not found/)
    expect(result.current.history).toMatchObject({ canUndo: false, canRedo: false })
  })
})
