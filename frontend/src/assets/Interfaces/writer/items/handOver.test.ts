import { describe, expect, it } from 'vitest'
import type { ItemDoc, ItemHolding, OutlineNode } from '../../../../api/types'
import { newItem } from '../../../../designSystem/mockItems'
import { storyPoints } from '../characters/story'
import { containersFor, handOver, shareAt, takeHere, undoHandOver } from './handOver'
import { holdingsAt, whoHasIt } from './itemModel'

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, order: number): OutlineNode => ({ id, kind, parentId, order, title: id } as OutlineNode)
const points = storyPoints([node('b1', 'book', null, 0), node('c1', 'chapter', 'b1', 0), node('c2', 'chapter', 'b1', 1), node('c3', 'chapter', 'b1', 2)])
const h = (id: string, holders: string[], at: string, amount: number | null = null): ItemHolding => ({ id, holders, at, note: '', amount })
const item = (id: string, holdings: ItemHolding[], counted = false): ItemDoc => ({ ...newItem(id, { name: id }, 0), holdings, counted })
const names: Record<string, string> = { 'char:a': 'Ada', 'char:b': 'Bram', 'char:c': 'Cole' }
const label = (ref: string) => names[ref] ?? ref

describe('a hand-over', () => {
  it('gives an item that is not counted to someone from a point on, and can be undone', () => {
    const sword = item('sword', [h('h1', ['char:a'], '')])
    const done = handOver(sword, points, { at: 'c2', from: ['char:a'], to: ['char:b', 'char:c'], note: ' At the ford ' })!
    expect(done.added).toEqual(['h2'])
    expect(done.item.holdings[1]).toEqual({ id: 'h2', holders: ['char:b', 'char:c'], at: 'c2', note: 'At the ford', amount: null })
    expect(whoHasIt(done.item, [done.item], points, 'c1', label)).toBe('Ada')
    expect(whoHasIt(done.item, [done.item], points, 'c3', label)).toBe('Bram and Cole')
    expect(undoHandOver(done.item, done.added)).toEqual(sword)
  })

  it('drops, loses and puts in the same way: a holding of a place, of nobody or of an item', () => {
    const key = item('key', [h('h1', ['char:a'], '')])
    expect(handOver(key, points, { at: 'c1', from: ['char:a'], to: ['place:m/vault'] })!.item.holdings[1].holders).toEqual(['place:m/vault'])
    expect(handOver(key, points, { at: 'c1', from: ['char:a'], to: [] })!.item.holdings[1].holders).toEqual([])
    expect(handOver(key, points, { at: 'c1', from: ['char:a'], to: ['item:bag'] })!.item.holdings[1].holders).toEqual(['item:bag'])
    expect(handOver(key, points, { at: 'c1', from: ['char:a'], to: ['item:key'] })).toBeNull()
  })

  it('splits a counted item: what the giver keeps and what the receiver then has are written at once', () => {
    const coins = item('coins', [h('h1', ['char:a'], '', 30), h('h2', ['char:b'], '', 5)], true)
    const done = handOver(coins, points, { at: 'c2', from: ['char:a'], to: ['char:b'], amount: 12 })!
    expect(done.added).toEqual(['h3', 'h4'])
    expect(holdingsAt(done.item, points, 'c2').map(x => [x.holders, x.amount])).toEqual([[['char:a'], 18], [['char:b'], 17]])
    expect(shareAt(done.item, points, ['char:a'], 'c1')).toBe(30)
    // The whole share when no amount is given, never more than there is, and nothing from someone who has none.
    expect(holdingsAt(handOver(coins, points, { at: 'c2', from: ['char:a'], to: ['char:c'] })!.item, points, 'c2').map(x => x.amount)).toEqual([5, 30])
    expect(handOver(coins, points, { at: 'c2', from: ['char:a'], to: ['char:c'], amount: 99 })!.item.holdings.at(-1)!.amount).toBe(30)
    expect(handOver(coins, points, { at: 'c2', from: ['char:c'], to: ['char:a'], amount: 3 })).toBeNull()
    expect(handOver(coins, points, { at: 'c2', from: ['char:a'], to: ['char:a'] })).toBeNull()
  })

  it('takes an item here from nobody: a holder of one that is not counted, a share of one that is', () => {
    expect(takeHere(item('lamp', []), ['char:a'], 'c1')!.item.holdings).toEqual([h('h1', ['char:a'], 'c1')])
    expect(takeHere(item('coins', [h('h1', ['char:a'], '', 3)], true), ['char:b'], 'c1', 4)!.item.holdings.at(-1)).toEqual(h('h2', ['char:b'], 'c1', 4))
  })
})

describe('the items another can go into', () => {
  it('are what the same holders have there, apart from the item and what is inside it', () => {
    const letter = item('letter', [h('h1', ['char:a'], '')])
    const bag = item('bag', [h('h1', ['char:a'], '')])
    const box = item('box', [h('h1', ['item:letter'], '')])
    const chest = item('chest', [h('h1', ['char:b'], '')])
    expect(containersFor(letter, [letter, bag, box, chest], points, 'c1', ['char:a']).map(i => i.id)).toEqual(['bag'])
    expect(containersFor(bag, [letter, bag, box, chest], points, 'c1', ['char:a']).map(i => i.id)).toEqual(['letter'])
  })
})
