import type { ItemDoc, ItemHolding, ItemKind, ItemState } from '../../../../api/types'
import { ITEM_KINDS } from '../../../../api/types'
import type { StoryPoint } from '../characters/story'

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
const position = (h: { at: string }, points: StoryPoint[]): number => {
  if (h.at === '') return -1
  const i = points.findIndex(p => p.id === h.at)
  return i < 0 ? Number.MAX_SAFE_INTEGER : i
}
// The place of a point (null: the end of the story); -2 for a point that is gone.
const placeOf = (pointId: string | null, points: StoryPoint[]): number => (pointId === null ? Number.MAX_SAFE_INTEGER - 1 : points.findIndex(p => p.id === pointId))

function inOrder<T extends { at: string }>(list: T[], points: StoryPoint[]): T[] {
  return list.map((x, i) => ({ x, i })).sort((a, b) => position(a.x, points) - position(b.x, points) || a.i - b.i).map(e => e.x)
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
  if (here < 0) return null
  let found: ItemHolding | null = null
  for (const h of holdingsInOrder(item, points)) if (position(h, points) <= here) found = h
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
  if (here < 0) return []
  const last = new Map<string, ItemHolding>()
  for (const h of holdingsInOrder(item, points)) if (position(h, points) <= here) { last.delete(keyOf(h)); last.set(keyOf(h), h) }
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
    : (i.counted ? i.holdings.filter(h => h.at === '' && h.amount !== 0) : i.holdings.filter(h => h.at === '').slice(-1)).some(h => h.holders.includes(holder)))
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

// The items in a scene: those a character in it has there, or that are kept at its place (also inside something they have), and those a holding starts at it (they change
// hands there), in the library's order.
export function itemsInScene(items: ItemDoc[], points: StoryPoint[], scene: SceneSetting): ItemHere[] {
  const out: ItemHere[] = []
  for (const item of items) {
    const found = here(item, items, points, scene.pointId, h => h.holders.some(r => r === scene.place || scene.cast.includes(r)))
    if (found) out.push(found)
    else if (item.holdings.some(h => h.at === scene.pointId)) out.push({ item, amount: null, inside: [] })
  }
  return out
}

// The items of a chapter: those in any of its scenes, each with the scenes it is in (their point ids, in the order given).
export function itemsInScenes(items: ItemDoc[], points: StoryPoint[], scenes: SceneSetting[]): Array<{ item: ItemDoc; scenes: string[] }> {
  const byId = new Map<string, { item: ItemDoc; scenes: string[] }>()
  for (const scene of scenes) {
    for (const { item } of itemsInScene(items, points, scene)) {
      const row = byId.get(item.id) ?? { item, scenes: [] }
      row.scenes.push(scene.pointId)
      byId.set(item.id, row)
    }
  }
  return items.filter(i => byId.has(i.id)).map(i => byId.get(i.id)!)
}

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

// Item names in a text: the words that link to an item. Each item is found by its name (with or without "the", "a" or "an"), by the name up to a "for", "of", "from",
// "to", "with", a comma or a bracket ("Sealed letter" for "Sealed letter for the Harbourmaster"), in the singular or the plural, and by the last word of that ("letter").
// The last word only links when no other item has it; a name is the first item's that has it. Shorter than three letters is never a key.
const ARTICLE = /^(?:the|a|an)\s+/i
const CUT = /\s+(?:for|of|from|to|with)\s+|\s*[(,:;]/i
const otherNumber = (word: string): string => (/ss$/i.test(word) ? `${word}es` : /s$/i.test(word) && word.length > 3 ? word.slice(0, -1) : `${word}s`)

export function nameKeys(items: Array<Pick<ItemDoc, 'id' | 'name'>>): Map<string, string> {
  const strong = new Map<string, string>()
  const weak = new Map<string, Set<string>>()
  const add = (map: Map<string, string>, key: string, id: string) => { const k = key.toLowerCase(); if (k.length >= 3 && !map.has(k)) map.set(k, id) }
  for (const { id, name } of items) {
    const whole = name.trim().replace(/\s+/g, ' ')
    if (!whole) continue
    const bare = whole.replace(ARTICLE, '')
    add(strong, whole, id)
    add(strong, bare, id)
    const head = bare.split(CUT)[0].trim().replace(ARTICLE, '')
    const words = head.split(' ')
    const last = words[words.length - 1]
    if (!head) continue
    add(strong, head, id)
    add(strong, [...words.slice(0, -1), otherNumber(last)].join(' '), id)
    if (words.length > 1) {
      for (const w of [last, otherNumber(last)]) {
        const k = w.toLowerCase()
        if (/^[\p{L}][\p{L}'’-]{2,}$/u.test(w)) weak.set(k, (weak.get(k) ?? new Set()).add(id))
      }
    }
  }
  const keys = new Map(strong)
  for (const [k, ids] of weak) if (ids.size === 1 && !strong.has(k)) keys.set(k, [...ids][0])
  return keys
}

export interface Mention { start: number; end: number; id: string }
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Where the items' names are in a text, longest first where two would overlap.
export function findMentions(text: string, keys: Map<string, string>): Mention[] {
  if (keys.size === 0 || !text) return []
  const words = [...keys.keys()].sort((a, b) => b.length - a.length).map(k => escape(k).replace(/ /g, '\\s+'))
  const re = new RegExp(`(?<![\\p{L}\\p{N}'’])(?:${words.join('|')})(?![\\p{L}\\p{N}])`, 'giu')
  const out: Mention[] = []
  for (const m of text.matchAll(re)) {
    const id = keys.get(m[0].toLowerCase().replace(/\s+/g, ' '))
    if (id && m.index !== undefined) out.push({ start: m.index, end: m.index + m[0].length, id })
  }
  return out
}

// The words around a name: its sentence, cut to about `room` letters on each side (with an ellipsis where it is cut).
export function quoteAround(text: string, start: number, end: number, room = 40): string {
  let s = start
  while (s > 0 && !/[.!?\n]/.test(text[s - 1])) s -= 1
  let e = end
  while (e < text.length && !/[.!?\n]/.test(text[e])) e += 1
  if (e < text.length && text[e] !== '\n') e += 1
  const from = Math.max(s, start - room), to = Math.min(e, end + room)
  return `${from > s ? '…' : ''}${text.slice(from, to).trim()}${to < e ? '…' : ''}`
}

// A name in the draft that no holding places in its scene: the item, the scene, and the words around its first mention there.
export interface Spotted { item: ItemDoc; pointId: string; quote: string }

// The names in each scene's text (its moments' bodies) of items that are not in the scene (see itemsInScene) and not set aside there, once each, in the scenes' order.
export function spottedIn(items: ItemDoc[], points: StoryPoint[], scenes: SceneSetting[], texts: Map<string, string[]>, keys: Map<string, string>): Spotted[] {
  const out: Spotted[] = []
  if (keys.size === 0) return out
  const byId = new Map(items.map(i => [i.id, i]))
  for (const scene of scenes) {
    const bodies = texts.get(scene.pointId) ?? []
    if (bodies.length === 0) continue
    const placed = new Set(itemsInScene(items, points, scene).map(x => x.item.id))
    const seen = new Set<string>()
    for (const text of bodies) {
      for (const m of findMentions(text, keys)) {
        const item = byId.get(m.id)
        if (!item || placed.has(m.id) || seen.has(m.id) || (item.setAside ?? []).includes(scene.pointId)) continue
        seen.add(m.id)
        out.push({ item, pointId: scene.pointId, quote: quoteAround(text, m.start, m.end) })
      }
    }
  }
  return out
}

// The items a holder has had at any time, each with the first point they got it at (null: from the start) and whether they have it at the end of the story.
export function itemsEverHeldBy(items: ItemDoc[], holder: string, points: StoryPoint[]): Array<{ item: ItemDoc; from: string | null; now: boolean }> {
  const out: Array<{ item: ItemDoc; from: string | null; now: boolean }> = []
  for (const item of items) {
    const mine = holdingsInOrder(item, points).find(h => h.holders.includes(holder) && h.amount !== 0)
    if (!mine) continue
    out.push({ item, from: mine.at === '' ? null : mine.at, now: holdingsAt(item, points, null).some(h => h.holders.includes(holder)) })
  }
  return out
}

// How the item is at a point: the last state that has started (null: none has).
export function stateAt(item: ItemDoc, points: StoryPoint[], pointId: string | null): ItemState | null {
  const here = placeOf(pointId, points)
  if (here < 0) return null
  let found: ItemState | null = null
  for (const s of statesInOrder(item, points)) if (position(s, points) <= here) found = s
  return found
}

// The picture and colour an item is drawn with at a point: its state's there (a state may change either), else its own. Empty: none (the picture's own colour).
export function lookAt(item: ItemDoc, points: StoryPoint[], pointId: string | null): { picture: string; colour: string } {
  const s = stateAt(item, points, pointId)
  return { picture: s?.picture || item.picture || '', colour: s?.color || item.color || '' }
}

// The next point after the last holding's (for a new holding or state: the item moves on from where the last one was).
export function nextPointAfter(item: ItemDoc, points: StoryPoint[], list: Array<{ at: string }> = item.holdings): string {
  const known = inOrder(list, points).filter(h => position(h, points) !== Number.MAX_SAFE_INTEGER)
  const last = known[known.length - 1]
  if (!last) return ''
  const i = position(last, points)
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
