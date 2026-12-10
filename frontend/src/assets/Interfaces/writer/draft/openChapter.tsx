import { createContext, useContext, type ReactNode } from 'react'
import { useChapterDraft } from '../useChapterDraft'
import { usePublications } from '../usePublications'

// The open chapter's draft and publications, one copy shared by the project's Draft and Review consoles (the four consoles, R2): open side by
// side, what is typed in one is in the other at once, and a change made from elsewhere (draftInserts.ts) goes into the one draft that holds it.
// Kept by the project level around its consoles, so typing re-draws only what reads it.
export type ChapterDraft = ReturnType<typeof useChapterDraft>
export type ChapterPublications = ReturnType<typeof usePublications>
export interface OpenChapter { draft: ChapterDraft; pubs: ChapterPublications }

const OpenChapterContext = createContext<OpenChapter | null>(null)

export function OpenChapterProvider({ projectId, chapterId, children }: { projectId: string | null; chapterId: string | null; children: ReactNode }) {
  const draft = useChapterDraft(projectId, chapterId)
  const pubs = usePublications(projectId, chapterId)
  return <OpenChapterContext.Provider value={{ draft, pubs }}>{children}</OpenChapterContext.Provider>
}

// The shared open chapter, or null outside a project level (a console drawn on its own then keeps its own: `WithOpenChapter`).
export function useOpenChapter(): OpenChapter | null {
  return useContext(OpenChapterContext)
}

// What `children` is given: the shared open chapter, or one of its own for this chapter when there is none to share.
export function WithOpenChapter({ projectId, chapterId, children }: { projectId: string | null; chapterId: string; children: (open: OpenChapter) => ReactNode }) {
  const shared = useOpenChapter()
  if (shared) return <>{children(shared)}</>
  return (
    <OpenChapterProvider projectId={projectId} chapterId={chapterId}>
      <OpenChapterContext.Consumer>{open => children(open!)}</OpenChapterContext.Consumer>
    </OpenChapterProvider>
  )
}
