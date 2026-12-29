import { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CreatorLook } from '../../../../../api/types'
import type { Change } from '../CreatorSection'
import { cmOf } from '../creator/figure'
import { bodyOf, defaultLook } from '../creator/look'
import { starterLibrary } from '../creator/starterSet'
import { LOOK_AREAS, OTHER, areaOf, sameIn, type Area } from './areas'
import { Brainstorm } from './Brainstorm'
import { KEEP_SETS, areasOfSet } from './rolls'

// Brainstorming (R3): six candidates beside the character, rolled at once; Keep, a few words and Roll again steer the roll; a whole candidate or one of its
// areas is taken by pressing it or by dragging it onto the character.

// (Every roll draws six candidates and the character: slow in jsdom.)
vi.setConfig({ testTimeout: 30000 })

const lib = starterLibrary()
// Ada, sitting and happy on a tile of her own: a candidate brings none of those three.
const ADA: CreatorLook = {
  ...defaultLook(), parts: { ...defaultLook().parts, hair: ['hair.shoulderwavy'], outer: ['outer.longcoat'] }, colours: { skin: '#e3b792', hair: '#8a3b1e', eyes: '#4f7a4a' },
  partColours: { 'outer.longcoat': '#2f4a5a' }, tile: '#cfe0dc', pose: 'sitting', emotion: { id: 'happy', level: 5, variation: 'A' },
}
// Everything of a look a candidate brings: every area but the stance and the emotion, and the look's other colours.
const WHOLE: Area[] = [...LOOK_AREAS.filter(a => a.set !== 'pose-and-emotion'), OTHER]
const area = (id: string) => areaOf(id)!

// (The roll's number comes from Math.random: one number, so each run of a test rolls the same candidates.)
beforeEach(() => { vi.spyOn(Math, 'random').mockReturnValue(0.4242) })
afterEach(() => { vi.restoreAllMocks() })

interface Options { look?: CreatorLook; first?: boolean; formName?: string; held?: Map<string, string[]> }
function open(o: Options = {}) {
  const look = o.look ?? ADA
  const change = vi.fn<Parameters<Change>, void>()
  const onBack = vi.fn()
  const view = render(<Brainstorm library={lib} name="Ada Marsh" formName={o.formName ?? 'At the start'} first={o.first ?? true} look={look} held={o.held ?? new Map()} change={change} onBack={onBack} />)
  const user = userEvent.setup()
  // What the last take makes of the character's look.
  const result = (): CreatorLook => change.mock.calls.at(-1)![0](look)
  // A candidate's look, read by taking it whole (the stance, the emotion and the tile stay the character's).
  const candidate = async (n: number): Promise<CreatorLook> => { await user.click(screen.getByRole('button', { name: `Take candidate ${n} whole` })); return result() }
  const all = async (): Promise<CreatorLook[]> => { const list: CreatorLook[] = []; for (let n = 1; n <= 6; n += 1) list.push(await candidate(n)); return list }
  return { ...view, look, change, onBack, user, result, candidate, all }
}
const yours = () => screen.getByLabelText('Ada Marsh, as they are')
const keep = (name: string) => within(screen.getByRole('group', { name: 'Keep, and roll the rest' })).getByRole('button', { name })
const same = (a: CreatorLook, b: CreatorLook, areas: readonly Area[]) => areas.every(x => sameIn(a, b, x))
// What a drag carries from where it starts to where it is dropped.
function carried() {
  const data = new Map<string, string>()
  return { setData: (type: string, value: string) => { data.set(type, value) }, getData: (type: string) => data.get(type) ?? '', get types() { return [...data.keys()] }, effectAllowed: 'none', dropEffect: 'none' }
}

describe('brainstorming a character', () => {
  it('shows the character as they are and six candidates', () => {
    open()
    expect(screen.getByText('Brainstorming Ada Marsh')).toBeInTheDocument()
    expect(within(yours()).getByRole('img', { name: 'Ada Marsh now' })).toBeInTheDocument()
    expect(within(yours()).getByText('Ada Marsh')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Candidate \d: see its areas$/ })).toHaveLength(6)
    expect(screen.getAllByRole('button', { name: /^Take candidate \d whole$/ }).map(b => b.getAttribute('aria-label'))).toEqual([1, 2, 3, 4, 5, 6].map(n => `Take candidate ${n} whole`))
    for (let n = 1; n <= 6; n += 1) expect(screen.getByText(`Candidate ${n}`)).toBeInTheDocument()
  })

  it('names the form that is brainstormed when it is a later one', () => {
    open({ first: false, formName: 'After the wreck' })
    expect(screen.getByText('Brainstorming Ada Marsh: After the wreck')).toBeInTheDocument()
  })

  it('draws every candidate, each different from the character and from the others', async () => {
    const { container, all, look } = open()
    const figures = [...container.querySelectorAll('.shCand:not(.shCand--yours) .shCandFig svg')]
    expect(figures).toHaveLength(6)
    for (const svg of figures) expect(svg.querySelectorAll('path').length).toBeGreaterThan(20)
    const list = await all()
    expect(new Set(list.map(l => JSON.stringify(l))).size).toBe(6)
    for (const l of list) expect(same(l, look, WHOLE)).toBe(false)
  })

  it('says how tall the character and each candidate is', async () => {
    const { container, all, look } = open()
    expect(within(yours()).getByText(`${Math.round(cmOf(bodyOf(look)))} cm`)).toBeInTheDocument()
    const list = await all()
    const said = [...container.querySelectorAll('.shCand:not(.shCand--yours)')].map(c => within(c as HTMLElement).getByText(/^\d+ cm$/).textContent)
    expect(said).toEqual(list.map(l => `${Math.round(cmOf(bodyOf(l)))} cm`))
  })

  it('goes back with its button', async () => {
    const { user, onBack } = open()
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(onBack).toHaveBeenCalledTimes(1)
  })
})

describe('rolling again', () => {
  it('makes six other candidates', async () => {
    const { user, all } = open()
    const before = await all()
    await user.click(screen.getByRole('button', { name: 'Roll again' }))
    const after = await all()
    expect(after).toHaveLength(6)
    for (const l of after) expect(before.map(b => JSON.stringify(b))).not.toContain(JSON.stringify(l))
  })

  it('closes the list of a candidate\'s areas', async () => {
    const { user } = open()
    await user.click(screen.getByRole('button', { name: 'Candidate 3: see its areas' }))
    expect(screen.getByRole('region', { name: 'The areas of candidate 3' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Roll again' }))
    expect(screen.queryByRole('region', { name: /^The areas of candidate/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Candidate 3: see its areas' })).toHaveAttribute('aria-pressed', 'false')
  })
})

describe('keeping a general area', () => {
  it('offers the body, the face, the hair and the clothes, none kept for the first form', () => {
    open()
    const chips = within(screen.getByRole('group', { name: 'Keep, and roll the rest' })).getAllByRole('button')
    expect(chips.map(c => [c.textContent, c.getAttribute('aria-pressed')])).toEqual([['Body', 'false'], ['Face', 'false'], ['Hair', 'false'], ['Clothes', 'false']])
  })

  it('starts a later form with the body and the face kept', async () => {
    const { all, look } = open({ first: false, formName: 'After the wreck' })
    expect(['Body', 'Face', 'Hair', 'Clothes'].map(n => keep(n).getAttribute('aria-pressed'))).toEqual(['true', 'true', 'false', 'false'])
    for (const l of await all()) expect(same(l, look, [...areasOfSet('body'), ...areasOfSet('face')])).toBe(true)
  })

  it.each(KEEP_SETS.map(s => [s] as const))('keeps the %s as the character has it in every candidate, and rolls the rest', async set => {
    const { user, all, look } = open()
    const name = { body: 'Body', face: 'Face', hair: 'Hair', clothes: 'Clothes' }[set]
    // Not kept, the candidates differ from the character there.
    expect((await all()).some(l => !same(l, look, areasOfSet(set)))).toBe(true)
    await user.click(keep(name))
    expect(keep(name)).toHaveAttribute('aria-pressed', 'true')
    const kept = await all()
    for (const l of kept) expect(same(l, look, areasOfSet(set))).toBe(true)
    // The rest is still rolled: no candidate is the character again.
    for (const l of kept) expect(same(l, look, WHOLE)).toBe(false)
  })

  it('lets a kept area go again', async () => {
    const { user, all, look } = open()
    await user.click(keep('Hair'))
    await user.click(keep('Hair'))
    expect(keep('Hair')).toHaveAttribute('aria-pressed', 'false')
    expect((await all()).some(l => !same(l, look, areasOfSet('hair')))).toBe(true)
  })
})

describe('a few words to steer the roll', () => {
  const words = () => screen.getByRole('textbox', { name: 'A few words to steer the roll' })
  const said = () => screen.getByRole('status')
  // (Every letter typed rolls six candidates again: a phrase is pasted in, as one change.)
  const paste = async (user: ReturnType<typeof userEvent.setup>, text: string) => { await user.click(words()); await user.paste(text) }

  it('says, with no words, what every candidate has in common', () => {
    open()
    expect(said()).toHaveTextContent('What is placed in the story or locked by hand is the same in every candidate.')
  })

  it('says back the words it understood', async () => {
    const { user } = open()
    await paste(user, 'old sailor, tall, weathered')
    expect(words()).toHaveValue('old sailor, tall, weathered')
    expect(said()).toHaveTextContent('Understood: old, tall, weathered.')
  })

  it('says the roll is free when it knows none of the words', async () => {
    const { user } = open()
    await user.type(words(), 'zephyr')
    expect(said()).toHaveTextContent('None of these words is one the roll knows; it rolls freely.')
  })

  it('obeys the words it understood in every candidate', async () => {
    const { user, all, look } = open()
    await paste(user, 'old, tall, red-haired, glasses')
    expect(said()).toHaveTextContent('Understood: old, tall, red-haired, glasses.')
    for (const l of await all()) {
      expect(l.body.age).toBe('older')
      expect(cmOf(bodyOf(l))).toBeGreaterThan(cmOf(bodyOf(look)))
      expect((l.parts.accessory ?? []).some(id => /glasses/.test(id))).toBe(true)
    }
  })

  it('lets a kept area win over the words', async () => {
    const { user, all, look } = open()
    await user.click(keep('Body'))
    await paste(user, 'old, tall')
    for (const l of await all()) expect([l.body.age, cmOf(bodyOf(l))]).toEqual([look.body.age, cmOf(bodyOf(look))])
  })
})

describe('taking a candidate whole', () => {
  it('changes the look once, as one step', async () => {
    const { user, change } = open()
    await user.click(screen.getByRole('button', { name: 'Take candidate 2 whole' }))
    expect(change).toHaveBeenCalledTimes(1)
    expect(typeof change.mock.calls[0][0]).toBe('function')
  })

  it('gives the character the candidate\'s body, face, hair and clothes', async () => {
    const { candidate, look } = open()
    const taken = await candidate(2)
    expect(same(taken, look, WHOLE)).toBe(false)
    for (const set of KEEP_SETS) expect(same(taken, look, areasOfSet(set))).toBe(false)
  })

  it('keeps the character\'s stance, emotion and tile', async () => {
    const { candidate, look } = open()
    const taken = await candidate(2)
    expect([taken.pose, taken.emotion, taken.expression, taken.tile]).toEqual([look.pose, look.emotion, look.expression, look.tile])
    expect(same(taken, look, [area('stance'), area('emotion')])).toBe(true)
  })

  it('takes a different look from each candidate', async () => {
    const { candidate } = open()
    expect(JSON.stringify(await candidate(1))).not.toBe(JSON.stringify(await candidate(5)))
  })
})

describe('a candidate\'s areas', () => {
  const list = (n: number) => within(screen.getByRole('region', { name: `The areas of candidate ${n}` }))
  const offered = (n: number) => list(n).getAllByRole('button').map(b => b.getAttribute('aria-label'))

  it('are listed when the candidate is pressed, and put away when it is pressed again', async () => {
    const { user } = open()
    const pick = screen.getByRole('button', { name: 'Candidate 2: see its areas' })
    expect(screen.queryByRole('region', { name: /^The areas of candidate/ })).not.toBeInTheDocument()
    await user.click(pick)
    expect(pick).toHaveAttribute('aria-pressed', 'true')
    expect(list(2).getByText('From candidate 2')).toBeInTheDocument()
    await user.click(pick)
    expect(pick).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('region', { name: /^The areas of candidate/ })).not.toBeInTheDocument()
  })

  it('are one candidate\'s at a time', async () => {
    const { user } = open()
    await user.click(screen.getByRole('button', { name: 'Candidate 2: see its areas' }))
    await user.click(screen.getByRole('button', { name: 'Candidate 4: see its areas' }))
    expect(screen.getAllByRole('region', { name: /^The areas of candidate/ })).toHaveLength(1)
    expect(list(4).getByText('From candidate 4')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Candidate 2: see its areas' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('are the four general areas, each with its areas that differ from the character\'s', async () => {
    const { user, candidate, look } = open()
    const from = await candidate(2)
    await user.click(screen.getByRole('button', { name: 'Candidate 2: see its areas' }))
    const expected = KEEP_SETS.flatMap(set => [
      `Take the ${set} of candidate 2`,
      ...areasOfSet(set).filter(a => !sameIn(from, look, a)).map(a => `Take the ${a.name.toLowerCase()} of candidate 2`),
    ])
    expect(offered(2)).toEqual(expected)
    // Something of each general area differs, so there is something to take.
    expect(expected.length).toBeGreaterThan(8)
  })

  it('leave out an area that is the same as the character\'s', async () => {
    // Her eyes' colour and shape and her hair's colour are held: every candidate has them as she does.
    const { user } = open({ held: new Map([['eyes', ['shape', 'colour']], ['hair-colour', ['colour']]]) })
    await user.click(screen.getByRole('button', { name: 'Candidate 2: see its areas' }))
    expect(offered(2)).not.toContain('Take the eyes of candidate 2')
    expect(offered(2)).not.toContain('Take the hair colour of candidate 2')
    expect(offered(2)).toContain('Take the hairstyle of candidate 2')
  })

  it('say so when a whole general area is the same, and its chip cannot be pressed', async () => {
    const { user } = open()
    await user.click(keep('Face'))
    await user.click(screen.getByRole('button', { name: 'Candidate 2: see its areas' }))
    expect(list(2).getByRole('button', { name: 'Take the face of candidate 2' })).toBeDisabled()
    expect(list(2).getByText('The same as Ada Marsh\u2019s.')).toBeInTheDocument()
    for (const a of areasOfSet('face')) expect(offered(2)).not.toContain(`Take the ${a.name.toLowerCase()} of candidate 2`)
    expect(list(2).getByRole('button', { name: 'Take the hair of candidate 2' })).toBeEnabled()
  })

  it('give the character just the area that is pressed', async () => {
    const { user, candidate, change, result, look } = open()
    const from = await candidate(2)
    await user.click(screen.getByRole('button', { name: 'Candidate 2: see its areas' }))
    change.mockClear()
    await user.click(list(2).getByRole('button', { name: 'Take the hairstyle of candidate 2' }))
    expect(change).toHaveBeenCalledTimes(1)
    const taken = result()
    expect(sameIn(taken, from, area('hairstyle'))).toBe(true)
    expect(sameIn(taken, look, area('hairstyle'))).toBe(false)
    expect(same(taken, look, WHOLE.filter(a => a.id !== 'hairstyle'))).toBe(true)
    expect([taken.pose, taken.emotion, taken.tile]).toEqual([look.pose, look.emotion, look.tile])
  })

  it('give the character a whole general area when its chip is pressed', async () => {
    const { user, candidate, result, look } = open()
    const from = await candidate(2)
    await user.click(screen.getByRole('button', { name: 'Candidate 2: see its areas' }))
    await user.click(list(2).getByRole('button', { name: 'Take the face of candidate 2' }))
    const taken = result()
    const face = areasOfSet('face')
    expect(same(taken, from, face)).toBe(true)
    expect(same(taken, look, WHOLE.filter(a => !face.includes(a)))).toBe(true)
  })

  it('stay as they were rolled after one is taken: the other candidates are not rolled again', async () => {
    // (The character's look is kept here, as its editor keeps it.)
    function Kept() {
      const [look, setLook] = useState(ADA)
      return <Brainstorm library={lib} name="Ada Marsh" formName="At the start" first look={look} held={new Map()} change={f => setLook(l => f(l))} onBack={() => {}} />
    }
    const { container } = render(<Kept />)
    const user = userEvent.setup()
    const drawn = () => [...container.querySelectorAll('.shCand:not(.shCand--yours) .shCandFig')].map(f => f.innerHTML)
    const mine = () => container.querySelector('.shCand--yours .shCandFig')!.innerHTML
    const before = drawn(), was = mine()
    await user.click(screen.getByRole('button', { name: 'Candidate 2: see its areas' }))
    await user.click(list(2).getByRole('button', { name: 'Take the hairstyle of candidate 2' }))
    expect(mine()).not.toBe(was)
    expect(drawn()).toEqual(before)
    // What was taken is now the same as the character's: it is left out of the list.
    expect(offered(2)).not.toContain('Take the hairstyle of candidate 2')
  })
})

describe('dragging onto the character', () => {
  const list = (n: number) => within(screen.getByRole('region', { name: `The areas of candidate ${n}` }))

  it('takes the area that is dropped on them', async () => {
    const { user, candidate, change, result, look } = open()
    const from = await candidate(3)
    await user.click(screen.getByRole('button', { name: 'Candidate 3: see its areas' }))
    change.mockClear()
    const dataTransfer = carried()
    fireEvent.dragStart(list(3).getByRole('button', { name: 'Take the hairstyle of candidate 3' }), { dataTransfer })
    fireEvent.drop(yours(), { dataTransfer })
    expect(change).toHaveBeenCalledTimes(1)
    const taken = result()
    expect(sameIn(taken, from, area('hairstyle'))).toBe(true)
    expect(same(taken, look, WHOLE.filter(a => a.id !== 'hairstyle'))).toBe(true)
  })

  it('takes a whole general area dropped on them', async () => {
    const { user, candidate, change, result, look } = open()
    const from = await candidate(3)
    await user.click(screen.getByRole('button', { name: 'Candidate 3: see its areas' }))
    change.mockClear()
    const dataTransfer = carried()
    fireEvent.dragStart(list(3).getByRole('button', { name: 'Take the clothes of candidate 3' }), { dataTransfer })
    fireEvent.drop(yours(), { dataTransfer })
    const taken = result(), clothes = areasOfSet('clothes')
    expect(same(taken, from, clothes)).toBe(true)
    expect(same(taken, look, WHOLE.filter(a => !clothes.includes(a) && a !== OTHER))).toBe(true)
  })

  it('takes a whole candidate dropped on them', async () => {
    const { candidate, change, result } = open()
    const from = await candidate(4)
    change.mockClear()
    const dataTransfer = carried()
    fireEvent.dragStart(screen.getByRole('button', { name: 'Take candidate 4 whole' }), { dataTransfer })
    fireEvent.drop(yours(), { dataTransfer })
    expect(change).toHaveBeenCalledTimes(1)
    expect(result()).toEqual(from)
  })

  it('shows the character as the place to drop while an area is held over them', () => {
    open()
    const dataTransfer = carried()
    fireEvent.dragStart(screen.getByRole('button', { name: 'Take candidate 1 whole' }), { dataTransfer })
    expect(yours()).not.toHaveClass('shCand--over')
    fireEvent.dragOver(yours(), { dataTransfer })
    expect(yours()).toHaveClass('shCand--over')
    fireEvent.dragLeave(yours(), { dataTransfer })
    expect(yours()).not.toHaveClass('shCand--over')
  })

  it('takes nothing from a drop that is not an area', () => {
    const { change } = open()
    const dataTransfer = carried()
    dataTransfer.setData('text/plain', 'a line of the draft')
    fireEvent.dragOver(yours(), { dataTransfer })
    expect(yours()).not.toHaveClass('shCand--over')
    fireEvent.drop(yours(), { dataTransfer })
    expect(change).not.toHaveBeenCalled()
  })
})

describe('what the story has said or a hand has locked', () => {
  it('is the same in every candidate, part by part', async () => {
    // Held: the colour of her eyes (not their shape) and the colour of her hair.
    const { all, look } = open({ held: new Map([['eyes', ['colour']], ['hair-colour', ['colour']]]) })
    const list = await all()
    for (const l of list) expect([l.colours.eyes, l.colours.hair]).toEqual([look.colours.eyes, look.colours.hair])
    // The part that is not held is rolled: the shape of the eyes differs from one candidate to the next.
    expect(new Set(list.map(l => JSON.stringify(l.parts.eyes))).size).toBeGreaterThan(1)
  })

  it('is the same with nothing kept and words that ask otherwise', async () => {
    const { user, all, look } = open({ held: new Map([['hair-colour', ['colour']], ['age', ['age']]]) })
    await user.click(screen.getByRole('textbox', { name: 'A few words to steer the roll' }))
    await user.paste('old, black-haired')
    for (const l of await all()) expect([l.colours.hair, l.body.age]).toEqual([look.colours.hair, look.body.age])
  })

  it('is rolled like the rest when nothing is held', async () => {
    const { all, look } = open()
    const list = await all()
    expect(list.some(l => l.colours.hair !== look.colours.hair)).toBe(true)
    expect(list.some(l => l.colours.eyes !== look.colours.eyes)).toBe(true)
  })
})

describe('keeping an area after one was taken', () => {
  it('keeps the area as the character has it now, with what was taken', async () => {
    // (The character's look is kept here, as its editor keeps it; `takes` are the changes asked of it.)
    const now = { look: ADA }
    const takes: Array<(l: CreatorLook) => CreatorLook> = []
    function Kept() {
      const [look, setLook] = useState(ADA)
      now.look = look
      return <Brainstorm library={lib} name="Ada Marsh" formName="At the start" first look={look} held={new Map()} change={f => { takes.push(f); setLook(l => f(l)) }} onBack={() => {}} />
    }
    render(<Kept />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Candidate 2: see its areas' }))
    await user.click(within(screen.getByRole('region', { name: 'The areas of candidate 2' })).getByRole('button', { name: 'Take the hairstyle of candidate 2' }))
    const taken = now.look
    expect(taken.parts.hair).not.toEqual(ADA.parts.hair)
    // Her hair is kept from here on: every candidate has the hairstyle she has now, not the one she had when the candidates were first rolled.
    await user.click(keep('Hair'))
    const kept: Array<string[] | undefined> = []
    for (let n = 1; n <= 6; n += 1) {
      await user.click(screen.getByRole('button', { name: `Take candidate ${n} whole` }))
      kept.push(takes.at(-1)!(taken).parts.hair)
    }
    expect(kept).toEqual(Array.from({ length: 6 }, () => taken.parts.hair))
  })
})
