// Structure guides (the Writer as a desk, D1; chosen and shown from D11): a named list of beats, each at a share of the book, laid over a book's
// chapters as markers. A guide is something to look at, never something to fill: nothing is made from it and nothing is checked against it.
// A project has one (settings.guideId), laid over each of its books; it comes from the built-in set here, the writer's own, or the admin's.

export interface GuideBeat {
  id: string
  name: string
  // Where in the book, as a share of its words (0 the first, 1 the last).
  at: number
  // A stretch rather than a point: where it ends.
  to?: number | null
  about?: string
}
export type GuideSource = 'built-in' | 'writer' | 'admin'
export interface Guide { id: string; name: string; about?: string; source: GuideSource; beats: GuideBeat[] }

export const MAX_GUIDE_BEATS = 40

const beat = (id: string, name: string, at: number, about: string, to?: number): GuideBeat => ({ id, name, at, to: to ?? null, about })

// The built-in set: the common shapes, in plain words. More come from the admin and from the writer.
export const BUILT_IN_GUIDES: Guide[] = [
  {
    id: 'three-acts', name: 'Three acts', source: 'built-in', about: 'A beginning, a middle twice as long, and an end.',
    beats: [
      beat('act-1', 'Act one', 0, 'Who, where, and what is wanted.', 0.25),
      beat('inciting', 'Something happens', 0.12, 'What sets the story going.'),
      beat('turn-1', 'First turn', 0.25, 'No going back.'),
      beat('act-2', 'Act two', 0.25, 'Trying, and what it costs.', 0.75),
      beat('midpoint', 'Midpoint', 0.5, 'What the story is really about comes into view.'),
      beat('turn-2', 'Second turn', 0.75, 'The worst of it.'),
      beat('act-3', 'Act three', 0.75, 'The last attempt, and what is left after.', 1),
      beat('climax', 'Climax', 0.9, 'The question is answered.'),
    ],
  },
  {
    id: 'four-parts', name: 'Four parts', source: 'built-in', about: 'Introduce, develop, turn, and bring together: a shape that needs no conflict.',
    beats: [
      beat('introduce', 'Introduction', 0, 'The people and the place.', 0.25),
      beat('develop', 'Development', 0.25, 'More of the same, deeper.', 0.5),
      beat('turn', 'Turn', 0.5, 'Something from outside that changes how it all looks.', 0.75),
      beat('together', 'Bringing together', 0.75, 'The first three parts seen as one.', 1),
    ],
  },
  {
    id: 'five-acts', name: 'Five acts', source: 'built-in', about: 'A rise to a turning point in the middle, and a fall from it.',
    beats: [
      beat('opening', 'Opening', 0, 'How things stand.', 0.15),
      beat('rise', 'Rise', 0.15, 'Things tighten.', 0.45),
      beat('height', 'Turning point', 0.45, 'The height of it: after this, the other way.', 0.55),
      beat('fall', 'Fall', 0.55, 'What the turning point set loose.', 0.85),
      beat('close', 'Close', 0.85, 'Where it comes to rest.', 1),
    ],
  },
  {
    id: 'seven-points', name: 'Seven points', source: 'built-in', about: 'The end first, then the opposite of it for a start, and five points between.',
    beats: [
      beat('hook', 'Hook', 0, 'The opposite of where it ends.'),
      beat('plot-turn-1', 'First plot turn', 0.25, 'The world changes.'),
      beat('pinch-1', 'First pinch', 0.375, 'Pressure: something goes wrong.'),
      beat('midpoint', 'Midpoint', 0.5, 'From reacting to acting.'),
      beat('pinch-2', 'Second pinch', 0.625, 'More pressure: all seems lost.'),
      beat('plot-turn-2', 'Second plot turn', 0.75, 'The last thing needed is found.'),
      beat('resolution', 'Resolution', 1, 'What it was all heading for.'),
    ],
  },
]

const clamp = (n: number) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0))

// A guide as it is kept: its beats named, inside the book, in order, a stretch ending after it starts, and not too many.
export function cleanGuide(guide: Guide): Guide {
  const beats = guide.beats
    .map(b => ({ ...b, name: b.name.trim(), at: clamp(b.at), to: b.to === null || b.to === undefined ? null : clamp(b.to) }))
    .filter(b => b.name)
    .map(b => ({ ...b, to: b.to !== null && b.to > b.at ? b.to : null }))
  // A stable sort: beats at the same place stay in the order they were written.
  beats.sort((a, b) => a.at - b.at)
  return { ...guide, name: guide.name.trim(), beats: beats.slice(0, MAX_GUIDE_BEATS) }
}

// The project's guide among those there are (none: no guide, or one that is gone).
export function guideOf(id: string | null | undefined, guides: readonly Guide[]): Guide | null {
  return id ? guides.find(g => g.id === id) ?? null : null
}

// A chapter and how much of the book it is: its words, or the words it is to have while it has none (the caller says which).
export interface Weighed { id: string; weight: number }
export interface Span { id: string; from: number; to: number }

// Each chapter's stretch of the book, as shares. A chapter with nothing to measure counts as an average one (as one, while none can be measured).
export function chapterSpans(chapters: readonly Weighed[]): Span[] {
  const measured = chapters.map(c => Math.max(0, c.weight || 0)).filter(w => w > 0)
  const average = measured.length ? measured.reduce((a, b) => a + b, 0) / measured.length : 1
  const weights = chapters.map(c => (c.weight > 0 ? c.weight : average))
  const total = weights.reduce((a, b) => a + b, 0)
  let from = 0
  return chapters.map((c, i) => {
    const to = i === chapters.length - 1 ? 1 : from + weights[i] / total
    const span = { id: c.id, from, to }
    from = to
    return span
  })
}

export interface Place { chapterId: string; within: number }
export interface Marker {
  beatId: string
  name: string
  // Its share of the book, the chapter that holds it, and how far into that chapter (0 to 1).
  share: number
  chapterId: string
  within: number
  // A stretch: where it ends.
  end: (Place & { share: number }) | null
}

function placeOf(spans: readonly Span[], share: number): Place {
  // The chapter whose stretch holds the share; the book's very end is the end of its last chapter.
  const span = spans.find(s => share >= s.from && share < s.to) ?? spans[spans.length - 1]
  const size = span.to - span.from
  return { chapterId: span.id, within: size > 0 ? Math.min(1, Math.max(0, (share - span.from) / size)) : 0 }
}

// The guide's beats laid over a book's chapters (none for a book with no chapters).
export function guideMarkers(guide: Guide, chapters: readonly Weighed[]): Marker[] {
  if (!chapters.length) return []
  const spans = chapterSpans(chapters)
  return cleanGuide(guide).beats.map(b => ({
    beatId: b.id,
    name: b.name,
    share: b.at,
    ...placeOf(spans, b.at),
    end: b.to === null || b.to === undefined ? null : { share: b.to, ...placeOf(spans, b.to) },
  }))
}

// The beats that begin in a chapter, and the stretches it is inside: what its row in the Outline's list and the Grid shows.
export function beatsIn(markers: readonly Marker[], spans: readonly Span[], chapterId: string): { starts: Marker[]; inside: Marker[] } {
  const span = spans.find(s => s.id === chapterId)
  if (!span) return { starts: [], inside: [] }
  const starts = markers.filter(m => m.chapterId === chapterId)
  // Inside a stretch: it began before this chapter and ends after this chapter begins.
  const inside = markers.filter(m => m.end && m.chapterId !== chapterId && m.share < span.from && m.end.share > span.from)
  return { starts, inside }
}
