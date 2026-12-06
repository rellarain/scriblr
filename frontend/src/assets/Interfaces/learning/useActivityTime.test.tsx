import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { emptyProgress, learningBackend } from '../../../test/learningBackend'
import { loadLearning, noteTime } from './learningStore'
import { useActivityTime, useCheckTime } from './useActivityTime'

afterEach(() => { vi.useRealTimers() })

const timeCalls = (calls: string[]) => calls.filter(c => c.startsWith('POST /training/time/'))

function Page({ courseId, where = 'learning' }: { courseId: string | null; where?: 'learning' | 'writer' }) {
  useActivityTime(courseId, where)
  return (
    <>
      <main><button type="button">In the page</button></main>
      <aside><button type="button">In a side panel</button></aside>
    </>
  )
}

function Check({ courseId, open }: { courseId: string; open: boolean }) {
  useCheckTime(courseId, open)
  return null
}

describe('learning time from activity (LUI L6)', () => {
  it('sends a 10-minute block once a course and place, and again in the next block', async () => {
    const backend = learningBackend(undefined, { ...emptyProgress(), enrolled: { scenes: 'a' } })
    await loadLearning(true)
    await noteTime('scenes', 'learning', new Date(2026, 11, 7, 9, 1))
    await noteTime('scenes', 'learning', new Date(2026, 11, 7, 9, 9))
    await noteTime('scenes', 'writer', new Date(2026, 11, 7, 9, 9))
    await noteTime('scenes', 'learning', new Date(2026, 11, 7, 9, 10))
    expect(timeCalls(backend.calls)).toEqual(['POST /training/time/scenes', 'POST /training/time/scenes', 'POST /training/time/scenes'])
  })

  it('counts opening a course, and activity in the page, not in the panels beside it', async () => {
    const backend = learningBackend(undefined, { ...emptyProgress(), enrolled: { scenes: 'a' } })
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 7, 9, 1))
    render(<Page courseId="scenes" />)
    await act(async () => {})
    expect(timeCalls(backend.calls)).toHaveLength(1)
    vi.setSystemTime(new Date(2026, 11, 7, 9, 12))
    fireEvent.pointerDown(screen.getByRole('button', { name: 'In a side panel' }))
    await act(async () => {})
    expect(timeCalls(backend.calls)).toHaveLength(1)
    fireEvent.keyDown(screen.getByRole('button', { name: 'In the page' }))
    await act(async () => {})
    expect(timeCalls(backend.calls)).toHaveLength(2)
    expect(JSON.parse(String(backend.fetch.mock.calls.at(-1)?.[1]?.body))).toEqual({ where: 'learning' })
  })

  it('counts nothing with no course open', async () => {
    const backend = learningBackend()
    render(<Page courseId={null} />)
    fireEvent.pointerDown(screen.getByRole('button', { name: 'In the page' }))
    await act(async () => {})
    expect(timeCalls(backend.calls)).toEqual([])
  })

  it('counts every minute of a check being taken, until it is submitted', async () => {
    const backend = learningBackend(undefined, { ...emptyProgress(), enrolled: { scenes: 'a' } })
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 7, 9, 5))
    const { rerender } = render(<Check courseId="scenes" open />)
    await act(async () => {})
    expect(timeCalls(backend.calls)).toHaveLength(1)
    await act(async () => { vi.advanceTimersByTime(6 * 60_000) }) // into the 09:10 block
    expect(timeCalls(backend.calls)).toHaveLength(2)
    rerender(<Check courseId="scenes" open={false} />)
    await act(async () => { vi.advanceTimersByTime(20 * 60_000) })
    expect(timeCalls(backend.calls)).toHaveLength(2)
  })
})
