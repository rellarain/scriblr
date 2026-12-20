import type { ShelfGroup } from '../../outlineTree'

// A book moved one place along the shelf by the keys: past the last of its series it goes into what stands next (and the other way).
export function spineStep(groups: ShelfGroup[], bookId: string, by: -1 | 1): { parentId: string | null; beforeId: string | null } | null {
  const g = groups.findIndex(x => x.books.some(b => b.id === bookId))
  if (g < 0) return null
  const ids = groups[g].books.map(b => b.id), i = ids.indexOf(bookId), to = i + by
  if (to >= 0 && to < ids.length) return { parentId: groups[g].series?.id ?? null, beforeId: by < 0 ? ids[to] : ids[to + 1] ?? (groups[g].series ? null : afterLoose(groups, g)) }
  const next = groups[g + by]
  if (!next) return groups[g].series ? { parentId: null, beforeId: by < 0 ? groups[g].series!.id : null } : null
  // Out of one series straight into the next, or beside the loose books there.
  if (next.series) return { parentId: next.series.id, beforeId: by > 0 ? next.books[0]?.id ?? null : null }
  return { parentId: null, beforeId: by > 0 ? next.books[0].id : groups[g].series?.id ?? null }
}
// What stands after a run of loose books at the top (the next series), so the last of them stays before it.
const afterLoose = (groups: ShelfGroup[], g: number): string | null => groups[g + 1]?.series?.id ?? null
