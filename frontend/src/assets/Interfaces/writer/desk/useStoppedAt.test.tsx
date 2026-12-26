import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockFetchBy } from '../../../../test/mockFetch'
import { PLACE_REST_MS, useStoppedAt } from './useStoppedAt'

let fetched: ReturnType<typeof mockFetchBy>
const patches = () => fetched.mock.calls.filter(([, init]) => init?.method === 'PATCH').map(([url, init]) => [String(url), JSON.parse(String(init?.body))])

beforeEach(() => {
  fetched = mockFetchBy(url => (url.endsWith('/desk') ? { stoppedAt: { nodeId: 's1', offset: 412, at: '2026-12-26T10:00:00Z' }, next: 'The Factor finds the seal is missing' } : {}))
})
afterEach(() => { vi.useRealTimers() })

describe('where the writing stopped', () => {
  it('is read as the project opens', async () => {
    const { result } = renderHook(() => useStoppedAt('glass', true))
    expect(result.current.loaded).toBe(false)
    await waitFor(() => expect(result.current.loaded).toBe(true))
    expect(result.current.stoppedAt).toMatchObject({ nodeId: 's1', offset: 412 })
    expect(result.current.next).toBe('The Factor finds the seal is missing')
    expect(fetched.mock.calls[0][0]).toBe('/api/projects/glass/desk')
  })

  it('is not read, nor kept, while the desk is off', () => {
    const { result, unmount } = renderHook(() => useStoppedAt('glass', false))
    act(() => result.current.note('s1', 3))
    unmount()
    expect(fetched).not.toHaveBeenCalled()
  })

  it('is kept once the caret has rested, the last place only, and not twice', async () => {
    const { result } = renderHook(() => useStoppedAt('glass', true))
    await waitFor(() => expect(result.current.loaded).toBe(true))
    vi.useFakeTimers()
    act(() => { result.current.note('s1', 10); result.current.note('s2', 20) })
    act(() => { vi.advanceTimersByTime(PLACE_REST_MS - 1) })
    expect(patches()).toEqual([])
    act(() => { result.current.note(null, 5) })
    act(() => { vi.advanceTimersByTime(PLACE_REST_MS) })
    expect(patches()).toEqual([['/api/projects/glass/desk', { stoppedAt: { nodeId: null, offset: 5 } }]])
    // The same place again is not sent again.
    act(() => { result.current.note(null, 5) })
    act(() => { vi.advanceTimersByTime(PLACE_REST_MS) })
    expect(patches()).toHaveLength(1)
  })

  it('is kept at once when the desk is left or the window closes', async () => {
    const { result, unmount } = renderHook(() => useStoppedAt('glass', true))
    await waitFor(() => expect(result.current.loaded).toBe(true))
    act(() => result.current.note('s1', 10))
    act(() => { window.dispatchEvent(new Event('pagehide')) })
    expect(patches()).toEqual([['/api/projects/glass/desk', { stoppedAt: { nodeId: 's1', offset: 10 } }]])
    act(() => result.current.note('s1', 44))
    unmount()
    expect(patches().map(([, body]) => body.stoppedAt.offset)).toEqual([10, 44])
  })
})
