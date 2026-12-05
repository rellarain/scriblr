import { vi } from 'vitest'
import type { CharacterLibrary, CreatorLayer, LibraryPick } from '../api/types'
import { EMPTY_LAYER, applyLayer } from '../assets/Interfaces/admin/creator/editorModel'
import { starterLibrary } from '../assets/Interfaces/writer/characters/creator/starterSet'

// A stand-in for the character library's routes (backend/app/api/character_library.py), for the Designer's tests: the library as published, the admin's draft
// over it, publish and put back, and the writers' library. `calls` lists each request as "METHOD /path".
export function creatorEditorBackend() {
  let library: CharacterLibrary = starterLibrary()
  let draft: CreatorLayer = { ...EMPTY_LAYER }
  const calls: string[] = []
  const bodies: Array<{ call: string; body: unknown }> = []
  const picked = (pick: LibraryPick) => new Set(pick.parts ?? [...draft.parts.map(p => p.id), ...draft.removedParts])
  const editor = (publishedAt: string | null = null) => ({ library, draft, publishedAt })
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const path = String(url).replace(/^\/api/, '')
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    calls.push(`${method} ${path}`)
    bodies.push({ call: `${method} ${path}`, body })
    let out: unknown = {}
    if (path === '/character-library/editor') out = editor()
    else if (path === '/character-library/draft' && method === 'PUT') { draft = body as CreatorLayer; out = draft }
    else if (path === '/character-library/publish') {
      const ids = picked(body as LibraryPick)
      library = applyLayer(library, { ...EMPTY_LAYER, parts: draft.parts.filter(p => ids.has(p.id)), removedParts: draft.removedParts.filter(i => ids.has(i)) })
      draft = { ...draft, parts: draft.parts.filter(p => !ids.has(p.id)), removedParts: draft.removedParts.filter(i => !ids.has(i)) }
      out = editor('2026-12-04T12:00:00Z')
    } else if (path === '/character-library/discard') {
      const ids = picked(body as LibraryPick)
      draft = { ...draft, parts: draft.parts.filter(p => !ids.has(p.id)), removedParts: draft.removedParts.filter(i => !ids.has(i)) }
      out = editor()
    } else if (path === '/character-library') out = library
    return { ok: true, status: 200, json: async () => out, text: async () => JSON.stringify(out) }
  })
  vi.stubGlobal('fetch', fn)
  return { fn, calls, bodies, get draft() { return draft }, get library() { return library } }
}
