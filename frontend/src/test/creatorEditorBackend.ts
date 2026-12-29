import { vi } from 'vitest'
import type { CharacterLibrary, CreatorLayer, ItemKind, LibraryPick } from '../api/types'
import { EMPTY_LAYER, KINDS, applyLayer, changedIds, removedIn, type LayerKind } from '../assets/Interfaces/admin/creator/editorModel'
import { starterLibrary } from '../assets/Interfaces/writer/characters/creator/starterSet'
import { DEFAULT_KINDS } from '../assets/Interfaces/writer/items/itemModel'

// A stand-in for the character library's routes (backend/app/api/character_library.py), for the Designer's tests: the library as published, the admin's draft
// over it, publish and put back, the writers' library and the item kinds. `calls` lists each request as "METHOD /path".
export function creatorEditorBackend() {
  let library: CharacterLibrary = starterLibrary()
  let kinds: ItemKind[] = DEFAULT_KINDS
  let draft: CreatorLayer = { ...EMPTY_LAYER }
  const calls: string[] = []
  const bodies: Array<{ call: string; body: unknown }> = []
  // As the server: a kind named is those ids, a kind not named is none of it, and nothing named is all of them.
  const all = (pick: LibraryPick) => !pick.parts && !pick.items && !pick.poses && !pick.expressions && !pick.hands && !pick.emotions && pick.kinds === undefined
  const ids = (pick: LibraryPick, kind: LayerKind) => new Set(all(pick) ? changedIds(kind, draft) : pick[kind] ?? [])
  const keep = (pick: LibraryPick, kind: LayerKind) => {
    const chosen = ids(pick, kind)
    return { changed: (draft[kind] as Array<{ id: string }>).filter(x => !chosen.has(x.id)), removed: removedIn(kind, draft).filter(i => !chosen.has(i)), chosen }
  }
  const editor = (publishedAt: string | null = null) => ({ library, kinds, draft, publishedAt })
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const path = String(url).replace(/^\/api/, '')
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    calls.push(`${method} ${path}`)
    bodies.push({ call: `${method} ${path}`, body })
    let out: unknown = {}
    if (path === '/character-library/editor') out = editor()
    else if (path === '/character-library/draft' && method === 'PUT') { draft = body as CreatorLayer; out = draft }
    else if (path === '/character-library/publish' || path === '/character-library/discard') {
      const pick = body as LibraryPick
      const layer: CreatorLayer = { ...EMPTY_LAYER }
      let next: CreatorLayer = { ...draft }
      for (const kind of KINDS) {
        const { changed, removed, chosen } = keep(pick, kind)
        const removedKey = `removed${kind[0].toUpperCase()}${kind.slice(1)}` as 'removedParts'
        ;(layer as unknown as Record<string, unknown>)[kind] = (draft[kind] as Array<{ id: string }>).filter(x => chosen.has(x.id))
        layer[removedKey] = removedIn(kind, draft).filter(i => chosen.has(i))
        next = { ...next, [kind]: changed, [removedKey]: removed }
      }
      const withKinds = pick.kinds ?? all(pick)
      if (path === '/character-library/publish') { library = applyLayer(library, layer); if (withKinds && draft.kinds) kinds = draft.kinds }
      draft = withKinds ? { ...next, kinds: null } : next
      out = editor(path === '/character-library/publish' ? '2026-12-04T12:00:00Z' : null)
    } else if (path === '/character-library') out = library
    else if (path === '/item-kinds') out = { kinds }
    return { ok: true, status: 200, json: async () => out, text: async () => JSON.stringify(out) }
  })
  vi.stubGlobal('fetch', fn)
  return { fn, calls, bodies, get draft() { return draft }, get library() { return library }, get kinds() { return kinds } }
}
