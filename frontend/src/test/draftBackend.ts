import type { DraftPiece, DraftTarget } from '../api/draftFetch'
import type { DraftMark, NewMark } from '../api/marksApi'
import type { RevisionFlag } from '../assets/Interfaces/writer/schedule/scheduleApi'

// The draft's routes for `standInBackend` (its `answer`): the texts of chapters, read together, saved one by one and cut or joined, and the marks on them, which
// follow their text when it is cut. `texts` is by chapter, then by moment. The project's notes (revision flags) are kept too: made, changed, resolved, deleted.
export function draftBackend(texts: Record<string, Record<string, string>>, marks: DraftMark[] = [], flags: RevisionFlag[] = []) {
  const server = { texts: structuredClone(texts), marks: structuredClone(marks), flags: structuredClone(flags), asked: [] as string[] }
  const chapter = (id: string) => ({ chapterId: id, updatedAt: '', moments: Object.fromEntries(Object.entries(server.texts[id] ?? {}).map(([m, body]) => [m, { body, wordCount: body.split(/\s+/).filter(Boolean).length, updatedAt: '' }])) })
  const arrange = (targets: DraftTarget[], leftOut: DraftPiece[]) => {
    const pieces = [...targets.flatMap(t => t.pieces), ...leftOut]
    const before = new Map(pieces.map(p => [p.momentId, server.texts[p.chapterId]?.[p.momentId] ?? '']))
    const changed = new Set([...pieces.map(p => p.chapterId), ...targets.map(t => t.chapterId)])
    for (const p of pieces) delete server.texts[p.chapterId]?.[p.momentId]
    const moved = new Map<string, Partial<DraftMark>>()
    for (const t of targets) {
      let body = ''
      for (const p of t.pieces) {
        const words = before.get(p.momentId)!.slice(p.start, p.end), lead = words.length - words.trimStart().length, at = body ? body.length + 2 : 0
        body += (body ? '\n\n' : '') + words.trim()
        for (const m of server.marks) if (m.momentId === p.momentId && m.start >= p.start && m.start < p.end) moved.set(m.id, { chapterId: t.chapterId, momentId: t.momentId, start: at + m.start - p.start - lead, end: at + m.end - p.start - lead })
      }
      server.texts[t.chapterId] = { ...server.texts[t.chapterId], [t.momentId]: body }
    }
    server.marks = server.marks.map(m => ({ ...m, ...moved.get(m.id) }))
    return [...changed].map(chapter)
  }
  const answer = (path: string, method: string, init?: RequestInit): unknown => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    if (/\/(drafts|draft|marks)\b/.test(path) && method !== 'GET') server.asked.push(`${method} ${path.replace(/^\/projects\/[^/]+/, '')}`)
    const read = /\/drafts\?(.*)$/.exec(path)
    if (read) return new URLSearchParams(read[1]).getAll('chapter').map(chapter)
    if (path.endsWith('/drafts/arrange')) return arrange(body.targets, body.leftOut ?? [])
    const save = /\/draft\/chapter\/([^/]+)\/moment\/([^/]+)$/.exec(path)
    if (save && method === 'PUT') { server.texts[save[1]] = { ...server.texts[save[1]], [save[2]]: body.body }; return { outlineNodeId: save[2], body: body.body } }
    if (path.endsWith('/marks') && method === 'GET') return server.marks
    if (path.endsWith('/marks') && method === 'POST') {
      const made = { id: `mark-${server.marks.length + 1}`, text: '', value: 0, plotpointId: null, published: false, createdAt: '', resolvedAt: null, stale: false, snippet: (server.texts[(body as NewMark).chapterId]?.[(body as NewMark).momentId] ?? '').slice(body.start, body.end), ...body } as DraftMark
      server.marks = [...server.marks, made]
      return made
    }
    const one = /\/marks\/([^/]+)$/.exec(path)
    if (one && method === 'DELETE') { server.marks = server.marks.filter(m => m.id !== one[1]).map(m => (m.pairId === one[1] ? { ...m, pairId: null } : m)); return null }
    // (A set-up and its payoff each hold the other's id: a pair made frees whatever either was paired with before, and an empty id takes it apart.)
    if (one && method === 'PATCH') {
      const { pairId, resolved, ...rest } = body as { pairId?: string; resolved?: boolean } & Partial<DraftMark>, id = one[1]
      if (pairId !== undefined) server.marks = server.marks.map(m => (m.id === id ? { ...m, pairId: pairId || null } : pairId && m.id === pairId ? { ...m, pairId: id } : m.pairId === id || (pairId && m.pairId === pairId) ? { ...m, pairId: null } : m))
      server.marks = server.marks.map(m => (m.id === id ? { ...m, ...rest, ...(resolved !== undefined ? { resolvedAt: resolved ? '2026-01-02T00:00:00Z' : null } : {}) } : m))
      return server.marks.find(m => m.id === id) ?? null
    }
    if (path.includes('/analytics')) return { perChapter: [], perBook: [], nodeWordCounts: Object.fromEntries(Object.values(server.texts).flatMap(t => Object.entries(t).map(([m, text]) => [m, text.split(/\s+/).filter(Boolean).length]))) }
    const flag = /\/revision-flags(?:\/([^/?]+))?(?:\/(resolve|reopen))?(?:\?.*)?$/.exec(path)
    if (flag) {
      const [, id, act] = flag
      if (!id && method === 'GET') return path.includes('includeResolved=true') ? server.flags : server.flags.filter(f => !f.resolvedAt)
      if (!id) {
        const made = {
          id: `flag-${server.flags.length + 1}`, note: '', chapterId: null, momentId: null, start: 0, end: 0, stale: false, mergeWith: null, resolvedAt: null, outcome: '', tree: null, nodeId: null, title: '', became: '',
          snippet: body.scope === 'passage' ? (server.texts[body.chapterId]?.[body.momentId] ?? '').slice(body.start, body.end) : '', createdAt: new Date(Date.UTC(2026, 0, 2, 0, 0, server.flags.length)).toISOString(), ...body,
        } as RevisionFlag
        server.flags = [...server.flags, made]
        return made
      }
      if (method === 'DELETE') { server.flags = server.flags.filter(f => f.id !== id); return null }
      server.flags = server.flags.map(f => (f.id !== id ? f : act ? { ...f, resolvedAt: act === 'resolve' ? '2026-01-03T00:00:00Z' : null, outcome: act === 'resolve' ? body?.outcome ?? '' : '' } : { ...f, ...body }))
      return server.flags.find(f => f.id === id) ?? null
    }
    if (path.includes('/flags')) return []
    return undefined
  }
  return { server, answer }
}
