import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { __resetOpenProjectRequestForTests, isProjectId, requestOpenProject, useOpenProjectRequest } from './openProjectRequest'

afterEach(() => __resetOpenProjectRequestForTests())

describe('openProjectRequest: opening a project in the Writer from elsewhere', () => {
  it('knows a project id from another page’s target', () => {
    expect(isProjectId('prj_abc')).toBe(true)
    expect(isProjectId('prj-scenes')).toBe(true)
    expect(isProjectId('book-1')).toBe(false)
  })

  it('opens the project asked for once the Writer’s list has it, and only once', () => {
    const open = vi.fn()
    const { rerender } = renderHook(({ ids }) => useOpenProjectRequest(ids, open), { initialProps: { ids: ['prj-a'] } })
    act(() => requestOpenProject('prj-b'))
    expect(open).not.toHaveBeenCalled() // not in the list yet: the request waits
    rerender({ ids: ['prj-a', 'prj-b'] })
    expect(open).toHaveBeenCalledWith('prj-b')
    rerender({ ids: ['prj-a', 'prj-b', 'prj-c'] })
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('takes a request made before the Writer was there', () => {
    requestOpenProject('prj-a')
    const open = vi.fn()
    renderHook(() => useOpenProjectRequest(['prj-a'], open))
    expect(open).toHaveBeenCalledWith('prj-a')
  })
})
