// A change to a whole chapter's draft on the backend (History's Restore) while the chapter is open in the Draft (bookcase/draft/useDrafts.ts registers it
// here): the open draft saves what it holds first, and reads the chapter again after.

export interface OpenDraft {
  // Save what it holds now.
  save: () => Promise<void>
  // Read the chapter from the backend again.
  reload: () => void
}
const open = new Map<string, OpenDraft>()
const key = (projectId: string, chapterId: string) => `${projectId}\u0000${chapterId}`

// An open chapter's draft, once it has loaded, until it closes (the returned function).
export function registerOpenDraft(projectId: string, chapterId: string, draft: OpenDraft): () => void {
  const k = key(projectId, chapterId)
  open.set(k, draft)
  return () => { if (open.get(k) === draft) open.delete(k) }
}

// The open draft reads the chapter again whether the change worked or not.
export async function changeChapterOnBackend<T>(projectId: string, chapterId: string, write: () => Promise<T>): Promise<T> {
  const k = key(projectId, chapterId)
  await open.get(k)?.save()
  try {
    return await write()
  } finally {
    open.get(k)?.reload()
  }
}
