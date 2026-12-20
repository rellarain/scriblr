import type { OutlineNode, PlotNode } from '../../../../../api/types'
import { placementsOf } from '../../plotPlacement'
import { chaptersOf, type OutlineIndex } from './assigning'

// A plotline along the chapters of a book: its plotpoints in each (those on what is inside a chapter too), and where it is quiet longest: two or more chapters in
// a row without any, after its first one.
export interface Quiet { n: number; from: number; to: number }
export interface Thread { cells: PlotNode[][]; first: number; quiet: Quiet | null }

export function threadOf(ix: OutlineIndex, points: PlotNode[], chapters: OutlineNode[]): Thread {
  const at = new Map(chapters.map((c, i) => [c.id, i]))
  const cells: PlotNode[][] = chapters.map(() => [])
  for (const point of points) {
    const here = new Set<number>()
    for (const p of placementsOf(point)) { const i = at.get(ix.chain(p.targetId).find(n => n.kind === 'chapter')?.id ?? ''); if (i !== undefined) here.add(i) }
    for (const i of here) cells[i].push(point)
  }
  const first = cells.findIndex(c => c.length > 0)
  let quiet: Quiet | null = null
  for (let i = first < 0 ? cells.length : first + 1, run = 0; i < cells.length; i += 1) {
    run = cells[i].length ? 0 : run + 1
    if (run >= 2 && run > (quiet?.n ?? 0)) quiet = { n: run, from: i - run + 1, to: i }
  }
  return { cells, first, quiet }
}
export const quietSay = (t: Thread): string =>
  (t.first < 0 ? 'Not in this book yet' : t.quiet ? `Quiet for ${t.quiet.n} chapters: ${t.quiet.from + 1} to ${t.quiet.to + 1}` : 'Steady')

// The book whose chapters are followed: the one chosen, else the first.
export const bookFor = (ix: OutlineIndex, picked: string | null): OutlineNode | undefined => {
  const chosen = ix.chain(picked).find(n => n.kind === 'book')
  if (chosen) return chosen
  const walk = (id: string | null): OutlineNode | undefined => { for (const n of ix.kids(id)) { if (n.kind === 'book') return n; const inside = walk(n.id); if (inside) return inside } return undefined }
  return walk(ix.byId.get(picked ?? '')?.kind === 'series' ? picked : null)
}
export { chaptersOf }
