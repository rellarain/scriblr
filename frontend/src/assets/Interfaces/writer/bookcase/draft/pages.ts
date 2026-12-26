import type { OutlineNode } from '../../../../../api/types'
import { chapterOf, chaptersOf, type OutlineIndex } from '../plot/assigning'

// What the Draft's page shows for what the Outline has chosen: the project's text until there is a book, a book (or an arc) with its chapters as headings, or one
// chapter. The text sits in the lowest level there is: a moment's is its own; any other node's is kept in a hidden free draft under it, made when it is first written.

// Where a text is kept: `momentId` null until it is made.
export interface TextAt { ownerId: string | null; chapterId: string; momentId: string | null }
export interface DraftRow {
  // The node the row is of (null: the project), and how deep it is in its chapter.
  node: OutlineNode | null
  depth: number
  // The text to write there; none on a row that only heads what is in it.
  text: TextAt | null
  // A text beside a lower level that appeared later (or a book's, beside its chapters): it shows only while it has words, to be cut into them.
  loose: boolean
}
export interface DraftPage { kind: 'none' | 'project' | 'part' | 'chapter'; of: OutlineNode | null; rows: DraftRow[]; chapterIds: string[]; loose: TextAt | null }

const freeUnder = (ix: OutlineIndex, id: string | null): OutlineNode | undefined => ix.nodes.find(n => n.freeDraft && n.parentId === id)

// The text of a node that has nothing under it (or the loose one of a node that has).
export function textOf(ix: OutlineIndex, node: OutlineNode): TextAt {
  // (The same rule as the backend's, storage/draft_homes.py: its chapter; with none above it, what it is in; else itself.)
  if (node.kind === 'moment') return { ownerId: node.id, chapterId: chapterOf(ix, node.id)?.id ?? node.parentId ?? node.id, momentId: node.id }
  return { ownerId: node.id, chapterId: chapterOf(ix, node.id)?.id ?? node.id, momentId: freeUnder(ix, node.id)?.id ?? null }
}
// The project's own text: kept under its own id.
export function projectText(ix: OutlineIndex): TextAt {
  const free = freeUnder(ix, null)
  return { ownerId: null, chapterId: free?.id ?? '', momentId: free?.id ?? null }
}

export function chapterRows(ix: OutlineIndex, chapter: OutlineNode): DraftRow[] {
  const out: DraftRow[] = []
  const walk = (node: OutlineNode, depth: number) => {
    const kids = ix.kids(node.id)
    out.push({ node, depth, text: kids.length ? null : textOf(ix, node), loose: false })
    if (kids.length && freeUnder(ix, node.id)) out.push({ node, depth, text: textOf(ix, node), loose: true })
    for (const kid of kids) walk(kid, depth + 1)
  }
  walk(chapter, 0)
  return out
}

export function draftPage(ix: OutlineIndex, pickedId: string | null): DraftPage {
  const none: DraftPage = { kind: 'none', of: null, rows: [], chapterIds: [], loose: null }
  const project = projectText(ix)
  const books = ix.nodes.some(n => n.kind === 'book')
  if (!books) return { kind: 'project', of: null, rows: [{ node: null, depth: 0, text: project, loose: false }], chapterIds: project.momentId ? [project.chapterId] : [], loose: null }
  const loose = project.momentId ? project : null
  const chain = ix.chain(pickedId)
  const chapter = chain.find(n => n.kind === 'chapter')
  if (chapter) return { kind: 'chapter', of: chapter, rows: chapterRows(ix, chapter), chapterIds: [chapter.id], loose }
  // A loose scene (the desk: written before it has a chapter) is a page of its own, kept under itself.
  const apart = chain.find(n => n.loose)
  if (apart) return { kind: 'part', of: apart, rows: chapterRows(ix, apart), chapterIds: [apart.id], loose }
  const part = chain.find(n => n.kind === 'arc' || n.kind === 'book')
  if (!part) return { ...none, loose, chapterIds: loose ? [loose.chapterId] : [] }
  const chapters = chaptersOf(ix, part.id), own = freeUnder(ix, part.id)
  const rows: DraftRow[] = [...(own || chapters.length === 0 ? [{ node: part, depth: 0, text: textOf(ix, part), loose: chapters.length > 0 }] : []), ...chapters.flatMap(c => chapterRows(ix, c))]
  return { kind: 'part', of: part, rows, chapterIds: [...(own ? [part.id] : []), ...chapters.map(c => c.id)], loose }
}

// How a text is known on the page, whatever it is kept under: by the node it is of.
export const textKey = (at: TextAt): string => at.ownerId ?? 'project'

// What each row of a page is called: a chapter by its number in its book, the others by their place in what they are in.
export function rowNames(ix: OutlineIndex, rows: DraftRow[]): Map<string, string> {
  const out = new Map<string, string>(), books = new Map<string | null, string[]>()
  for (const { node } of rows) {
    if (!node || out.has(node.id)) continue
    const name = node.kind.charAt(0).toUpperCase() + node.kind.slice(1)
    if (node.loose) { out.set(node.id, `Loose ${node.kind}`); continue }
    if (node.kind === 'chapter') {
      const book = ix.chain(node.id).find(n => n.kind === 'book')?.id ?? null
      if (!books.has(book)) books.set(book, chaptersOf(ix, book).map(n => n.id))
      out.set(node.id, `${name} ${books.get(book)!.indexOf(node.id) + 1}`)
    } else out.set(node.id, `${name} ${ix.kids(node.parentId).filter(n => n.kind === node.kind).findIndex(n => n.id === node.id) + 1}`)
  }
  return out
}
