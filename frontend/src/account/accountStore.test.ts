import { describe, expect, it, vi } from 'vitest'
import type { TrainingContent } from '../api/types'
import { mockAccount } from '../designSystem/mockAccount'
import { accountSnapshot, isAdminAccount, learningFor, loadAccount, openPages, opensHelper, setAccountPlan } from './accountStore'

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, statusText: '', json: async () => body })

describe('the local account (UUI U1)', () => {
  it('opens the pages its plan holds, Learning always; with no account read, every page', () => {
    expect(openPages(null)).toEqual(['writer', 'reader', 'learning'])
    expect(openPages(mockAccount())).toEqual(['writer', 'reader', 'learning'])
    expect(openPages(mockAccount({ kind: 'reader', writerStep: 0, readerStep: 0 }))).toEqual(['reader', 'learning'])
    expect(openPages(mockAccount({ kind: 'writer', writerStep: 0, readerStep: 0 }))).toEqual(['writer', 'learning'])
    expect(openPages(mockAccount({ kind: 'free', writerStep: 0, readerStep: 0 }))).toEqual(['learning'])
  })

  it('opens Helper and Admin by the roles held on the roster', () => {
    expect(opensHelper(null)).toBe(true)
    expect(opensHelper(mockAccount(undefined, []))).toBe(false)
    expect(opensHelper(mockAccount(undefined, ['helper']))).toBe(true)
    expect(isAdminAccount(null, true)).toBe(true)
    expect(isAdminAccount(mockAccount(undefined, ['helper']), true)).toBe(false)
    expect(isAdminAccount(mockAccount(undefined, ['admin']), false)).toBe(true)
  })

  it('shows the curricula of the services the plan holds, and the courses in them or in none', () => {
    const course = (id: string) => ({ id, title: id, description: '', hue: null, modules: [], projects: [], exams: [] })
    const content: TrainingContent = {
      schemaVersion: 2,
      curricula: [
        { id: 'u', title: 'User', description: '', hue: null, service: 'user', courseIds: ['u1'] },
        { id: 'w', title: 'Writer', description: '', hue: null, service: 'writer', courseIds: ['w1', 'both'] },
        { id: 'r', title: 'Reader', description: '', hue: null, service: 'reader', courseIds: ['r1', 'both'] },
      ],
      courses: [course('u1'), course('w1'), course('r1'), course('both'), course('loose')],
    }
    const shown = (services: Parameters<typeof learningFor>[1]) => {
      const c = learningFor(content, services)
      return [c.curricula.map(x => x.id), c.courses.map(x => x.id)]
    }
    expect(shown(['user'])).toEqual([['u'], ['u1', 'loose']])
    expect(shown(['user', 'reader'])).toEqual([['u', 'r'], ['u1', 'r1', 'both', 'loose']])
    expect(learningFor(content, ['user', 'writer', 'reader'])).toBe(content)
  })

  it('reads the account once, and keeps the plan a change gives back or why it was refused', async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        const plan = JSON.parse(String(init.body))
        return plan.writerStep === 0 ? reply(409, { detail: 'Both: Writer and Reader holds less than you keep (4 projects on 3 shelves). Clear some first, or choose a bigger step.' }) : reply(200, mockAccount(plan))
      }
      return url === '/api/account' ? reply(200, mockAccount()) : reply(404, {})
    })
    vi.stubGlobal('fetch', fetch)
    await loadAccount()
    await loadAccount()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(accountSnapshot().account?.planName).toBe('Both: Writer+ and Reader')
    expect(await setAccountPlan({ kind: 'both', writerStep: 0, readerStep: 0 })).toMatch(/^Both: Writer and Reader holds less than you keep/)
    expect(accountSnapshot().account?.plan.writerStep).toBe(1)
    expect(await setAccountPlan({ kind: 'both', writerStep: 2, readerStep: 1 })).toBeNull()
    expect(accountSnapshot().account?.planName).toBe('Both: Writer++ and Reader+')
  })

  it('leaves everything open when the account cannot be read', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(404, { detail: 'Not Found' })))
    await loadAccount()
    expect(accountSnapshot()).toMatchObject({ status: 'error', account: null })
    expect(openPages(accountSnapshot().account)).toEqual(['writer', 'reader', 'learning'])
  })
})
