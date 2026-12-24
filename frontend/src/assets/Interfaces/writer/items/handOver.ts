import type { ItemDoc, ItemHolding } from '../../../../api/types'
import { ITEM_MAX_AMOUNT, ITEM_MAX_HOLDINGS } from '../../../../api/types'
import { nextId, type StoryPoint } from '../characters/story'
import { holdingsAt } from './itemModel'
import { whenAt } from '../storyTime'

// A hand-over as one action: give, drop, lose, find, put in, take out or split an amount, from a point of the story on. It only adds holdings, starting at that point (a
// later holding at the same point wins), so taking those away again undoes it. An item that is not counted gets one holding: who has it from then. A counted one gets two,
// written at once: what the giver keeps and what the receiver then has (their share before, and what they were given).

export interface HandOver {
  // The chapter or scene it happens at, or a moment (a moment key, ST10).
  at: string
  // Who gives (holder refs; none: nobody known). Only a counted item reads it: whose share the amount comes from.
  from: string[]
  // Who has it then: characters together, a place, an item it goes into, or none (nobody known).
  to: string[]
  // For a counted item: how many change hands (the whole share when not given).
  amount?: number | null
  note?: string
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|')

// The share a set of holders has of a counted item at a point (0 when none).
export function shareAt(item: ItemDoc, points: StoryPoint[], holders: string[], at: string): number {
  return holdingsAt(item, points, at).find(h => sameSet(h.holders, holders))?.amount ?? 0
}

// The item after the hand-over, and the ids of the holdings it added (to take them away again); null when it cannot be done (nothing to give, too many holdings,
// or the item would go inside itself).
export function handOver(item: ItemDoc, points: StoryPoint[], h: HandOver): { item: ItemDoc; added: string[] } | null {
  if (h.to.includes(`item:${item.id}`)) return null
  const note = (h.note ?? '').trim().slice(0, 500)
  const holdings = [...item.holdings]
  const add = (holders: string[], amount: number | null): string => {
    const id = nextId(holdings, 'h')
    const holding: ItemHolding = { id, holders: [...holders], ...whenAt(h.at), note, amount }
    holdings.push(holding)
    return id
  }
  if (!item.counted) {
    if (holdings.length + 1 > ITEM_MAX_HOLDINGS) return null
    return { item: { ...item, holdings }, added: [add(h.to, null)] }
  }
  if (sameSet(h.from, h.to)) return null
  const has = shareAt(item, points, h.from, h.at)
  const moving = Math.max(0, Math.min(has, Math.floor(h.amount ?? has)))
  if (moving === 0 || holdings.length + 2 > ITEM_MAX_HOLDINGS) return null
  const theirs = shareAt(item, points, h.to, h.at)
  const kept = add(h.from, has - moving)
  const given = add(h.to, Math.min(ITEM_MAX_AMOUNT, theirs + moving))
  return { item: { ...item, holdings }, added: [kept, given] }
}

// A new share of a counted item, or a new holder of one that is not, from a point (found, made, taken from the library with nobody giving it).
export function takeHere(item: ItemDoc, to: string[], at: string, amount = 1): { item: ItemDoc; added: string[] } | null {
  if (item.holdings.length + 1 > ITEM_MAX_HOLDINGS || to.includes(`item:${item.id}`)) return null
  const id = nextId(item.holdings, 'h')
  return { item: { ...item, holdings: [...item.holdings, { id, holders: [...to], ...whenAt(at), note: '', amount: item.counted ? Math.max(1, Math.min(ITEM_MAX_AMOUNT, amount)) : null }] }, added: [id] }
}

// Undo a hand-over: the holdings it added are taken away.
export function undoHandOver(item: ItemDoc, added: string[]): ItemDoc {
  return { ...item, holdings: item.holdings.filter(x => !added.includes(x.id)) }
}

// The items another item could go into at a point: those the same holders have there, apart from itself and what is inside it (an item never goes inside itself).
export function containersFor(item: ItemDoc, items: ItemDoc[], points: StoryPoint[], at: string, holders: string[]): ItemDoc[] {
  const insideOf = (candidate: ItemDoc): boolean => {
    const seen = new Set<string>()
    let at2: ItemDoc | undefined = candidate
    while (at2 && !seen.has(at2.id)) {
      if (at2.id === item.id) return true
      seen.add(at2.id)
      const h: ItemHolding | undefined = holdingsAt(at2, points, at)[0]
      const ref: string | null = h?.holders.length === 1 && h.holders[0].startsWith('item:') ? h.holders[0].slice(5) : null
      at2 = ref ? items.find(i => i.id === ref) : undefined
    }
    return false
  }
  return items.filter(i => i.id !== item.id && !insideOf(i) && holdingsAt(i, points, at).some(h => holders.some(r => h.holders.includes(r))))
}
