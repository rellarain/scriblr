import type { ItemDoc, ItemHolding, ItemKind, ItemState } from '../../../../api/types'
import { ITEM_KINDS } from '../../../../api/types'
import type { StoryPoint } from '../characters/story'
import type { TimeMoment } from '../../../../api/types'
import { hasMoment } from '../../../../lib/calendar'
import { FROM_START, atOrBefore, compareSpots, placed, pointIdOf, pointSpot, spotOf, type Spot } from '../storyTime'

// Pure helpers for the item library: the holdings of an item in book order, who has it at a point of the story, what a holder has, what is inside what, and how an item is
// at a point. A holding starts at a chapter or scene of the outline (empty: from the start of the story) and lasts until the next one, the way a character's states do.
// An item that is not counted has one holder at a time (the last holding that has started); a counted one (30 silver coins) has one holding for each set of holders, so it
// can be shared out: who has what is the last holding of each set, and an amount of 0 is none.

const NAMES: Record<string, string> = { weapon: 'Weapon', tool: 'Tool', clothing: 'Clothing', jewel: 'Jewel', document: 'Document', vehicle: 'Vehicle', treasure: 'Treasure', other: 'Other' }
// The starting eight kinds, until the admin's list has loaded (or when it cannot be).
export const DEFAULT_KINDS: ItemKind[] = ITEM_KINDS.map(id => ({ id, name: NAMES[id] }))

// The name of a kind: from the list, or, for a kind the list has dropped, its id with a capital.
export function kindName(kinds: ItemKind[], id: string): string {
  return kinds.find(k => k.id === id)?.name ?? (id ? id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' ') : 'Other')
}

// Where a holding (or a state) sits in the book: the start of the story before everything, one whose point is gone from the outline after everything.
// Where a holding or a state is (ST10: at a chapter, a scene or a moment; at none of them, from the start of the story).
type Kept = { at: string; time?: TimeMoment | null }
const fromStart = (h: Kept): boolean => h.at === '' && !hasMoment(h.time)
const spotOfKept = (h: Kept, points: StoryPoint[]): Spot => (fromStart(h) ? FROM_START : spotOf(points, h))
// A point asked about (null: the end of the story); nowhere for one that is gone.
const END: Spot = { t: Infinity, s: Infinity }
const placeOf = (pointId: string | null, points: StoryPoint[]): Spot => (pointId === null ? END : pointSpot(points, pointId))
const reached = (h: Kept, points: StoryPoint[], here: Spot): boolean => { const sp = spotOfKept(h, points); return placed(sp) && atOrBefore(sp, here) === true }

function inOrder<T extends Kept>(list: T[], points: StoryPoint[]): T[] {
  return list.map((x, i) => ({ x, i, sp: spotOfKept(x, points) })).sort((a, b) => compareSpots(points, a.sp, b.sp) || a.i - b.i).map(e => e.x)
}

// The holdings in book order (equal places keep the order they were written in).
export function holdingsInOrder(item: ItemDoc, points: StoryPoint[]): ItemHolding[] {
  return inOrder(item.holdings, points)
}

// The states in book order.
export function statesInOrder(item: ItemDoc, points: StoryPoint[]): ItemState[] {
  return inOrder(item.states ?? [], points)
}

// The last holding that starts at or before a point (the end of the story when `pointId` is null, leaving out holdings whose point is gone). Null when nobody has said.
export function holderAt(item: ItemDoc, points: StoryPoint[], pointId: string | null): ItemHolding | null {
  const here = placeOf(pointId, points)
  if (!placed(here)) return null
  let found: ItemHolding | null = null
  for (const h of holdingsInOrder(item, points)) if (reached(h, points, here)) found = h
  return found
}

const keyOf = (h: ItemHolding) => [...h.holders].sort().join('|')

// Who has the item at a point: the one holding of an item that is not counted, or the share of each set of holders of a counted one (left out when it is 0).
export function holdingsAt(item: ItemDoc, points: StoryPoint[], pointId: string | null): ItemHolding[] {
  if (!item.counted) {
    const h = holderAt(item, points, pointId)
    return h ? [h] : []
  }
  const here = placeOf(pointId, points)
  if (!placed(here)) return []
  const last = new Map<string, ItemHolding>()
  for (const h of holdingsInOrder(item, points)) if (reached(h, points, here)) { last.delete(keyOf(h)); last.set(keyOf(h), h) }
  return [...last.values()].filter(h => h.amount !== 0)
}

// The items a holder (a "char:<id>", "place:<mapId>/<symbolId>" or "item:<id>" ref) has at a point of the story (the end of it when null), by themselves or with others.
export function itemsHeldBy(items: ItemDoc[], holder: string, points: StoryPoint[], pointId: string | null): ItemDoc[] {
  return items.filter(i => holdingsAt(i, points, pointId).some(h => h.holders.includes(holder)))
}

// The items worn as parts of a character's look (`wornAs`) and whether the holder has each at a point of the story (an empty id: the start of the story, before any
// chapter), with its colour there: a part tied to an item is worn while they have it, and not while they do not.
export interface Worn { item: ItemDoc; part: string; held: boolean; colour: string }
export function wornAt(items: ItemDoc[], holder: string, points: StoryPoint[], pointId: string): Worn[] {
  const tied = items.filter(i => i.wornAs)
  const held = (i: ItemDoc) => (pointId
    ? holdingsAt(i, points, pointId).some(h => h.holders.includes(holder))
    : (i.counted ? i.holdings.filter(h => fromStart(h) && h.amount !== 0) : i.holdings.filter(fromStart).slice(-1)).some(h => h.holders.includes(holder)))
  return tied.map(i => ({ item: i, part: i.wornAs as string, held: held(i), colour: (pointId ? lookAt(i, points, pointId).colour : i.color) || '' }))
}

// What is inside an item at a point.
export function contentsAt(items: ItemDoc[], containerId: string, points: StoryPoint[], pointId: string | null): ItemDoc[] {
  return itemsHeldBy(items, `item:${containerId}`, points, pointId).filter(i => i.id !== containerId)
}

// Where an item is at a point, through the items it is inside: the items it is in, from the nearest out, and the holding of the outermost (null: nobody has said). An item that
// ends up inside itself (a satchel in a box in the satchel) stops where it would go round.
export function whereAt(item: ItemDoc, items: ItemDoc[], points: StoryPoint[], pointId: string | null): { inside: ItemDoc[]; holding: ItemHolding | null } {
  const byId = new Map(items.map(i => [i.id, i]))
  const inside: ItemDoc[] = []
  const seen = new Set([item.id])
  let at: ItemDoc = item
  for (;;) {
    const h = holdingsAt(at, points, pointId)[0] ?? null
    const ref = h?.holders.length === 1 && h.holders[0].startsWith('item:') ? h.holders[0].slice(5) : null
    const next = ref ? byId.get(ref) : undefined
    if (!next || seen.has(next.id)) return { inside, holding: h }
    seen.add(next.id)
    inside.push(next)
    at = next
  }
}

// Who has each share of an item at a point, through the items it is inside: its holdings at the point, each with the holders of the outermost item it is in (no holders when
// that one has no holding). A share inside an item keeps its own amount.
export function placedAt(item: ItemDoc, items: ItemDoc[], points: StoryPoint[], pointId: string | null): ItemHolding[] {
  return holdingsAt(item, points, pointId).map(h => {
    if (!(h.holders.length === 1 && h.holders[0].startsWith('item:'))) return h
    const { holding } = whereAt({ ...item, counted: false, holdings: [h] }, items, points, pointId)
    return { ...h, holders: holding?.holders ?? [] }
  })
}

// An item somewhere at a point: how many are there (a counted item; null for one that is not) and the items it is inside there (none: held as it is).
export interface ItemHere { item: ItemDoc; amount: number | null; inside: ItemDoc[] }

function here(item: ItemDoc, items: ItemDoc[], points: StoryPoint[], pointId: string | null, holds: (h: ItemHolding) => boolean): ItemHere | null {
  const shares = placedAt(item, items, points, pointId).filter(holds)
  if (shares.length === 0) return null
  const own = holdingsAt(item, points, pointId).find(h => h.id === shares[0].id)
  const inside = own && own.holders.length === 1 && own.holders[0].startsWith('item:') ? whereAt({ ...item, counted: false, holdings: [own] }, items, points, pointId).inside : []
  return { item, amount: item.counted ? shares.reduce((n, h) => n + (h.amount ?? 0), 0) : null, inside }
}

// What a scene is to its items: its point of the story, the characters in it ("char:<id>" refs) and its place ("place:<mapId>/<id>", null when it has none).
export interface SceneSetting { pointId: string; cast: string[]; place: string | null }

// The items kept at a place ("place:<mapId>/<id>") at a point (the end of the story when null), also those inside something kept there.
export function itemsAtPlace(items: ItemDoc[], points: StoryPoint[], place: string, pointId: string | null): ItemHere[] {
  return items.flatMap(item => { const found = here(item, items, points, pointId, h => h.holders.includes(place)); return found ? [found] : [] })
}

// How many items are kept at each place at a point (a "place:<mapId>/<id>" ref and a number), also those inside something kept there: what a map's badges say.
export function countsAtPlaces(items: ItemDoc[], points: StoryPoint[], pointId: string | null): Map<string, number> {
  const counts = new Map<string, number>()
  for (const item of items) {
    const places = new Set(placedAt(item, items, points, pointId).flatMap(h => h.holders.filter(r => r.startsWith('place:'))))
    for (const p of places) counts.set(p, (counts.get(p) ?? 0) + 1)
  }
  return counts
}

// The items a holder has had at any time, each with the first point they got it at (null: from the start) and whether they have it at the end of the story.
export function itemsEverHeldBy(items: ItemDoc[], holder: string, points: StoryPoint[]): Array<{ item: ItemDoc; from: string | null; now: boolean }> {
  const out: Array<{ item: ItemDoc; from: string | null; now: boolean }> = []
  for (const item of items) {
    const mine = holdingsInOrder(item, points).find(h => h.holders.includes(holder) && h.amount !== 0)
    if (!mine) continue
    out.push({ item, from: fromStart(mine) ? null : pointIdOf(mine), now: holdingsAt(item, points, null).some(h => h.holders.includes(holder)) })
  }
  return out
}

// How the item is at a point: the last state that has started (null: none has).
export function stateAt(item: ItemDoc, points: StoryPoint[], pointId: string | null): ItemState | null {
  const here = placeOf(pointId, points)
  if (!placed(here)) return null
  let found: ItemState | null = null
  for (const s of statesInOrder(item, points)) if (reached(s, points, here)) found = s
  return found
}

// The picture and colour an item is drawn with at a point: its state's there (a state may change either), else its own. Empty: none (the picture's own colour).
export function lookAt(item: ItemDoc, points: StoryPoint[], pointId: string | null): { picture: string; colour: string } {
  const s = stateAt(item, points, pointId)
  return { picture: s?.picture || item.picture || '', colour: s?.color || item.color || '' }
}

// The next point after the last holding's (for a new holding or state: the item moves on from where the last one was).
export function nextPointAfter(item: ItemDoc, points: StoryPoint[], list: Kept[] = item.holdings): string {
  const known = inOrder(list, points).filter(h => placed(spotOfKept(h, points)))
  const last = known[known.length - 1]
  if (!last || fromStart(last)) return last ? points[0]?.id ?? '' : ''
  // (One at a moment: the next is at that moment too, to change.)
  if (hasMoment(last.time)) return pointIdOf(last)
  const i = points.findIndex(p => p.id === last.at)
  return points[i + 1]?.id ?? points[points.length - 1]?.id ?? ''
}

// What kind of holder a holding names, for the console's choice.
export type HolderKind = 'chars' | 'place' | 'item' | 'nobody'
export function holderKind(h: ItemHolding): HolderKind {
  const first = h.holders[0]
  if (!first) return 'nobody'
  return first.startsWith('char:') ? 'chars' : first.startsWith('place:') ? 'place' : 'item'
}

// A list of names as a writer would say it: "Ada", "Ada and Bram", "Ada, Bram and Cole".
export function namesOf(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

// Who has the item at a point, in words: "Ada", "Ada and Bram", "Ada 18 · Bram 12", "Inside the satchel (Ada)", "Nobody known", or "Nobody has said" when no holding has started.
// `label` names a holder ref.
export function whoHasIt(item: ItemDoc, items: ItemDoc[], points: StoryPoint[], pointId: string | null, label: (ref: string) => string): string {
  const now = holdingsAt(item, points, pointId)
  if (now.length === 0) return item.counted && item.holdings.length > 0 && holderAt(item, points, pointId) ? 'None left' : 'Nobody has said'
  const one = (h: ItemHolding): string => {
    const amount = item.counted && h.amount !== null ? ` ${h.amount.toLocaleString()}` : ''
    if (h.holders.length === 0) return `Nobody known${amount}`
    if (h.holders[0].startsWith('item:')) {
      const { inside, holding } = whereAt({ ...item, counted: false, holdings: [h] }, items, points, pointId)
      const outer = holding && holding.holders.length > 0 && !holding.holders[0].startsWith('item:') ? ` (${namesOf(holding.holders.map(label))})` : ''
      return `Inside ${inside.map(i => i.name).join(', inside ') || label(h.holders[0])}${outer}${amount}`
    }
    return `${namesOf(h.holders.map(label))}${amount}`
  }
  return now.map(one).join(' · ')
}
