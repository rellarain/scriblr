import { vi } from 'vitest'
import type { CharacterDoc } from '../api/types'
import { starterLibrary } from '../assets/Interfaces/writer/characters/creator/starterSet'
import { createMockCharacters } from '../designSystem/mockCharacters'

// A stand-in for the Characters API (`/api/projects/{id}/characters`) for tests: the cast is kept in memory by the same pretend API the design system uses
// (designSystem/mockCharacters.ts), and the character creator's library is the starter set. `calls` lists every request as "METHOD /path"; `failNext(path, ...)`
// makes the next request to a path fail.

let library: ReturnType<typeof starterLibrary> | null = null

export interface CharactersBackend {
  fetch: ReturnType<typeof vi.fn>
  readonly cast: Map<string, CharacterDoc>
  calls: string[]
  of(method: string): string[]
  failNext(path: string, status: number, detail: unknown): void
}

export function charactersBackend(initial: CharacterDoc[] = [], other: (path: string) => unknown = () => ({})): CharactersBackend {
  const mock = createMockCharacters(initial)
  const failures = new Map<string, { status: number; detail: unknown }>()
  const calls: string[] = []
  const reply = (status: number, body: unknown) => ({ ok: status < 400, status, statusText: status < 400 ? 'OK' : 'Error', json: async () => body, text: async () => JSON.stringify(body ?? null) })

  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const path = String(url).replace(/^\/api/, '')
    calls.push(`${method} ${path}`)
    const failure = failures.get(path)
    if (failure) { failures.delete(path); return reply(failure.status, { detail: failure.detail }) }
    const parts = path.split('/').filter(Boolean).map(decodeURIComponent)
    if (parts[0] === 'character-library') return reply(200, (library ??= starterLibrary()))
    // /projects/{id}/characters[/{characterId}]; anything else the page asks for (settings, items) is `other`'s answer, an empty document unless a test gives one.
    if (parts[0] !== 'projects' || parts[2] !== 'characters') return reply(200, other(path))
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    const answer = mock.route(method, parts.slice(3), body)
    return reply(answer.status, answer.body)
  })
  vi.stubGlobal('fetch', fn)

  return {
    fetch: fn, calls,
    get cast() { return mock.cast },
    // (What a page keeps for the user in the settings, such as the section it was left on, is not a request of the Characters API.)
    of: method => calls.filter(c => c.startsWith(`${method} `) && !c.includes('/user-settings/')),
    failNext: (path, status, detail) => { failures.set(path, { status, detail }) },
  }
}
