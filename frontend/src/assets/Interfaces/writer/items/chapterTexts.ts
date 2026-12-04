import { useEffect, useSyncExternalStore } from 'react'
import { getChapterDraft } from '../../../../api/draftFetch'

// The draft text of a chapter (each moment's body), read for what only looks at it: the Outline's scene cards count the item names that are not recorded. Each chapter is
// read once while something shows it, and again a moment after anything is saved. A read that fails leaves what was there. (The Draft reads its open chapter itself.)

const RELOAD_DELAY_MS = 600
const texts = new Map<string, Record<string, string>>()
const loading = new Set<string>()
const users = new Map<string, number>()
const timers = new Map<string, ReturnType<typeof setTimeout>>()
let version = 0
const listeners = new Set<() => void>()
const emit = () => { version += 1; for (const l of listeners) l() }
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

async function load(projectId: string, chapterId: string): Promise<void> {
  const key = `${projectId}/${chapterId}`
  loading.add(key)
  try {
    const draft = await getChapterDraft(projectId, chapterId)
    texts.set(key, Object.fromEntries(Object.entries(draft.moments ?? {}).map(([id, m]) => [id, m.body ?? ''])))
  } catch {
    // What was there stays.
  }
  loading.delete(key)
  emit()
}

// The bodies of a chapter's moments (null until they are read).
export function useChapterTexts(projectId: string | null, chapterId: string | null): Record<string, string> | null {
  useSyncExternalStore(subscribe, () => version)
  useEffect(() => {
    if (!projectId || !chapterId) return
    const key = `${projectId}/${chapterId}`
    users.set(key, (users.get(key) ?? 0) + 1)
    if (!texts.has(key) && !loading.has(key)) void load(projectId, chapterId)
    const onChanged = () => {
      const old = timers.get(key)
      if (old) clearTimeout(old)
      timers.set(key, setTimeout(() => { timers.delete(key); if ((users.get(key) ?? 0) > 0) void load(projectId, chapterId) }, RELOAD_DELAY_MS))
    }
    window.addEventListener('scriblr:changed', onChanged)
    return () => { users.set(key, Math.max(0, (users.get(key) ?? 1) - 1)); window.removeEventListener('scriblr:changed', onChanged) }
  }, [projectId, chapterId])
  return projectId && chapterId ? texts.get(`${projectId}/${chapterId}`) ?? null : null
}

export function __resetChapterTextsForTests() {
  texts.clear(); loading.clear(); users.clear(); version = 0; listeners.clear()
  for (const t of timers.values()) clearTimeout(t)
  timers.clear()
}
