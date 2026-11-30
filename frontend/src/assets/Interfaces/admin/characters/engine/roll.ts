import type { ModelContent, ModelFallSide, ModelSwatch } from '../../../../../api/types'
import { paintSource, rollChoices, type Rng, type Scheme, type SlotChoices } from './colour'
import { axesFor, blendBase, classKey, classesOf, formKey, isBlend, membersOf, type Amounts, type Choices } from './forms'
import { descendantsOf } from './rig'
import { FALL_SIDES } from '../modelContent'
import { rollOutfit } from './outfits'

// Rolling the look of the test character: a new colour for every colour slot (a default colour that fits the genre, or a swatch of the palette), a form on every axis
// and the member of every family that is shown. Things that are LOCKED (an object or a group, and everything in it) are left as they are: their forms and members, and
// the colours of the slots they are painted from. Nothing here is saved.
// Slice 9f-3: a lock can also be one axis (its form-choice key, "objectId.axisId"), and a blend axis that rolls a form other than its base rolls an amount too (40 to 100 %).

// The ids of everything a lock covers: the locked groups with the groups hung under them, and every object in those, and the locked objects.
export function lockedThings(c: ModelContent, locks: readonly string[]): { groups: Set<string>; objects: Set<string> } {
  const groups = new Set<string>(), objects = new Set<string>()
  for (const id of locks) {
    if (c.groups.some(g => g.id === id)) for (const g of [id, ...descendantsOf(c, id)]) groups.add(g)
    else if (c.objects.some(o => o.id === id)) objects.add(id)
  }
  for (const g of c.groups) if (groups.has(g.id)) for (const o of g.objects) objects.add(o)
  return { groups, objects }
}

// The slots a locked thing is painted from (so rolling leaves their colour alone).
export function lockedSlots(c: ModelContent, objects: ReadonlySet<string>): Set<string> {
  const out = new Set<string>()
  for (const o of c.objects) {
    if (!objects.has(o.id)) continue
    for (const sid of o.shapes) {
      const s = c.shapes.find(x => x.id === sid)
      const slot = s ? paintSource(c, s).slot : null
      if (slot) out.add(slot.id)
    }
  }
  return out
}

// Slice 9f-4: a lock can also be a colour slot's row on the Overview ("slot:slotId"), and the clothes' accent is rolled with them in a colour scheme (none: any).
export const SLOT_LOCK = 'slot:'
export const slotLockKey = (slotId: string): string => `${SLOT_LOCK}${slotId}`
export const lockedSlotIds = (locks: readonly string[]): string[] => locks.filter(k => k.startsWith(SLOT_LOCK)).map(k => k.slice(SLOT_LOCK.length))

// Slice 9f-5: what is switched off goes in too, and a model with garments rolls an outfit (the layers that are not locked, "layer:<layer>"): the switched-off list after it.
export interface RollInput { genre: string | null; locks: readonly string[]; forms: Choices; choices: SlotChoices; palette: ModelSwatch[]; fall?: ModelFallSide; amounts?: Amounts; scheme?: Scheme | null; hidden?: readonly string[] }
export interface RollResult { forms: Choices; choices: SlotChoices; fall: ModelFallSide; amounts: Amounts; hidden?: string[] }

const pick = <T,>(list: T[], rng: Rng): T => list[Math.min(list.length - 1, Math.floor(rng() * list.length))]

export function rollLook(c: ModelContent, rng: Rng, input: RollInput): RollResult {
  const locked = lockedThings(c, input.locks)
  const forms: Choices = { ...input.forms }
  const amounts: Amounts = { ...(input.amounts ?? {}) }
  const lockedAxes = new Set(input.locks)
  for (const o of c.objects) {
    if (locked.objects.has(o.id)) continue
    for (const a of axesFor(c, o)) {
      if (a.options.length === 0 || lockedAxes.has(formKey(o.id, a.id))) continue
      // an axis that Randomise only sometimes changes (a beard, a hair cut) keeps the form it shows the rest of the time; the dice are thrown for it only when it has a chance
      // an axis rolled only in some genres is left alone for a figure of another genre, or none
      if (a.genres && a.genres.length > 0 && !(input.genre && a.genres.includes(input.genre))) continue
      const chance = a.roll ?? 100
      if (chance < 100 && (chance <= 0 || rng() * 100 >= chance)) continue
      const key = formKey(o.id, a.id), form = pick(a.options, rng)
      forms[key] = form.id
      if (isBlend(a) && form.id !== blendBase(a)?.id) amounts[key] = 40 + 10 * Math.min(6, Math.floor(rng() * 7))
      else delete amounts[key]
    }
  }
  for (const k of classesOf(c)) {
    const members = membersOf(c, k.id)
    if (!k.exclusive || members.length === 0) continue
    // a family stays as it is when its pattern or any member is locked
    if (locked.objects.has(k.template) || members.some(m => locked.objects.has(m.id))) continue
    forms[classKey(k.id)] = pick(members, rng).id
  }
  const keep = lockedSlots(c, locked.objects)
  for (const id of lockedSlotIds(input.locks)) keep.add(id)
  const choices = rollChoices(c, rng, input.palette, input.choices, { genre: input.genre, keep, scheme: input.scheme ?? null })
  // the side things fall to is rolled too, when something in the model hangs and nothing that hangs is locked (drawn last, so a model with nothing that hangs rolls as it did)
  let fall: ModelFallSide = input.fall ?? 'down'
  const falling = new Set(c.ranges.flatMap(r => r.drives.filter(d => d.kind === 'fall' && d.shape).map(d => d.shape as string)))
  if (falling.size > 0 && !c.objects.some(o => locked.objects.has(o.id) && o.shapes.some(sid => falling.has(sid)))) fall = pick(FALL_SIDES, rng)
  // the outfit last of all, so a model with no garments rolls as it did
  if (c.objects.some(o => o.garment)) return { forms, choices, fall, amounts, hidden: rollOutfit(c, rng, input.hidden ?? [], input.locks) }
  return { forms, choices, fall, amounts }
}
