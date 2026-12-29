import { afterEach, describe, expect, it } from 'vitest'
import type { CharacterDoc, CharacterState, CreatorLook, OutlineNode, PlotNode, TimeMoment, TimeSystem } from '../../../../../api/types'
import { outlineNode, plotNode } from '../../../../../test/workspaceBackend'
import { momentKey, setStorySystems } from '../../storyTime'
import { withLimb } from '../creator/limbEnds'
import { choose, defaultLook, setColour } from '../creator/look'
import { renderLook } from '../creator/render'
import { starterLibrary } from '../creator/starterSet'
import { emptyStory, storyPoints } from '../story'
import { fieldId } from './areas'
import { FIRST, addFormLooking, editForm } from './forms'
import { GAP, LEFT, NARROW, WIDE, calloutsOf, chapterAt, lineupOf, rowsOf, standOf } from './lineupModel'
import { madePoints, syncSheet, wantedPoints } from './sync'

// The lineup on the story's timeline (R3): the columns and where each form stands, the rows of what changes under the floor, the callouts and the scale.

const lib = starterLibrary()
// A book of four chapters; the first has a scene.
const OUTLINE: OutlineNode[] = [
  outlineNode('book', 'book', null, 'Book'),
  outlineNode('ch1', 'chapter', 'book', 'Landfall', 0), outlineNode('sc1', 'scene', 'ch1', 'On the quay'),
  outlineNode('ch2', 'chapter', 'book', 'The wreck', 1), outlineNode('ch3', 'chapter', 'book', 'Adrift', 2), outlineNode('ch4', 'chapter', 'book', 'Home', 3),
]
const points = storyPoints(OUTLINE)
const chapters = points.filter(p => p.kind === 'chapter')
const base: CreatorLook = { ...defaultLook(), parts: { ...defaultLook().parts, hair: ['hair.shoulderwavy'], outer: ['outer.longcoat'] }, colours: { skin: '#e3b792', hair: '#8a3b1e', eyes: '#4f7a4a' }, partColours: { 'outer.longcoat': '#2f4a5a' } }
const docOf = (states: CharacterState[] = [], look: CreatorLook = base): CharacterDoc => ({ schemaVersion: 2, id: 'chr_ada', name: 'Ada Marsh', order: 0, updatedAt: '', creatorLook: look, ...emptyStory(), states })
const form = (id: string, at: string, extra: Partial<CharacterState> = {}): CharacterState => ({ id, at, storyTime: '', mood: '', goal: '', where: '', note: '', inventory: [], ...extra })
// Ada with a form at chapter 2 (her hair cropped, a scar) and one at chapter 4 (grey hair).
function story(): CharacterDoc {
  let doc = docOf([form('s1', 'ch2', { name: 'After the wreck' }), form('s2', 'ch4')])
  doc = editForm(doc, points, 's1', l => choose(choose(l, 'hair', 'hair.crop'), 'marks', 'marks.scar'))
  return editForm(doc, points, 's2', l => setColour(l, 'hair', '#8d8f93'))
}

afterEach(() => { setStorySystems([]) })

describe('the lineup\'s columns', () => {
  it('has a column for every chapter, in the story\'s order and numbered from one', () => {
    const line = lineupOf(story(), points, OUTLINE)
    expect(line.columns.map(c => [c.id, c.title, c.n])).toEqual([['ch1', 'Landfall', 1], ['ch2', 'The wreck', 2], ['ch3', 'Adrift', 3], ['ch4', 'Home', 4]])
  })

  it('is wide where a form begins and narrow elsewhere, each column starting where the one before ends', () => {
    const line = lineupOf(story(), points, OUTLINE)
    expect(line.columns.map(c => c.forms)).toEqual([[FIRST], ['s1'], [], ['s2']])
    expect(line.columns.map(c => c.w)).toEqual([WIDE, WIDE, NARROW, WIDE])
    expect(line.columns.map(c => c.x)).toEqual([LEFT, LEFT + WIDE, LEFT + 2 * WIDE, LEFT + 2 * WIDE + NARROW])
    expect(line.end).toBe(LEFT + 3 * WIDE + NARROW)
  })

  it('stands each form in the middle of the column of the chapter it begins at, the first form at the first chapter', () => {
    const line = lineupOf(story(), points, OUTLINE)
    expect(line.stood).toEqual([
      { form: FIRST, x: LEFT + WIDE / 2, group: 'story' },
      { form: 's1', x: LEFT + WIDE + WIDE / 2, group: 'story' },
      { form: 's2', x: LEFT + 2 * WIDE + NARROW + WIDE / 2, group: 'story' },
    ])
    expect([...line.chapterOf]).toEqual([[FIRST, 0], ['s1', 1], ['s2', 3]])
  })

  it('stands a form that begins at a scene in its chapter\'s column, which is as wide as its forms need', () => {
    const line = lineupOf(docOf([form('s1', 'sc1')]), points, OUTLINE)
    expect(line.columns[0]).toMatchObject({ id: 'ch1', forms: [FIRST, 's1'], w: 2 * WIDE })
    expect(line.columns.slice(1).map(c => c.w)).toEqual([NARROW, NARROW, NARROW])
    expect(line.stood).toEqual([{ form: FIRST, x: LEFT + WIDE / 2, group: 'story' }, { form: 's1', x: LEFT + WIDE + WIDE / 2, group: 'story' }])
  })

  it('is as wide as its columns and the forms after them, with a little room at the end', () => {
    const line = lineupOf(story(), points, OUTLINE)
    expect(line.width).toBe(line.end + 12)
  })

  it('stands a form with no point after the last column, as loose', () => {
    const line = lineupOf(docOf([form('s1', 'ch2'), form('s2', '')]), points, OUTLINE)
    expect(line.columns.map(c => c.forms)).toEqual([[FIRST], ['s1'], [], []])
    expect(line.stood.at(-1)).toEqual({ form: 's2', x: line.end + GAP / 2 + WIDE / 2, group: 'loose' })
    expect(line.width).toBe(line.end + GAP / 2 + WIDE + 12)
  })

  it('stands a form whose point is gone from the outline after the last column, as loose', () => {
    const line = lineupOf(docOf([form('s1', 'ch2'), form('s2', 'a-chapter-that-was-deleted')]), points, OUTLINE)
    expect(line.chapterOf.get('s2')).toBe(-1)
    expect(line.columns.map(c => c.forms)).toEqual([[FIRST], ['s1'], [], []])
    expect(line.stood.find(s => s.form === 's2')).toEqual({ form: 's2', x: line.end + GAP / 2 + WIDE / 2, group: 'loose' })
  })

  it('stands the forms outside the story last, after the loose ones', () => {
    let doc = docOf([form('s1', 'ch2'), form('s2', '')])
    const nine = addFormLooking(doc, points, 'At nine', choose(base, 'hair', 'hair.pigtails'))
    doc = addFormLooking(nine.doc, points, 'An idea', choose(base, 'hair', 'hair.afro')).doc
    const line = lineupOf(doc, points, OUTLINE)
    expect(line.stood.map(s => [s.form, s.group])).toEqual([[FIRST, 'story'], ['s1', 'story'], ['s2', 'loose'], ['s3', 'outside'], ['s4', 'outside']])
    const loose = line.end + GAP / 2 + WIDE / 2
    expect(line.stood.slice(2).map(s => s.x)).toEqual([loose, loose + WIDE / 2 + GAP + WIDE / 2, loose + WIDE / 2 + GAP + WIDE + WIDE / 2])
    expect(line.width).toBe(line.end + GAP / 2 + WIDE + GAP + 2 * WIDE + 12)
    // A form outside the story is in no column, and has no chapter.
    expect(line.columns.flatMap(c => c.forms)).toEqual([FIRST, 's1'])
    expect(line.chapterOf.has('s3')).toBe(false)
  })

  it('has no columns in a story with no chapters: the first form stands loose', () => {
    const line = lineupOf(docOf(), [], [])
    expect(line.columns).toEqual([])
    expect(line.end).toBe(LEFT)
    expect(line.stood).toEqual([{ form: FIRST, x: LEFT + GAP / 2 + WIDE / 2, group: 'loose' }])
  })
})

describe('the chapter a point of the story is in', () => {
  it('is a chapter itself, and a scene\'s chapter', () => {
    expect(['ch1', 'ch3', 'ch4'].map(id => chapterAt(id, chapters, points, OUTLINE))).toEqual([0, 2, 3])
    expect(chapterAt('sc1', chapters, points, OUTLINE)).toBe(0)
  })

  it('is none for no point', () => {
    expect(chapterAt('', chapters, points, OUTLINE)).toBe(-1)
  })

  it('is none for a point the outline no longer has', () => {
    expect(chapterAt('a-chapter-that-was-deleted', chapters, points, OUTLINE)).toBe(-1)
  })

  // A calendar of years of twelve months; each chapter is at the start of a year.
  const CAL = { id: 'std', name: 'Standard', units: [{ id: 'year', label: 'Year', kind: 'number', names: [], holds: 12 }, { id: 'month', label: 'Month', kind: 'number', names: [], start: 1 }], baseLength: 720 } as TimeSystem
  const at = (year: number, month = 1): TimeMoment => ({ system: 'std', values: { year, month } })
  const DATED: OutlineNode[] = [
    outlineNode('book', 'book', null, 'Book'),
    { ...outlineNode('ch1', 'chapter', 'book', 'One', 0), times: [at(1)] }, { ...outlineNode('ch2', 'chapter', 'book', 'Two', 1), times: [at(2)] }, { ...outlineNode('ch3', 'chapter', 'book', 'Three', 2), times: [at(3)] },
  ]

  it('is, for a moment, the last chapter that is not after it', () => {
    setStorySystems([CAL])
    const dated = storyPoints(DATED), datedChapters = dated.filter(p => p.kind === 'chapter')
    expect(chapterAt(momentKey(at(2, 6)), datedChapters, dated, DATED)).toBe(1)
    expect(chapterAt(momentKey(at(9)), datedChapters, dated, DATED)).toBe(2)
    // Before the first chapter there is none.
    expect(chapterAt(momentKey(at(0, 6)), datedChapters, dated, DATED)).toBe(-1)
  })

  it('puts a form that begins at a moment in that chapter\'s column', () => {
    setStorySystems([CAL])
    const dated = storyPoints(DATED)
    const line = lineupOf(docOf([form('s1', '', { time: at(2, 6) }), form('s0', '', { time: at(0, 6) })]), dated, DATED)
    expect(line.columns.map(c => c.forms)).toEqual([[FIRST], ['s1'], []])
    expect(line.stood.find(s => s.form === 's0')?.group).toBe('loose')
  })
})

describe('the rows of what changes', () => {
  const line: PlotNode = plotNode('pl', 'plotline', null, 'Ada Marsh', { characterId: 'chr_ada' })
  // The plotpoints the look makes, as the plot keeps them (sync.ts), and one of them placed in the outline.
  function sheetOf(doc: CharacterDoc): PlotNode[] {
    let k = 0
    return syncSheet([line], 'pl', wantedPoints(lib, doc, points), p => `${p}-${(k += 1)}`)
  }
  const made = (nodes: PlotNode[], f: string, area: string) => madePoints(nodes, 'pl').find(p => p.trait!.form === f && p.fieldId === fieldId(area))!
  const place = (nodes: PlotNode[], f: string, area: string, targets: string[], o: { told?: boolean; trait?: Partial<NonNullable<PlotNode['trait']>> } = {}): PlotNode[] => {
    const point = made(nodes, f, area)
    return nodes.map(n => (n.id !== point.id ? n : {
      ...n, trait: { ...n.trait!, ...o.trait },
      placements: targets.map(t => ({ id: `${n.id}@${t}`, targetId: t, paragraphIndex: null, awareness: null, ...(o.told === false ? { readerKnows: false } : {}) })),
    }))
  }
  const rows = (doc: CharacterDoc, nodes: PlotNode[] = []) => rowsOf(lib, doc, points, OUTLINE, lineupOf(doc, points, OUTLINE), nodes)
  const row = (doc: CharacterDoc, area: string, nodes: PlotNode[] = []) => rows(doc, nodes).find(r => r.area.id === area)!

  it('has a row only for an area a later form of the story changes, in the areas\' order', () => {
    expect(rows(story()).map(r => r.area.id)).toEqual(['marks', 'hairstyle', 'hair-colour'])
  })

  it('has no rows with no later form', () => {
    expect(rows(docOf())).toEqual([])
  })

  it('has no rows in a story with no chapters', () => {
    const doc = story()
    expect(rowsOf(lib, doc, [], [], lineupOf(doc, [], []))).toEqual([])
  })

  it('gives no row to what only a form outside the story changes', () => {
    const doc = addFormLooking(story(), points, 'At nine', choose(base, 'outer', null)).doc
    expect(rows(doc).map(r => r.area.id)).toEqual(['marks', 'hairstyle', 'hair-colour'])
  })

  it('draws a bar from each change to the chapter before the next, the last to the last chapter', () => {
    const doc = story()
    expect(row(doc, 'hairstyle').bars.map(b => [b.form, b.from, b.to])).toEqual([[FIRST, 0, 0], ['s1', 1, 3]])
    expect(row(doc, 'hair-colour').bars.map(b => [b.form, b.from, b.to])).toEqual([[FIRST, 0, 2], ['s2', 3, 3]])
  })

  it('says on each bar what the look is there, in the words of its plotpoint', () => {
    const doc = story()
    expect(row(doc, 'hair-colour').bars.map(b => b.text)).toEqual(['Auburn hair', 'Grey hair'])
    expect(row(doc, 'hairstyle').bars.map(b => b.text)).toEqual(wantedPoints(lib, doc, points).filter(w => w.area === 'hairstyle').map(w => w.title))
    // The first form has no marks: its bar has no words, the later form's says the scar.
    expect(row(doc, 'marks').bars.map(b => b.text)).toEqual(['', 'A scar'])
  })

  it('fills nothing while no plotpoint is placed', () => {
    const doc = story()
    for (const r of rows(doc, sheetOf(doc))) for (const b of r.bars) expect([b.said, b.hidden]).toEqual([[], false])
  })

  it('fills an area that holds on from the chapter its plotpoint is placed on to the end of its bar', () => {
    const doc = story()
    const nodes = place(sheetOf(doc), FIRST, 'hair-colour', ['ch2'])
    const [first, grey] = row(doc, 'hair-colour', nodes).bars
    expect(first.said).toEqual([[1, 2]])
    expect(grey.said).toEqual([])
  })

  it('fills an area that holds on from the start of its bar when it is said before the bar begins', () => {
    const doc = story()
    // The grey hair (from chapter 4) is foretold in chapter 2.
    const nodes = place(sheetOf(doc), 's2', 'hair-colour', ['ch2'])
    expect(row(doc, 'hair-colour', nodes).bars[1].said).toEqual([[3, 3]])
  })

  it('fills an area that holds only here in the chapters its plotpoint is placed on, joining chapters that follow each other', () => {
    const doc = story()
    const apart = place(sheetOf(doc), 's1', 'hairstyle', ['ch2', 'ch4'])
    expect(row(doc, 'hairstyle', apart).bars[1].said).toEqual([[1, 1], [3, 3]])
    const together = place(sheetOf(doc), 's1', 'hairstyle', ['ch3', 'ch2'])
    expect(row(doc, 'hairstyle', together).bars[1].said).toEqual([[1, 2]])
  })

  it('leaves out of a bar that holds only here a chapter outside it', () => {
    const doc = story()
    // The cropped hair's bar is chapters 2 to 4: said in chapter 1 too, only chapter 3 is filled.
    const nodes = place(sheetOf(doc), 's1', 'hairstyle', ['ch1', 'ch3'])
    expect(row(doc, 'hairstyle', nodes).bars[1].said).toEqual([[2, 2]])
  })

  it('reads a placement on a scene as its chapter', () => {
    const doc = story()
    const nodes = place(sheetOf(doc), FIRST, 'hairstyle', ['sc1'])
    expect(row(doc, 'hairstyle', nodes).bars[0].said).toEqual([[0, 0]])
  })

  it('follows a plotpoint\'s own word on how long it holds', () => {
    const doc = story()
    const here = place(sheetOf(doc), FIRST, 'hair-colour', ['ch2'], { trait: { holds: 'here' } })
    expect(row(doc, 'hair-colour', here).bars[0].said).toEqual([[1, 1]])
    const on = place(sheetOf(doc), 's1', 'hairstyle', ['ch2'], { trait: { holds: 'on' } })
    expect(row(doc, 'hairstyle', on).bars[1].said).toEqual([[1, 3]])
  })

  it('marks a bar hidden when its plotpoint is placed but the reader is not told', () => {
    const doc = story()
    const hidden = place(sheetOf(doc), 's1', 'marks', ['ch2'], { told: false })
    expect(row(doc, 'marks', hidden).bars.map(b => b.hidden)).toEqual([false, true])
    const told = place(sheetOf(doc), 's1', 'marks', ['ch2'])
    expect(row(doc, 'marks', told).bars.map(b => b.hidden)).toEqual([false, false])
  })

  it('does not mark a bar hidden when one of its placements tells the reader', () => {
    const doc = story()
    const scar = made(sheetOf(doc), 's1', 'marks')
    const nodes = sheetOf(doc).map(n => (n.id !== scar.id ? n : {
      ...n, placements: [{ id: 'a', targetId: 'ch2', paragraphIndex: null, awareness: null, readerKnows: false }, { id: 'b', targetId: 'ch3', paragraphIndex: null, awareness: null }],
    }))
    expect(row(doc, 'marks', nodes).bars[1].hidden).toBe(false)
  })

  it('counts only a plotpoint that follows the look: one the writer wrote in the same field fills nothing', () => {
    const doc = story()
    const mine = plotNode('mine', 'plotpoint', 'pl', 'Always tied back', { fieldId: fieldId('hairstyle'), trait: { form: FIRST }, placements: [{ id: 'x', targetId: 'ch1', paragraphIndex: null, awareness: null }] })
    expect(row(doc, 'hairstyle', [...sheetOf(doc), mine]).bars[0].said).toEqual([])
  })
})

describe('the callouts of a figure', () => {
  const texts = (look: CreatorLook) => calloutsOf(lib, look, 200).map(c => c.text)

  it('has none for a look with no small marks and every limb whole', () => {
    expect(calloutsOf(lib, base, 200)).toEqual([])
  })

  it('points out a scar and a mole, on the two sides of the face', () => {
    const marked = choose(choose(base, 'marks', 'marks.scar'), 'marks', 'marks.mole')
    const calls = calloutsOf(lib, marked, 200)
    expect(calls.map(c => [c.text, c.side])).toEqual([['scar', 1], ['mole', -1]])
  })

  it('gives freckles no callout', () => {
    expect(texts(choose(base, 'marks', 'marks.freckles'))).toEqual([])
    expect(texts(choose(choose(base, 'marks', 'marks.freckles'), 'marks', 'marks.scar'))).toEqual(['scar'])
  })

  it('gives the lines of an older face no callout', () => {
    const lined = ['marks.forehead', 'marks.crowsfeet', 'marks.undereye', 'marks.smilelines'].reduce((l, id) => choose(l, 'marks', id), base)
    expect(texts(lined)).toEqual([])
  })

  it('points out a limb that ends: an arm or a leg, on its side of the picture', () => {
    const arm: CreatorLook = { ...base, body: withLimb(base.body, 'armR', { at: 'below' }) }
    expect(calloutsOf(lib, arm, 200).map(c => [c.text, c.side])).toEqual([['arm ends', 1]])
    const leg: CreatorLook = { ...base, body: withLimb(base.body, 'legL', { at: 'below' }) }
    expect(calloutsOf(lib, leg, 200).map(c => [c.text, c.side])).toEqual([['leg ends', -1]])
  })

  it('names what is in a limb\'s place', () => {
    const blade: CreatorLook = { ...base, body: withLimb(base.body, 'legL', { at: 'below', device: 'blade' }) }
    expect(texts(blade)).toEqual(['running blade'])
  })

  it('places each callout inside the picture, in its own fractions', () => {
    const look: CreatorLook = { ...choose(base, 'marks', 'marks.scar'), body: withLimb(base.body, 'armR', { at: 'below' }) }
    const calls = calloutsOf(lib, look, 200)
    expect(calls).toHaveLength(2)
    for (const c of calls) { expect(c.x).toBeGreaterThan(0); expect(c.x).toBeLessThan(1); expect(c.y).toBeGreaterThan(0); expect(c.y).toBeLessThan(1) }
    // The scar is on the head, the wrist well below it.
    expect(calls[0].y).toBeLessThan(calls[1].y)
    // A drawing made already is used as it is.
    expect(calloutsOf(lib, look, 200, renderLook(lib, look))).toEqual(calls)
  })
})

describe('the height a row of figures is drawn to', () => {
  it('is never under two metres', () => {
    expect([standOf(0), standOf(120), standOf(170), standOf(196)]).toEqual([200, 200, 200, 200])
  })

  it('is the tallest with a little room, to the next ten', () => {
    expect([standOf(197), standOf(206), standOf(207), standOf(230)]).toEqual([210, 210, 220, 240])
  })
})
