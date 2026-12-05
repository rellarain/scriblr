import { describe, expect, it } from 'vitest'
import type { ItemDoc, ItemHolding, OutlineNode } from '../../../../api/types'
import { newItem } from '../../../../designSystem/mockItems'
import { storyPoints } from '../characters/story'
import {
  contentsAt, countsAtPlaces, findMentions, holderAt, holderKind, holdingsAt, holdingsInOrder, itemsAtPlace, itemsEverHeldBy, itemsHeldBy, itemsInScene, itemsInScenes, kindName, DEFAULT_KINDS,
  lookAt, nameKeys, namesOf, nextPointAfter, quoteAround, spottedIn, stateAt, whereAt, whoHasIt, wornAt,
} from './itemModel'

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, order: number): OutlineNode => ({ id, kind, parentId, order, title: id } as OutlineNode)
const points = storyPoints([node('b1', 'book', null, 0), node('c1', 'chapter', 'b1', 0), node('c2', 'chapter', 'b1', 1), node('c3', 'chapter', 'b1', 2)])

const withHoldings = (holdings: ItemHolding[], extra: Partial<ItemDoc> = {}): ItemDoc => ({ ...newItem('i1', { name: 'Key' }, 0), holdings, ...extra })
const h = (id: string, holder: string | string[], at: string, amount: number | null = null): ItemHolding => ({ id, holders: Array.isArray(holder) ? holder : holder ? [holder] : [], at, note: '', amount })
const names: Record<string, string> = { 'char:x': 'Ada', 'char:y': 'Bram', 'char:z': 'Cole', 'place:m/vault': 'The vault' }
const label = (ref: string) => names[ref] ?? ref

describe('the holdings of an item', () => {
  it('come in book order, the start of the story first and a point that is gone last', () => {
    const item = withHoldings([h('a', 'char:x', 'c3'), h('b', 'char:y', 'gone'), h('c', '', ''), h('d', 'char:z', 'c1')])
    expect(holdingsInOrder(item, points).map(x => x.id)).toEqual(['c', 'd', 'a', 'b'])
  })

  it('say who has the item at a point: the last holding that starts at or before it', () => {
    const item = withHoldings([h('a', '', ''), h('b', 'char:x', 'c2'), h('c', 'char:y', 'c3')])
    expect(holderAt(item, points, 'c1')?.holders).toEqual([])
    expect(holderAt(item, points, 'c2')?.holders).toEqual(['char:x'])
    expect(holderAt(item, points, 'c3')?.holders).toEqual(['char:y'])
    expect(holderAt(item, points, null)?.holders).toEqual(['char:y'])
    expect(holderAt(item, points, 'nowhere')).toBeNull()
    expect(holderAt(withHoldings([]), points, null)).toBeNull()
  })

  it('leave out a holding whose point is gone when asking for the end of the story', () => {
    const item = withHoldings([h('a', 'char:x', 'c1'), h('b', 'char:y', 'gone')])
    expect(holderAt(item, points, null)?.holders).toEqual(['char:x'])
  })

  it('tell what a character holds at a point, alone or with others, and what they have ever held', () => {
    const sword = { ...withHoldings([h('a', 'char:x', ''), h('b', ['char:y', 'char:z'], 'c2')]), id: 'sword' }
    const key = { ...withHoldings([h('a', 'char:y', 'c1')]), id: 'key' }
    expect(itemsHeldBy([sword, key], 'char:x', points, 'c1').map(i => i.id)).toEqual(['sword'])
    expect(itemsHeldBy([sword, key], 'char:x', points, 'c2')).toEqual([])
    expect(itemsHeldBy([sword, key], 'char:y', points, null).map(i => i.id)).toEqual(['sword', 'key'])
    expect(itemsHeldBy([sword, key], 'char:z', points, null).map(i => i.id)).toEqual(['sword'])
    const ever = itemsEverHeldBy([sword, key], 'char:x', points)
    expect(ever).toHaveLength(1)
    expect(ever[0]).toMatchObject({ from: null, now: false })
    expect(itemsEverHeldBy([sword, key], 'char:y', points).map(e => [e.item.id, e.from, e.now])).toEqual([['sword', 'c2', true], ['key', 'c1', true]])
  })

  it('suggest the point after the last one for a new holding or state', () => {
    expect(nextPointAfter(withHoldings([]), points)).toBe('')
    expect(nextPointAfter(withHoldings([h('a', 'char:x', '')]), points)).toBe('c1')
    expect(nextPointAfter(withHoldings([h('a', 'char:x', 'c1')]), points)).toBe('c2')
    expect(nextPointAfter(withHoldings([h('a', 'char:x', 'c3')]), points)).toBe('c3')
    expect(nextPointAfter(withHoldings([]), points, [{ at: 'c1' }])).toBe('c2')
  })

  it('name the kind of holder', () => {
    expect([h('a', '', ''), h('b', ['char:x', 'char:y'], ''), h('c', 'place:m/vault', ''), h('d', 'item:bag', '')].map(holderKind)).toEqual(['nobody', 'chars', 'place', 'item'])
  })
})

describe('a counted item', () => {
  // Thirty coins: Ada has them all, then gives twelve to Bram, then loses the rest.
  const coins = withHoldings([h('a', 'char:x', '', 30), h('b', 'char:x', 'c2', 18), h('c', 'char:y', 'c2', 12), h('d', 'char:x', 'c3', 0)], { counted: true })

  it('is shared out: each set of holders keeps its last amount, and an amount of 0 is none', () => {
    expect(holdingsAt(coins, points, 'c1').map(x => [x.holders, x.amount])).toEqual([[['char:x'], 30]])
    expect(holdingsAt(coins, points, 'c2').map(x => [x.holders, x.amount])).toEqual([[['char:x'], 18], [['char:y'], 12]])
    expect(holdingsAt(coins, points, null).map(x => [x.holders, x.amount])).toEqual([[['char:y'], 12]])
    expect(itemsHeldBy([coins], 'char:x', points, 'c3')).toEqual([])
    expect(itemsHeldBy([coins], 'char:y', points, 'c3')).toHaveLength(1)
  })

  it('says who has how many', () => {
    expect(whoHasIt(coins, [coins], points, 'c2', label)).toBe('Ada 18 · Bram 12')
    expect(whoHasIt(coins, [coins], points, null, label)).toBe('Bram 12')
    const spent = withHoldings([h('a', 'char:x', '', 3), h('b', 'char:x', 'c1', 0)], { counted: true })
    expect(whoHasIt(spent, [spent], points, 'c2', label)).toBe('None left')
  })
})

describe('items inside items', () => {
  const satchel = { ...withHoldings([h('a', 'char:x', ''), h('b', 'char:y', 'c3')]), id: 'bag', name: 'Satchel' }
  const letter = { ...withHoldings([h('a', 'char:z', ''), h('b', 'item:bag', 'c2')]), id: 'letter', name: 'Letter' }
  const box = { ...withHoldings([h('a', 'item:bag', '')]), id: 'box', name: 'Box' }
  const ring = { ...withHoldings([h('a', 'item:box', '')]), id: 'ring', name: 'Ring' }
  const all = [satchel, letter, box, ring]

  it('go wherever their container goes', () => {
    expect(whereAt(letter, all, points, 'c1')).toMatchObject({ inside: [] })
    expect(whereAt(letter, all, points, 'c2').inside.map(i => i.id)).toEqual(['bag'])
    expect(whereAt(letter, all, points, 'c2').holding?.holders).toEqual(['char:x'])
    expect(whereAt(letter, all, points, 'c3').holding?.holders).toEqual(['char:y'])
    expect(whereAt(ring, all, points, null).inside.map(i => i.id)).toEqual(['box', 'bag'])
    expect(contentsAt(all, 'bag', points, 'c2').map(i => i.id)).toEqual(['letter', 'box'])
    expect(contentsAt(all, 'bag', points, 'c1').map(i => i.id)).toEqual(['box'])
  })

  it('stop where they would go round (a satchel in a box in the satchel)', () => {
    const a = { ...withHoldings([h('a', 'item:b', '')]), id: 'a' }
    const b = { ...withHoldings([h('a', 'item:a', '')]), id: 'b' }
    expect(whereAt(a, [a, b], points, null).inside.map(i => i.id)).toEqual(['b'])
  })

  it('are said to be inside, with who has the outermost', () => {
    expect(whoHasIt(letter, all, points, 'c2', label)).toBe('Inside Satchel (Ada)')
    expect(whoHasIt(ring, all, points, 'c3', label)).toBe('Inside Box, inside Satchel (Bram)')
    expect(whoHasIt(letter, all, points, 'c1', label)).toBe('Cole')
    expect(whoHasIt(withHoldings([]), all, points, null, label)).toBe('Nobody has said')
    expect(whoHasIt(withHoldings([h('a', ['char:x', 'char:y', 'char:z'], '')]), all, points, null, label)).toBe('Ada, Bram and Cole')
    expect(whoHasIt(withHoldings([h('a', '', '')]), all, points, null, label)).toBe('Nobody known')
  })
})

describe('items near writing', () => {
  const satchel = { ...withHoldings([h('a', 'char:x', ''), h('b', 'place:m/vault', 'c3')]), id: 'bag', name: 'Satchel' }
  const letter = { ...withHoldings([h('a', 'item:bag', 'c1')]), id: 'letter', name: 'Letter' }
  const coins = { ...withHoldings([h('a', 'char:x', '', 30), h('b', 'char:x', 'c2', 18), h('c', 'char:y', 'c2', 12)], { counted: true }), id: 'coins', name: 'Coins' }
  const ring = { ...withHoldings([h('a', 'char:z', ''), h('b', '', 'c2')]), id: 'ring', name: 'Ring' }
  const all = [satchel, letter, coins, ring]

  it('find what is in a scene: held by its characters (also inside what they hold), kept at its place, or changing hands there', () => {
    const ids = (scene: { pointId: string; cast: string[]; place: string | null }) => itemsInScene(all, points, scene).map(x => [x.item.id, x.amount, x.inside.map(i => i.id)])
    expect(ids({ pointId: 'c1', cast: ['char:x'], place: null })).toEqual([['bag', null, []], ['letter', null, ['bag']], ['coins', 30, []]])
    expect(ids({ pointId: 'c2', cast: ['char:y'], place: null })).toEqual([['coins', 12, []], ['ring', null, []]])
    expect(ids({ pointId: 'c3', cast: [], place: 'place:m/vault' })).toEqual([['bag', null, []], ['letter', null, ['bag']]])
    expect(ids({ pointId: 'c1', cast: ['char:x', 'char:y'], place: null }).find(r => r[0] === 'coins')).toEqual(['coins', 30, []])
  })

  it('gather a chapter\'s items with the scenes they are in', () => {
    const rows = itemsInScenes(all, points, [{ pointId: 'c1', cast: ['char:x'], place: null }, { pointId: 'c2', cast: ['char:x'], place: null }])
    expect(rows.map(r => [r.item.id, r.scenes])).toEqual([['bag', ['c1', 'c2']], ['letter', ['c1', 'c2']], ['coins', ['c1', 'c2']], ['ring', ['c2']]])
  })

  it('find what is kept at a place, at a point or at the end', () => {
    expect(itemsAtPlace(all, points, 'place:m/vault', 'c2')).toEqual([])
    expect(itemsAtPlace(all, points, 'place:m/vault', null).map(x => [x.item.id, x.inside.map(i => i.id)])).toEqual([['bag', []], ['letter', ['bag']]])
  })

  it('count the items kept at each place, also those inside what is kept there', () => {
    const counts = countsAtPlaces(all, points, null)
    expect([...counts]).toEqual([['place:m/vault', 2]])
    expect(countsAtPlaces(all, points, 'c1').size).toBe(0)
  })

  it('name items in a text by their name, the name before "for" or "of", or its last word when no other item has it', () => {
    const keys = nameKeys([
      { id: 'letter', name: 'Sealed letter for the Harbourmaster' }, { id: 'coins', name: 'Silver coins' }, { id: 'brass', name: 'Brass key' }, { id: 'iron', name: 'Iron key' },
      { id: 'boat', name: 'The Kittiwake (ferry)' }, { id: 'x', name: 'X' },
    ])
    const text = 'She had her silver coin and a letter. The coins were for the Kittiwake. Pip held up the brass key, not the key. A sealed letter for the harbourmaster.'
    const found = findMentions(text, keys).map(m => [text.slice(m.start, m.end), m.id])
    expect(found).toEqual([['silver coin', 'coins'], ['letter', 'letter'], ['coins', 'coins'], ['Kittiwake', 'boat'], ['brass key', 'brass'], ['sealed letter for the harbourmaster', 'letter']])
  })

  it('link a name only as a whole word', () => {
    const keys = nameKeys([{ id: 'ring', name: 'Gold ring' }])
    expect(findMentions('A ringing bell, a ring, a ring\'s gleam.', keys).map(m => m.start)).toEqual([18, 26])
    expect(findMentions('anything', new Map())).toEqual([])
  })
})

describe('names spotted in the draft', () => {
  const key = { ...newItem('key', { name: 'Brass key' }, 0), holdings: [h('a', 'char:x', 'c3')] }
  const ring = { ...newItem('ring', { name: 'Gold ring' }, 1), holdings: [h('a', 'char:y', '')], setAside: ['c2'] }
  const items = [key, ring]
  const keys = nameKeys(items)
  const scene = (pointId: string, cast: string[] = []) => ({ pointId, cast, place: null })

  it('lists the items named in a scene that no holding places there, once each, and none that is set aside there', () => {
    const texts = new Map([
      ['c1', ['Pip held up the brass key to the lantern. The key was cold.', 'Her ring glinted.']],
      ['c2', ['A ring, again.']],
      ['c3', ['The key turned.']],
    ])
    const found = spottedIn(items, points, [scene('c1'), scene('c2'), scene('c3', ['char:x'])], texts, keys)
    expect(found.map(f => [f.item.id, f.pointId, f.quote])).toEqual([['key', 'c1', 'Pip held up the brass key to the lantern.'], ['ring', 'c1', 'Her ring glinted.']])
    expect(spottedIn(items, points, [scene('c1', ['char:y'])], texts, keys).map(f => f.item.id)).toEqual(['key'])
    expect(spottedIn(items, points, [scene('c1')], texts, new Map())).toEqual([])
  })

  it('quote the sentence around a name, cut where it is long', () => {
    const text = 'First. ' + 'word '.repeat(20) + 'the key ' + 'more '.repeat(20) + 'end. Next.'
    const at = text.indexOf('key')
    const quote = quoteAround(text, at, at + 3, 10)
    expect(quote.startsWith('…') && quote.endsWith('…') && quote.includes('the key')).toBe(true)
    expect(quoteAround('Short one. The key. Done.', 15, 18)).toBe('The key.')
  })
})

describe('the states of an item', () => {
  it('say how it is at a point: the last that has started', () => {
    const sword = withHoldings([], { states: [{ id: 's2', at: 'c3', text: 'Mended.', color: '' }, { id: 's1', at: 'c2', text: 'Broken.', color: '#aa0000' }] })
    expect(stateAt(sword, points, 'c1')).toBeNull()
    expect(stateAt(sword, points, 'c2')?.text).toBe('Broken.')
    expect(stateAt(sword, points, null)?.text).toBe('Mended.')
    expect(stateAt(sword, points, 'gone')).toBeNull()
  })

  it("draw the item with its state's picture and colour from the state's point on, each else the item's own", () => {
    const sword = withHoldings([], { picture: 'item.sword', color: '#c9ced6', states: [{ id: 's1', at: 'c2', text: 'Broken.', color: '', picture: 'item.brokencutlass' }, { id: 's2', at: 'c3', text: 'Rusted.', color: '#8a5530' }] })
    expect(lookAt(sword, points, 'c1')).toEqual({ picture: 'item.sword', colour: '#c9ced6' })
    expect(lookAt(sword, points, 'c2')).toEqual({ picture: 'item.brokencutlass', colour: '#c9ced6' })
    expect(lookAt(sword, points, null)).toEqual({ picture: 'item.sword', colour: '#8a5530' })
    expect(lookAt(withHoldings([]), points, null)).toEqual({ picture: '', colour: '' })
  })
})

describe('words', () => {
  it('name a kind from the list, or one the list has dropped', () => {
    expect(kindName(DEFAULT_KINDS, 'jewel')).toBe('Jewel')
    expect(kindName(DEFAULT_KINDS, 'magic-item')).toBe('Magic item')
    expect(kindName([], '')).toBe('Other')
  })

  it('list names the way a writer would', () => {
    expect([namesOf([]), namesOf(['Ada']), namesOf(['Ada', 'Bram']), namesOf(['Ada', 'Bram', 'Cole'])]).toEqual(['', 'Ada', 'Ada and Bram', 'Ada, Bram and Cole'])
  })
})

describe('worn items', () => {
  it("say which parts a holder wears from the items they have at a point, the start of the story too, in the item's colour there", () => {
    const bag = withHoldings([h('h1', 'char:x', ''), h('h2', 'char:y', 'c2')], {
      id: 'bag', wornAs: 'accessory.bag', color: '#4a3121', states: [{ id: 's1', at: 'c3', text: 'Torn', color: '#2f2c2b', picture: '' }],
    })
    const key = withHoldings([h('h3', 'char:x', '')], { id: 'key' })
    const at = (p: string) => wornAt([bag, key], 'char:x', points, p).map(w => [w.part, w.held, w.colour])
    expect(at('')).toEqual([['accessory.bag', true, '#4a3121']])
    expect(at('c1')).toEqual([['accessory.bag', true, '#4a3121']])
    expect(at('c2')).toEqual([['accessory.bag', false, '#4a3121']])
    expect(wornAt([bag], 'char:y', points, 'c3')).toEqual([expect.objectContaining({ held: true, colour: '#2f2c2b' })])
    expect(wornAt([key], 'char:x', points, 'c1')).toEqual([])
  })
})
