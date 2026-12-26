// What a project's measured goals read (lib/schedule/goals.ts, GoalFacts; roadmap GS7), gathered from its plot, its outline and its word counts.
//
// - Plotlines are every plotline; characters, items and places are the plotlines of the Character, Items and Setting elements. Each counts its
//   description, keywords, plotpoints and the chapters its plotpoints are placed in (a picture is not read here: it is an optional rule).
// - Chapters count their synopsis, the plotpoints placed in them or below, their places, their words (against their own goal) and their status
//   (idea 0, outlined 1, drafted 2, revised 3: as set by hand, else worked out roughly from the plotpoints and the words). Open revisions and
//   chapters read are not read here yet: they count as none.

import { toChapterStatus } from '../../lib/desk/unitStatus'
import { getOutline } from '../../api/outlineApi'
import { getPlot } from '../../api/plotApi'
import { getWordCounts, type WordCounts } from '../../api/draftFetch'
import type { ChapterStatus, OutlineTree, PlotNode, PlotTree } from '../../api/types'
import type { GoalFacts, Thing } from '../../lib/schedule/goals'

export interface Part { id: string; title: string }
export interface ProjectParts { categories: Array<Part & { element: string }>; elements: Part[]; books: Part[] }
export interface ProjectFacts { facts: GoalFacts; parts: ProjectParts }

const ELEMENT_TITLES: Record<string, string> = {
  character: 'Character', items: 'Items', setting: 'Setting', style: 'Style', conflict: 'Conflict', theme: 'Theme', custom: 'Custom',
}
const STATUS: Record<ChapterStatus, number> = { idea: 0, outlined: 1, drafted: 2, revised: 3 }

export function factsFrom(plot: PlotTree, outline: OutlineTree, words: WordCounts): ProjectFacts {
  const pNodes = new Map(plot.nodes.map(n => [n.id, n]))
  const oNodes = new Map(outline.nodes.map(n => [n.id, n]))
  const up = <N extends { parentId: string | null }>(map: Map<string, N>, id: string | null, test: (n: N) => boolean): N | null => {
    for (let n = id ? map.get(id) : undefined, k = 0; n && k < 64; n = n.parentId ? map.get(n.parentId) : undefined, k += 1) if (test(n)) return n
    return null
  }
  const chapterOf = (id: string) => up(oNodes, id, n => n.kind === 'chapter')
  const bookOf = (id: string) => up(oNodes, id, n => n.kind === 'book')
  const categoryOf = (n: PlotNode) => up(pNodes, n.parentId, x => x.kind === 'category')

  const points = plot.nodes.filter(n => n.kind === 'plotpoint')
  const pointsOf = new Map<string, PlotNode[]>()
  for (const p of points) if (p.parentId) pointsOf.set(p.parentId, [...(pointsOf.get(p.parentId) ?? []), p])
  // The chapters each plotpoint is placed in, and the plotpoints placed in each chapter.
  const placedIn = new Map<string, Set<string>>()
  const inChapter = new Map<string, number>()
  for (const p of points) {
    const chapters = new Set<string>()
    for (const pl of p.placements ?? []) { const c = chapterOf(pl.targetId); if (c) chapters.add(c.id) }
    placedIn.set(p.id, chapters)
    for (const c of chapters) inChapter.set(c, (inChapter.get(c) ?? 0) + 1)
  }

  const plotlines: Thing[] = []
  const byElement: Record<string, Thing[]> = { character: [], items: [], setting: [] }
  for (const n of plot.nodes.filter(x => x.kind === 'plotline' || x.kind === 'place')) {
    const category = categoryOf(n)
    // (A place is Setting's, ST3.)
    const element = n.kind === 'place' ? 'setting' : category?.element ?? 'custom'
    const mine = pointsOf.get(n.id) ?? []
    const chapters = new Set(mine.flatMap(p => [...(placedIn.get(p.id) ?? [])]))
    const thing: Thing = {
      id: n.id, title: n.title, categoryId: category?.id ?? null, elementId: element,
      values: { description: n.body.trim() ? 1 : 0, keywords: n.keywords.length, plotpoints: mine.length, chapters: chapters.size, assigned: chapters.size ? 1 : 0 },
    }
    plotlines.push(thing)
    if (byElement[element]) byElement[element].push(thing)
  }

  const chapters: Thing[] = outline.nodes.filter(n => n.kind === 'chapter').map(n => {
    const w = words.chapters[n.id] ?? 0
    const goal = n.wordCountGoal ?? null
    const pts = inChapter.get(n.id) ?? 0
    const below = outline.nodes.some(x => x.parentId === n.id && x.kind !== 'moment')
    const worked = goal && w >= goal ? 2 : pts > 0 || below ? 1 : 0
    return {
      id: n.id, title: n.title, bookId: bookOf(n.id)?.id ?? null, wordGoal: goal,
      values: {
        description: n.synopsis.trim() ? 1 : 0, plotpoints: pts, place: (n.placeIds?.length ?? 0) + (n.location?.trim() ? 1 : 0), words: w,
        status: toChapterStatus(n.status) ? STATUS[toChapterStatus(n.status)!] : worked, revisions: 0, read: 0,
      },
    }
  })

  const books = outline.nodes.filter(n => n.kind === 'book').sort(byOrder)
  const categories = plot.nodes.filter(n => n.kind === 'category').sort(byOrder)
  const elements = [...new Set(categories.map(c => c.element ?? 'custom'))]
  return {
    facts: {
      plotlines, characters: byElement.character, items: byElement.items, places: byElement.setting, chapters,
      words: Object.values(words.books).reduce((a, b) => a + b, 0) || Object.values(words.chapters).reduce((a, b) => a + b, 0),
      wordsByBook: { ...words.books },
    },
    parts: {
      categories: categories.map(c => ({ id: c.id, title: c.title || 'A category', element: c.element ?? 'custom' })),
      elements: elements.map(e => ({ id: e, title: ELEMENT_TITLES[e] ?? e })),
      books: books.map(b => ({ id: b.id, title: b.title || 'A book' })),
    },
  }
}

const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order

/** A project's facts, read from the backend. */
export async function loadFacts(projectId: string): Promise<ProjectFacts> {
  const [plot, outline, words] = await Promise.all([getPlot(projectId), getOutline(projectId), getWordCounts(projectId)])
  return factsFrom(plot, outline, words)
}
