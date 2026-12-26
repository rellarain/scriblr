import { describe, expect, it } from 'vitest'
import { BUILT_IN_GUIDES, MAX_GUIDE_BEATS, beatsIn, chapterSpans, cleanGuide, guideMarkers, guideOf, type Guide } from './guides'

const guide = (beats: Guide['beats']): Guide => ({ id: 'g', name: ' Mine ', source: 'writer', beats })
const four = ['c1', 'c2', 'c3', 'c4'].map(id => ({ id, weight: 1000 }))

describe('structure guides', () => {
  it('has a built-in set that is already as a guide is kept', () => {
    expect(BUILT_IN_GUIDES.map(g => g.id)).toEqual(['three-acts', 'four-parts', 'five-acts', 'seven-points'])
    for (const g of BUILT_IN_GUIDES) {
      expect(cleanGuide(g)).toEqual({ ...g, beats: [...g.beats].sort((a, b) => a.at - b.at) })
      expect(new Set(g.beats.map(b => b.id)).size).toBe(g.beats.length)
      expect(g.source).toBe('built-in')
    }
  })

  it('keeps a guide’s beats named, inside the book and in order', () => {
    const kept = cleanGuide(guide([
      { id: 'b', name: ' End ', at: 4 },
      { id: 'x', name: '   ', at: 0.2 },
      { id: 'a', name: 'Start', at: -1, to: 0.3 },
      { id: 'c', name: 'Backwards', at: 0.6, to: 0.4 },
      { id: 'd', name: 'Lost', at: Number.NaN },
    ]))
    expect(kept.name).toBe('Mine')
    expect(kept.beats).toEqual([
      { id: 'a', name: 'Start', at: 0, to: 0.3 },
      { id: 'd', name: 'Lost', at: 0, to: null },
      { id: 'c', name: 'Backwards', at: 0.6, to: null },
      { id: 'b', name: 'End', at: 1, to: null },
    ])
    const many = guide(Array.from({ length: MAX_GUIDE_BEATS + 5 }, (_, i) => ({ id: `b${i}`, name: `Beat ${i}`, at: i / 100 })))
    expect(cleanGuide(many).beats).toHaveLength(MAX_GUIDE_BEATS)
  })

  it('finds the project’s guide, or none', () => {
    expect(guideOf('four-parts', BUILT_IN_GUIDES)?.name).toBe('Four parts')
    expect(guideOf('gone', BUILT_IN_GUIDES)).toBeNull()
    expect(guideOf(null, BUILT_IN_GUIDES)).toBeNull()
  })

  it('gives each chapter its stretch of the book by its words', () => {
    expect(chapterSpans([{ id: 'a', weight: 1000 }, { id: 'b', weight: 3000 }])).toEqual([{ id: 'a', from: 0, to: 0.25 }, { id: 'b', from: 0.25, to: 1 }])
    // A chapter with nothing to measure counts as an average one; with none measured, each as one.
    // (1,000, an average 2,000, and 3,000 of 6,000.)
    const tos = chapterSpans([{ id: 'a', weight: 1000 }, { id: 'b', weight: 0 }, { id: 'c', weight: 3000 }]).map(s => s.to)
    expect(tos[0]).toBeCloseTo(1 / 6)
    expect(tos[1]).toBeCloseTo(0.5)
    expect(tos[2]).toBe(1)
    expect(chapterSpans([{ id: 'a', weight: 0 }, { id: 'b', weight: 0 }]).map(s => s.to)).toEqual([0.5, 1])
    expect(chapterSpans([])).toEqual([])
  })

  it('lays a guide’s beats over the chapters', () => {
    const markers = guideMarkers(guideOf('seven-points', BUILT_IN_GUIDES) as Guide, four)
    expect(markers.map(m => [m.name, m.chapterId, m.within])).toEqual([
      ['Hook', 'c1', 0], ['First plot turn', 'c2', 0], ['First pinch', 'c2', 0.5], ['Midpoint', 'c3', 0], ['Second pinch', 'c3', 0.5],
      ['Second plot turn', 'c4', 0], ['Resolution', 'c4', 1],
    ])
    expect(guideMarkers(BUILT_IN_GUIDES[0], [])).toEqual([])
  })

  it('moves the markers as the chapters grow', () => {
    const midpoint = (chapters: Array<{ id: string; weight: number }>) => guideMarkers(BUILT_IN_GUIDES[3], chapters).find(m => m.beatId === 'midpoint')
    expect(midpoint(four)).toMatchObject({ chapterId: 'c3', within: 0 })
    const grown = midpoint([{ id: 'c1', weight: 6000 }, { id: 'c2', weight: 1000 }, { id: 'c3', weight: 1000 }])
    expect(grown?.chapterId).toBe('c1')
    expect(grown?.within).toBeCloseTo(2 / 3)
  })

  it('says where a stretch ends, and which chapters are inside it', () => {
    const acts = guideOf('three-acts', BUILT_IN_GUIDES) as Guide
    const markers = guideMarkers(acts, four), spans = chapterSpans(four)
    const act2 = markers.find(m => m.beatId === 'act-2')
    expect(act2).toMatchObject({ chapterId: 'c2', within: 0, end: { chapterId: 'c4', within: 0, share: 0.75 } })
    expect(markers.find(m => m.beatId === 'act-3')?.end).toEqual({ chapterId: 'c4', within: 1, share: 1 })

    expect(beatsIn(markers, spans, 'c1').starts.map(m => m.beatId)).toEqual(['act-1', 'inciting'])
    expect(beatsIn(markers, spans, 'c2')).toMatchObject({ starts: [{ beatId: 'turn-1' }, { beatId: 'act-2' }], inside: [] })
    expect(beatsIn(markers, spans, 'c3')).toMatchObject({ starts: [{ beatId: 'midpoint' }], inside: [{ beatId: 'act-2' }] })
    expect(beatsIn(markers, spans, 'nowhere')).toEqual({ starts: [], inside: [] })
  })
})
