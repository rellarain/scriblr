import { arrangeDrafts, type DraftPiece } from '../../../../../api/draftFetch'
import type { OutlineNodeKind } from '../../../../../api/types'
import { newId, type WriterWorkspace } from '../../useWriterWorkspace'
import { addable } from '../outline/levels'
import { chapterOf, type OutlineIndex } from '../plot/assigning'
import { partsOf } from './cuts'
import type { TextAt } from './pages'
import type { Drafts } from './useDrafts'

// Written text cut into rows of the outline: what is asked for, what it can be cut into, and the cutting itself. The words are moved on the server, all of them, with
// the pins and notes on them (backend storage/draft_arrange.py); then the outline gets its rows.

// The text of this node (null: the project's) into rows of this level. `seriesId`: where the book goes that the project's own text becomes.
// `headings`: the cuts offered first are at the headings alone (a text brought in, cut into chapters).
export interface CutAsk { ownerId: string | null; kind: OutlineNodeKind; seriesId?: string | null; headings?: boolean }

const LEVELS: Record<OutlineNodeKind, OutlineNodeKind[]> = { series: [], book: ['arc', 'chapter'], arc: ['chapter'], chapter: ['act', 'scene', 'moment'], act: ['scene', 'moment'], scene: ['moment'], moment: [] }
// The levels a node's text may be cut into: those it has already, else those under it, the ones the project uses first.
export function cutLevels(ix: OutlineIndex, ownerId: string | null, used: ReadonlySet<OutlineNodeKind>): OutlineNodeKind[] {
  const owner = ownerId ? ix.byId.get(ownerId) : null
  if (!owner) return ['chapter']
  const there = new Set(ix.kids(owner.id).map(n => n.kind)), all = LEVELS[owner.kind]
  if (there.size) return all.filter(k => there.has(k))
  const on = addable(owner.kind, used)
  return [...on, ...all.filter(k => !on.includes(k))]
}

export interface CutRow { id: string; momentId: string; chapterId: string; title: string }
export interface Cut { rows: CutRow[]; bookId: string | null; before: { at: TextAt & { momentId: string }; body: string; parts: string[] } }

// Cut a text before the paragraphs named. Nothing is changed when the server refuses.
export async function cutText(w: WriterWorkspace, drafts: Drafts, ix: OutlineIndex, ask: CutAsk, at: TextAt, cuts: Iterable<number>): Promise<Cut> {
  const projectId = w.activeProjectId
  if (!projectId || !at.momentId) throw new Error('There is no text to cut.')
  await drafts.flush()
  const momentId = at.momentId, chapterId = at.chapterId || momentId
  const body = drafts.body(momentId), parts = partsOf(body, cuts)
  const inChapter = chapterOf(ix, ask.ownerId)?.id
  const bookId = ask.ownerId ? null : newId('node')
  const rows: CutRow[] = parts.map(part => {
    const id = newId('node')
    return { id, momentId: ask.kind === 'moment' ? id : newId('node'), chapterId: inChapter ?? id, title: part.title }
  })
  const piece = (start: number, end: number): DraftPiece => ({ chapterId, momentId, start, end })
  // What becomes no one's text: a heading that is now a title, the scene break that was cut at.
  const leftOut: DraftPiece[] = []
  let to = 0
  for (const part of [...parts, { start: body.length, end: body.length }]) { if (body.slice(to, part.start).trim()) leftOut.push(piece(to, part.start)); to = part.end }
  const changed = await arrangeDrafts(projectId, rows.map((r, i) => ({ chapterId: r.chapterId, momentId: r.momentId, pieces: parts[i].end > parts[i].start ? [piece(parts[i].start, parts[i].end)] : [] })), leftOut)
  w.addCut(ask.ownerId, ask.kind, rows.map(r => ({ id: r.id, momentId: r.momentId, title: r.title })), momentId, bookId ? { id: bookId, title: w.activeProject?.title ?? '', parentId: ask.seriesId ?? null } : undefined)
  drafts.take(changed)
  await w.saveNow()
  return { rows, bookId, before: { at: { ...at, chapterId, momentId }, body, parts: parts.map(p => body.slice(p.start, p.end).trim()) } }
}

// The text put back as it was before a cut, with what has been written in its parts since. Not when something was put in them.
export async function putBack(w: WriterWorkspace, drafts: Drafts, ix: OutlineIndex, cut: Cut): Promise<boolean> {
  const projectId = w.activeProjectId
  if (!projectId || cut.rows.some(r => !ix.byId.has(r.id) || ix.kids(r.id).length > 0)) return false
  await drafts.flush()
  const { at, body, parts } = cut.before
  const untouched = cut.rows.every((r, i) => drafts.body(r.momentId).trim() === parts[i])
  const pieces = cut.rows.map(r => ({ chapterId: r.chapterId, momentId: r.momentId, start: 0, end: drafts.body(r.momentId).length })).filter(p => p.end > 0)
  const changed = await arrangeDrafts(projectId, [{ chapterId: at.chapterId, momentId: at.momentId, pieces }])
  w.joinRows(at.ownerId, [...cut.rows.map(r => r.id), ...(cut.bookId ? [cut.bookId] : [])], at.momentId)
  drafts.take(changed)
  // The headings and the scene breaks that went come back when nothing was written since.
  if (untouched) drafts.put(at, body)
  await Promise.all([w.saveNow(), drafts.flush()])
  return true
}
