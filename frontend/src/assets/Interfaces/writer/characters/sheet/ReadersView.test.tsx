import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { CharacterDoc, CharacterState, CreatorLook, OutlineNode, PlotNode, PlotPlacement } from '../../../../../api/types'
import { outlineNode, plotNode } from '../../../../../test/workspaceBackend'
import { cmOf } from '../creator/figure'
import { withLimb } from '../creator/limbEnds'
import { bodyOf, choose, defaultLook, setColour } from '../creator/look'
import { starterLibrary } from '../creator/starterSet'
import { emptyStory, storyPoints } from '../story'
import { LOOK_AREAS, areaOf, fieldId, hasSomething, sameIn } from './areas'
import { FIRST, editForm, lookOfForm } from './forms'
import { ReadersView } from './ReadersView'
import { madePoints, syncSheet, wantedPoints } from './sync'

// Readers' versions (R3): what a reader might see by a point of the story. What the story has told them is the same in each version; the rest is rolled for each.

// (Every roll draws five versions and the writer's own: slow in jsdom.)
vi.setConfig({ testTimeout: 30000 })

const lib = starterLibrary()
const OUTLINE: OutlineNode[] = [
  outlineNode('book', 'book', null, 'Book'),
  outlineNode('ch1', 'chapter', 'book', 'Landfall', 0), outlineNode('sc1', 'scene', 'ch1', 'On the quay'),
  outlineNode('ch2', 'chapter', 'book', 'The wreck', 1), outlineNode('ch3', 'chapter', 'book', 'Adrift', 2), outlineNode('ch4', 'chapter', 'book', 'Home', 3),
]
const points = storyPoints(OUTLINE)
// Ada: shoulder-length auburn hair, green eyes, a long coat; no beard, no marks.
const BASE: CreatorLook = { ...defaultLook(), parts: { ...defaultLook().parts, hair: ['hair.shoulderwavy'], outer: ['outer.longcoat'] }, colours: { skin: '#e3b792', hair: '#8a3b1e', eyes: '#4f7a4a' }, partColours: { 'outer.longcoat': '#2f4a5a' } }
const ada = (states: CharacterState[] = [], look: CreatorLook = BASE): CharacterDoc => ({ schemaVersion: 2, id: 'chr_ada', name: 'Ada Marsh', order: 0, updatedAt: '', creatorLook: look, ...emptyStory(), states })
const form = (id: string, at: string, extra: Partial<CharacterState> = {}): CharacterState => ({ id, at, storyTime: '', mood: '', goal: '', where: '', note: '', inventory: [], ...extra })
const line: PlotNode = plotNode('pl', 'plotline', null, 'Ada Marsh', { characterId: 'chr_ada' })
const area = (id: string) => areaOf(id)!

// The plotpoints her look makes, as the plot keeps them; `place` puts one of them in the outline, `lock` locks one by hand.
function sheetOf(doc: CharacterDoc): PlotNode[] {
  let k = 0
  return madePoints(syncSheet([line], 'pl', wantedPoints(lib, doc, points), p => `${p}-${(k += 1)}`), 'pl')
}
const on = (targetId: string, extra: Partial<PlotPlacement> = {}): PlotPlacement => ({ id: `at-${targetId}`, targetId, paragraphIndex: null, awareness: null, ...extra })
const of = (nodes: PlotNode[], areaId: string, f = FIRST) => nodes.find(p => p.trait!.form === f && p.fieldId === fieldId(areaId))!
const place = (nodes: PlotNode[], areaId: string, placements: PlotPlacement[], f = FIRST): PlotNode[] => { const p = of(nodes, areaId, f); return nodes.map(n => (n.id === p.id ? { ...n, placements } : n)) }
const lock = (nodes: PlotNode[], areaId: string): PlotNode[] => { const p = of(nodes, areaId); return nodes.map(n => (n.id === p.id ? { ...n, trait: { ...n.trait!, lock: true } } : n)) }

function open(doc: CharacterDoc = ada(), nodes: PlotNode[] = sheetOf(doc)) {
  const onTake = vi.fn<[CreatorLook], void>()
  const onBack = vi.fn()
  const view = render(<ReadersView library={lib} doc={doc} points={points} outline={OUTLINE} nodes={nodes} onTake={onTake} onBack={onBack} />)
  const user = userEvent.setup()
  // The five versions' looks, read by taking each one over.
  const versions = async (): Promise<CreatorLook[]> => {
    const list: CreatorLook[] = []
    for (let n = 1; n <= 5; n += 1) { await user.click(screen.getByRole('button', { name: `Take reader ${n}\u2019s version over` })); list.push(onTake.mock.calls.at(-1)![0]) }
    return list
  }
  return { ...view, onTake, onBack, user, versions }
}
const told = () => within(screen.getByRole('region', { name: 'What the reader has been told' }))
const theirs = () => within(screen.getByRole('region', { name: 'What is the reader\u2019s to imagine' }))
const imagined = () => (theirs().getByText(/,/).textContent ?? '').split(', ')
const by = () => screen.getByRole('combobox', { name: 'What the reader has been told by' })
// The areas of a look that have something to speak of: what the meter counts.
const has = (look: CreatorLook) => LOOK_AREAS.filter(a => hasSomething(look, a))

describe('readers\' versions of a character', () => {
  it('shows the writer\'s own and five readers\' versions', () => {
    open()
    expect(screen.getByText('Readers\u2019 versions of Ada Marsh')).toBeInTheDocument()
    const yours = screen.getByLabelText('Ada Marsh, as you have them')
    expect(within(yours).getByRole('img', { name: 'Ada Marsh, yours' })).toBeInTheDocument()
    expect(within(yours).getByText('Yours')).toBeInTheDocument()
    expect(within(yours).getByText(`${Math.round(cmOf(bodyOf(BASE)))} cm`)).toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: /^A reader\u2019s version, \d$/ }).map(i => i.getAttribute('aria-label'))).toEqual([1, 2, 3, 4, 5].map(n => `A reader\u2019s version, ${n}`))
    for (let n = 1; n <= 5; n += 1) expect(screen.getByText(`Reader ${n}`)).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Take reader \d\u2019s version over$/ })).toHaveLength(5)
  })

  it('goes back to the lineup with its button', async () => {
    const { user, onBack } = open()
    await user.click(screen.getByRole('button', { name: 'Back to the lineup' }))
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('asks what the reader has been told by the story\'s last chapter, until another point is chosen', () => {
    open()
    expect(by()).toHaveValue('ch4')
  })

  it('says what stays the same in every version even when the story has not said it', () => {
    open()
    expect(screen.getByText(/their age, their height and build; and no beard is given to someone who has none/)).toBeInTheDocument()
  })
})

describe('with nothing of the look placed in the story', () => {
  it('says the reader has been told nothing yet', () => {
    open()
    expect(told().getByText(/^Nothing yet\./)).toBeInTheDocument()
    expect(told().queryByRole('list')).not.toBeInTheDocument()
  })

  it('counts none of the look\'s areas as pinned down', () => {
    open()
    const all = has(BASE).length
    expect(all).toBeGreaterThan(10)
    expect(screen.getByRole('img', { name: `0 of ${all} areas pinned down` })).toBeInTheDocument()
    expect(screen.getByText(`0 of ${all} areas pinned down`)).toBeInTheDocument()
  })

  it('counts only the areas the look has something in: no facial hair, no marks, no dress, no accessories', () => {
    open()
    const ids = has(BASE).map(a => a.id)
    for (const none of ['facial-hair', 'marks', 'dress', 'accessories', 'limbs', 'emotion']) expect(ids).not.toContain(none)
    for (const some of ['eyes', 'hairstyle', 'hair-colour', 'outerwear', 'stance']) expect(ids).toContain(some)
  })

  it('rolls each reader a different version', async () => {
    const { versions } = open()
    const list = await versions()
    expect(new Set(list.map(l => JSON.stringify(l))).size).toBe(5)
    for (const l of list) expect(sameIn(l, BASE, area('hair-colour')) && sameIn(l, BASE, area('eyes')) && sameIn(l, BASE, area('hairstyle'))).toBe(false)
  })

  it('leaves everything but the body to the reader', () => {
    open()
    expect(imagined()).toEqual(has(BASE).filter(a => !['build', 'height', 'age'].includes(a.id)).map(a => a.name))
  })
})

describe('what is the same in every version, said or not', () => {
  it('is their age and their height', async () => {
    const tall: CreatorLook = { ...BASE, body: { ...BASE.body, age: 'older', cm: 188 } }
    const { versions } = open(ada([], tall))
    for (const l of await versions()) expect([l.body.age, cmOf(bodyOf(l))]).toEqual(['older', 188])
  })

  it('is their build', async () => {
    const stocky: CreatorLook = { ...BASE, body: { ...BASE.body, weight: 0.5, muscle: 0.4, shoulders: 1.12 } }
    const { versions } = open(ada([], stocky))
    for (const l of await versions()) expect(sameIn(l, stocky, area('build'))).toBe(true)
  })

  it('leaves the build, the height and the age out of what is the reader\'s to imagine', () => {
    open()
    const names = imagined()
    for (const kept of ['Build', 'Height', 'Age']) expect(names).not.toContain(kept)
    for (const open of ['Skin', 'Eyes', 'Hairstyle', 'Hair colour', 'Top']) expect(names).toContain(open)
  })

  it('gives no beard to someone who has none', async () => {
    const { versions } = open()
    for (const l of await versions()) expect(l.parts.facialHair ?? []).toEqual([])
  })

  it('does not show readers a limb that ends until the story says so', async () => {
    const look: CreatorLook = { ...BASE, body: withLimb(BASE.body, 'armR', { at: 'below' }) }
    const doc = ada([], look)
    const untold = open(doc)
    for (const l of await untold.versions()) expect(l.body.limbs ?? {}).toEqual({})
    untold.unmount()
    const said = open(doc, place(sheetOf(doc), 'limbs', [on('ch1')]))
    for (const l of await said.versions()) expect(l.body.limbs).toEqual(look.body.limbs)
  })
})

describe('a plotpoint of the look placed on a chapter, the reader told', () => {
  const doc = ada()
  const nodes = () => place(sheetOf(doc), 'hair-colour', [on('ch1')])

  it('makes that area the same in all five versions', async () => {
    const { versions } = open(doc, nodes())
    const list = await versions()
    for (const l of list) expect(l.colours.hair).toBe('#8a3b1e')
    for (const l of list) expect(sameIn(l, BASE, area('hair-colour'))).toBe(true)
    // The rest is still each reader's own.
    expect(new Set(list.map(l => JSON.stringify(l.parts))).size).toBe(5)
  })

  it('lists it under what the reader has been told, by its area and its words', () => {
    open(doc, nodes())
    const items = told().getAllByRole('listitem')
    expect(items).toHaveLength(1)
    expect(items[0]).toHaveTextContent('Hair colour Auburn hair')
    expect(told().queryByText(/^Nothing yet\./)).not.toBeInTheDocument()
  })

  it('counts it as pinned down, and takes it out of what is the reader\'s to imagine', () => {
    open(doc, nodes())
    expect(screen.getByRole('img', { name: `1 of ${has(BASE).length} areas pinned down` })).toBeInTheDocument()
    expect(imagined()).not.toContain('Hair colour')
    expect(imagined()).toContain('Hairstyle')
  })

  it('lists what is told in the areas\' order, however the plotpoints are kept', () => {
    const many = place(place(place(sheetOf(doc), 'shoes', [on('ch4')]), 'hair-colour', [on('ch1')]), 'eyes', [on('ch2')])
    open(doc, [...many].reverse())
    expect(told().getAllByRole('listitem').map(li => li.querySelector('b')?.textContent)).toEqual(['Eyes', 'Hair colour', 'Shoes'])
    expect(screen.getByRole('img', { name: `3 of ${has(BASE).length} areas pinned down` })).toBeInTheDocument()
  })

  it('pins down only the parts the plotpoint states', async () => {
    const eyes = place(sheetOf(doc), 'eyes', [on('ch1')]).map(n => (n.fieldId === fieldId('eyes') ? { ...n, trait: { ...n.trait!, stated: ['colour'] } } : n))
    const { versions } = open(doc, eyes)
    const list = await versions()
    for (const l of list) expect(l.colours.eyes).toBe('#4f7a4a')
    expect(new Set(list.map(l => JSON.stringify(l.parts.eyes))).size).toBeGreaterThan(1)
  })
})

describe('what does not count with readers', () => {
  const doc = ada()

  it('is a plotpoint locked by hand and not placed', async () => {
    const { versions } = open(doc, lock(sheetOf(doc), 'hair-colour'))
    expect(told().getByText(/^Nothing yet\./)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: `0 of ${has(BASE).length} areas pinned down` })).toBeInTheDocument()
    expect(imagined()).toContain('Hair colour')
    expect((await versions()).some(l => l.colours.hair !== '#8a3b1e')).toBe(true)
  })

  it('is a plotpoint placed where the reader is not told', async () => {
    const { versions } = open(doc, place(sheetOf(doc), 'hair-colour', [on('ch1', { readerKnows: false })]))
    expect(told().getByText(/^Nothing yet\./)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: `0 of ${has(BASE).length} areas pinned down` })).toBeInTheDocument()
    expect((await versions()).some(l => l.colours.hair !== '#8a3b1e')).toBe(true)
  })

  it('is a plotpoint the writer wrote in the area, placed or not', () => {
    const mine = plotNode('mine', 'plotpoint', 'pl', 'Always tied back', { fieldId: fieldId('hairstyle'), trait: { form: FIRST }, placements: [on('ch4')] })
    open(doc, [...sheetOf(doc), mine])
    expect(told().getByText(/^Nothing yet\./)).toBeInTheDocument()
  })
})

describe('the point of the story the reader has read to', () => {
  const doc = ada()

  it('leaves out what is told only after it', async () => {
    const { user } = open(doc, place(sheetOf(doc), 'hair-colour', [on('ch3')]))
    expect(told().getAllByRole('listitem')).toHaveLength(1)
    await user.selectOptions(by(), 'ch2')
    expect(told().getByText(/^Nothing yet\./)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: `0 of ${has(BASE).length} areas pinned down` })).toBeInTheDocument()
    await user.selectOptions(by(), 'ch3')
    expect(told().getAllByRole('listitem')).toHaveLength(1)
  })

  it('counts what holds only where it is placed there alone: a hairstyle said in chapter 1 is not known by chapter 3', async () => {
    const { user } = open(doc, place(sheetOf(doc), 'hairstyle', [on('ch1')]))
    expect(by()).toHaveValue('ch4')
    expect(told().getByText(/^Nothing yet\./)).toBeInTheDocument()
    await user.selectOptions(by(), 'ch1')
    expect(told().getByRole('listitem')).toHaveTextContent(/^Hairstyle /)
  })

  it('shows the writer\'s own as they are in the form the story has reached', async () => {
    // From chapter 3 on she is grey, and the story says so there.
    let later = ada([form('s1', 'ch3', { name: 'Years on' })])
    later = editForm(later, points, 's1', l => setColour(choose(l, 'hair', 'hair.crop'), 'hair', '#8d8f93'))
    const nodes = place(sheetOf(later), 'hair-colour', [on('ch3')], 's1')
    const { user, versions } = open(later, nodes)
    expect(told().getByRole('listitem')).toHaveTextContent('Hair colour Grey hair')
    for (const l of await versions()) expect(l.colours.hair).toBe('#8d8f93')
    expect(lookOfForm(later, points, 's1').colours.hair).toBe('#8d8f93')
    // By chapter 2 she is not grey yet, and nothing has been said.
    await user.selectOptions(by(), 'ch2')
    expect(told().getByText(/^Nothing yet\./)).toBeInTheDocument()
  })
})

describe('rolling again', () => {
  it('gives the readers other versions', async () => {
    const { user, versions } = open()
    const before = await versions()
    await user.click(screen.getByRole('button', { name: 'Roll again' }))
    const after = await versions()
    for (const l of after) expect(before.map(b => JSON.stringify(b))).not.toContain(JSON.stringify(l))
  })

  it('keeps what the reader has been told as it is', async () => {
    const doc = ada()
    const { user, versions } = open(doc, place(sheetOf(doc), 'hair-colour', [on('ch1')]))
    await user.click(screen.getByRole('button', { name: 'Roll again' }))
    for (const l of await versions()) expect(l.colours.hair).toBe('#8a3b1e')
    expect(told().getAllByRole('listitem')).toHaveLength(1)
  })
})

describe('taking a reader\'s version over', () => {
  it('hands over that version\'s look, once', async () => {
    const { user, onTake } = open()
    await user.click(screen.getByRole('button', { name: 'Take reader 3\u2019s version over' }))
    expect(onTake).toHaveBeenCalledTimes(1)
    const look = onTake.mock.calls[0][0]
    expect(look.parts.eyes?.length).toBe(1)
    expect(typeof look.colours.skin).toBe('string')
    expect(look.body.age).toBe(BASE.body.age)
  })

  it('hands over a different look for each reader', async () => {
    const { user, onTake } = open()
    await user.click(screen.getByRole('button', { name: 'Take reader 1\u2019s version over' }))
    await user.click(screen.getByRole('button', { name: 'Take reader 4\u2019s version over' }))
    expect(JSON.stringify(onTake.mock.calls[0][0])).not.toBe(JSON.stringify(onTake.mock.calls[1][0]))
  })

  it('hands over the same look when the same reader is taken twice', async () => {
    const { user, onTake } = open()
    await user.click(screen.getByRole('button', { name: 'Take reader 2\u2019s version over' }))
    await user.click(screen.getByRole('button', { name: 'Take reader 2\u2019s version over' }))
    expect(onTake.mock.calls[0][0]).toEqual(onTake.mock.calls[1][0])
  })
})

describe('with every area of the look said', () => {
  it('leaves the reader nothing to imagine: every version is the writer\'s own', async () => {
    const doc = ada()
    // Everything is said in the last chapter, where the reader has read to.
    const nodes = sheetOf(doc).map(n => ({ ...n, placements: [on('ch4')] }))
    const { versions } = open(doc, nodes)
    const all = has(BASE).length
    expect(screen.getByRole('img', { name: `${all} of ${all} areas pinned down` })).toBeInTheDocument()
    expect(theirs().getByText('Nothing: every area of the look has been said.')).toBeInTheDocument()
    expect(told().getAllByRole('listitem')).toHaveLength(all)
    for (const l of await versions()) for (const a of has(BASE)) expect(sameIn(l, BASE, a)).toBe(true)
  })
})
