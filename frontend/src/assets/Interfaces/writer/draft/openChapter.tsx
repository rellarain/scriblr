import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { useChapterDraft } from '../useChapterDraft'
import { usePublications } from '../usePublications'

// The open chapter's draft and publications, one copy shared by the project's Draft and Review consoles (the four consoles, R2): open side by
// side, what is typed in one is in the other at once, and a change made from elsewhere (draftInserts.ts) goes into the one draft that holds it.
// Kept by the project level around its header and consoles (the header's Save and Undo act on it: levels/WorkspaceSaveCluster.tsx), so typing
// re-draws only what reads it.
//
// It also keeps the free draft the Draft console shows instead of a chapter (the four consoles, R5): a book's (picked in the Draft's outline pane)
// or the project's (the whole page while there is no outline, or picked once an outline has grown beside it). Its text is kept under the book's id,
// or the project's free-draft moment's own id (one made up before the moment is, so the first key typed has somewhere to go).
export type ChapterDraft = ReturnType<typeof useChapterDraft>
export type ChapterPublications = ReturnType<typeof usePublications>
export type FreePick = { kind: 'book' | 'project'; id: string }
export interface OpenChapter {
  // The chapter `draft` and `pubs` are of (the workspace's open chapter).
  chapterId: string | null
  draft: ChapterDraft
  pubs: ChapterPublications
  // The free draft on the Draft console's page (`freeKey` its key), or null while the page is the open chapter's.
  free: ChapterDraft
  freeKey: string | null
  freeKind: FreePick['kind'] | null
  // The free draft picked in the outline pane (null: the open chapter); a chapter opened since puts the chapter back.
  freePick: FreePick | null
  setFreePick: (pick: FreePick | null) => void
}

const OpenChapterContext = createContext<OpenChapter | null>(null)

const newFreeId = () => `free-${Math.random().toString(36).slice(2, 10)}`

// What the provider needs from the workspace: the project, its open chapter, and the project's free draft (its moment at the root, if made, and
// whether there is any outline beside it; while the outline is still loading it is taken to have one, so no free draft is fetched for nothing).
export function openChapterProps(w: WriterWorkspace): { projectId: string | null; chapterId: string | null; projectFreeId: string | null; outlined: boolean } {
  const isRootFree = (n: WriterWorkspace['outlineNodes'][number]) => n.parentId === null && n.kind === 'moment' && !!n.freeDraft
  return {
    projectId: w.activeProjectId,
    chapterId: w.activeChapterId,
    projectFreeId: w.outlineNodes.find(isRootFree)?.id ?? null,
    outlined: w.outlineStatus !== 'idle' || w.outlineNodes.some(n => !isRootFree(n)),
  }
}

export function OpenChapterProvider({ projectId, chapterId, projectFreeId = null, outlined = true, children }: {
  projectId: string | null; chapterId: string | null; projectFreeId?: string | null; outlined?: boolean; children: ReactNode
}) {
  const draft = useChapterDraft(projectId, chapterId)
  const pubs = usePublications(projectId, chapterId)
  const [freePick, setFreePick] = useState<FreePick | null>(null)
  // The project's free draft's id before its moment is made.
  const [fresh] = useState(newFreeId)
  // A chapter opened (from the outline pane, the Outline's Write, a link) shows that chapter.
  useEffect(() => { if (chapterId) setFreePick(null) }, [chapterId])
  const pick: FreePick | null = !outlined ? { kind: 'project', id: projectFreeId ?? fresh } : freePick
  const free = useChapterDraft(projectId, pick?.id ?? null)
  return (
    <OpenChapterContext.Provider value={{ chapterId, draft, pubs, free, freeKey: pick?.id ?? null, freeKind: pick?.kind ?? null, freePick, setFreePick }}>
      {children}
    </OpenChapterContext.Provider>
  )
}

// The shared open chapter, or null outside a project level (a console drawn on its own then keeps its own: `WithOpenChapter`).
export function useOpenChapter(): OpenChapter | null {
  return useContext(OpenChapterContext)
}

// What `children` is given: the shared open chapter when it is this one, or one of its own for this chapter (none to share, or Review's own pick).
export function WithOpenChapter({ projectId, chapterId, children }: { projectId: string | null; chapterId: string; children: (open: OpenChapter) => ReactNode }) {
  const shared = useOpenChapter()
  if (shared && shared.chapterId === chapterId) return <>{children(shared)}</>
  return (
    <OpenChapterProvider projectId={projectId} chapterId={chapterId}>
      <OpenChapterContext.Consumer>{open => children(open!)}</OpenChapterContext.Consumer>
    </OpenChapterProvider>
  )
}

// The same for a whole console drawn with the workspace (the Draft console on its own, as in its tests): the shared one, or its own.
export function WithWorkspaceChapter({ w, children }: { w: WriterWorkspace; children: (open: OpenChapter) => ReactNode }) {
  const shared = useOpenChapter()
  if (shared) return <>{children(shared)}</>
  return (
    <OpenChapterProvider {...openChapterProps(w)}>
      <OpenChapterContext.Consumer>{open => children(open!)}</OpenChapterContext.Consumer>
    </OpenChapterProvider>
  )
}
