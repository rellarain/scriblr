import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { getGuides, putWriterGuides, type KeptGuide, type OfferedGuides } from '../../../../../api/guidesApi'
import { BUILT_IN_GUIDES, beatsIn, chapterSpans, cleanGuide, guideMarkers, guideOf, type Guide, type Marker, type Weighed } from '../../../../../lib/desk/guides'

// The guides a project can choose from (the Writer as a desk, D11): the built-in set, the admin's published ones and the writer's own. The last
// two are read from the server once and kept here for every part that shows them (the Outline's picker and markers, the Grid, the cards, the
// writer's settings); the writer's own are saved from the writer's settings, and every part follows.

let offered: { writer: Guide[]; admin: Guide[] } = { writer: [], admin: [] }
let asked = false
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
const take = (got: OfferedGuides | null | undefined) => {
  offered = {
    writer: (Array.isArray(got?.writer) ? got!.writer : []).map(g => ({ ...g, source: 'writer' as const })),
    admin: (Array.isArray(got?.admin) ? got!.admin : []).map(g => ({ ...g, source: 'admin' as const })),
  }
  listeners.forEach(fn => fn())
}

export function loadGuides(again = false): void {
  if (asked && !again) return
  asked = true
  getGuides().then(take, () => { asked = false })
}

const kept = ({ id, name, about, beats }: Guide): KeptGuide => ({ id, name, about: about ?? '', beats: beats.map(b => ({ id: b.id, name: b.name, at: b.at, to: b.to ?? null, about: b.about ?? '' })) })

// The writer's own guides, replaced: shown at once, and as the server kept them when it answers.
export function saveWriterGuides(guides: Guide[]): Promise<void> {
  offered = { ...offered, writer: guides.map(g => ({ ...cleanGuide(g), source: 'writer' as const })) }
  listeners.forEach(fn => fn())
  return putWriterGuides(guides.map(kept)).then(take)
}

export interface Guides { all: Guide[]; builtIn: Guide[]; writer: Guide[]; admin: Guide[] }
export function useGuides(): Guides {
  const now = useSyncExternalStore(subscribe, () => offered)
  useEffect(() => loadGuides(), [])
  return useMemo(() => ({ all: [...BUILT_IN_GUIDES, ...now.admin, ...now.writer], builtIn: BUILT_IN_GUIDES, writer: now.writer, admin: now.admin }), [now])
}

// A book under the project's guide: the guide, and for each chapter the beats that begin in it and the stretches it is inside.
export interface BookGuide {
  guide: Guide
  at: (chapterId: string) => { starts: Marker[]; inside: Marker[] }
  // A beat in words, for a tip: its name, what it is, and where in the book.
  says: (marker: Marker) => string
}

const pct = (share: number) => `${Math.round(share * 100)}%`

export function useBookGuide(guideId: string | null | undefined, chapters: readonly Weighed[]): BookGuide | null {
  const { all } = useGuides()
  const guide = guideOf(guideId, all)
  const key = chapters.map(c => `${c.id}:${c.weight}`).join()
  return useMemo(() => {
    if (!guide || !chapters.length) return null
    const spans = chapterSpans(chapters), markers = guideMarkers(guide, chapters)
    const about = new Map(guide.beats.map(b => [b.id, b.about ?? '']))
    return {
      guide,
      at: (chapterId: string) => beatsIn(markers, spans, chapterId),
      says: (m: Marker) => `${m.name}${about.get(m.beatId) ? `: ${about.get(m.beatId)}` : ''} (${m.end ? `${pct(m.share)} to ${pct(m.end.share)}` : `at ${pct(m.share)}`} of the book, by its words)`,
    }
  }, [guide, key]) // eslint-disable-line react-hooks/exhaustive-deps
}

export function __resetGuidesForTests(): void { offered = { writer: [], admin: [] }; asked = false; listeners.clear() }
