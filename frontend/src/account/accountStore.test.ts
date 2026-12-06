import { describe, expect, it, vi } from 'vitest'
import type { TrainingContent } from '../api/types'
import { mockAccount } from '../designSystem/mockAccount'
import {
  accountDisplayName, accountSnapshot, isAdminAccount, learningFor, loadAccount, openPages, opensHelper, removeAccountPasskey, setAccountPassword,
  setAccountPicture, setAccountPlan, setAccountProfile,
} from './accountStore'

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
    const course = (id: string) => ({ id, title: id, description: '', hue: null, requires: [], waitHours: 0, covers: {}, modules: [], projects: [], exams: [] })
    const content: TrainingContent = {
      schemaVersion: 3,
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

  it('keeps the profile, picture, password and passkeys each change gives back, or says why not (U2)', async () => {
    let account = mockAccount()
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : null
      if (url === '/api/account/profile') {
        if (!body.name.trim()) return reply(422, { detail: "The name can't be empty." })
        account = { ...account, ...body, displayName: body.penName || body.name }
      }
      if (url === '/api/account/picture') account = { ...account, picture: body.picture }
      if (url === '/api/account/password') {
        if (body.new.length < 8) return reply(422, { detail: 'A password has 8 to 200 characters.' })
        account = { ...account, hasPassword: true, passwordChangedAt: '2026-12-05T10:00:00Z' }
      }
      if (url.startsWith('/api/account/passkeys/')) account = { ...account, passkeys: [] }
      return reply(200, account)
    })
    vi.stubGlobal('fetch', fetch)
    expect(accountDisplayName()).toBe('Jordan Ellis') // the seeded user's, before the account is read
    await loadAccount()
    const profile = { name: 'Jordan Ellis', email: 'j@example.org', penName: 'J. E. Harrow', bio: 'Harbours.', links: [{ name: 'Site', url: 'example.org' }] }
    expect(await setAccountProfile(profile)).toBeNull()
    expect(accountSnapshot().account).toMatchObject({ penName: 'J. E. Harrow', displayName: 'J. E. Harrow', links: profile.links })
    expect(accountDisplayName()).toBe('J. E. Harrow')
    expect(await setAccountProfile({ ...profile, name: ' ' })).toBe("The name can't be empty.")
    expect(await setAccountPicture('data:image/png;base64,AA==')).toBeNull()
    expect(accountSnapshot().account?.picture).toBe('data:image/png;base64,AA==')
    expect(await setAccountPassword(null, 'short')).toBe('A password has 8 to 200 characters.')
    expect(await setAccountPassword(null, 'harbour-lights')).toBeNull()
    expect(accountSnapshot().account?.hasPassword).toBe(true)
    expect(JSON.parse(String(fetch.mock.calls.at(-1)?.[1]?.body))).toEqual({ current: null, new: 'harbour-lights' })
    expect(await removeAccountPasskey('key-1')).toBeNull()
    expect(fetch.mock.calls.at(-1)?.[0]).toBe('/api/account/passkeys/key-1')
  })
})
