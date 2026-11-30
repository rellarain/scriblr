import type { GarmentLayer, GarmentPart, ModelContent, ModelObject, ModelPreset } from '../../../../../api/types'
import { NAME_MAX, randomId, type MakeId } from '../modelContent'
import type { Rng } from './colour'
import { freshFormId } from './formEdit'
import { presetsOf } from './forms'
import { GARMENT_LAYER_ORDER } from './garmentKinds'
import { garmentsOf } from './garments'
import { LIMITS } from './limits'
import { done, fail, type Edit } from './rigEdit'

// Outfits (slice 9f-5): what the test character wears, as a row per layer (Underwear, Base, Mid, Outer, Accessories) of the model's garments. A garment is worn when it is
// not switched off. In a layer, garments for the same part of the body take turns (one top, one pair of shoes), and a dress takes the place of a top and a bottom. A
// named outfit is a preset of the kind Outfit that switches off what is not worn; Roll also rolls the layers that are not locked. Pure.

export const OUTFIT_KIND = 'Outfit'
export const LAYER_LOCK = 'layer:'
export const layerLockKey = (layer: GarmentLayer): string => `${LAYER_LOCK}${layer}`
export const lockedLayers = (locks: readonly string[]): GarmentLayer[] => locks.filter(k => k.startsWith(LAYER_LOCK)).map(k => k.slice(LAYER_LOCK.length) as GarmentLayer)

export interface OutfitRow { layer: GarmentLayer; garments: ModelObject[]; worn: string[] }

export const isWorn = (o: ModelObject, hidden: readonly string[]): boolean => !hidden.includes(o.id)

// The rows: every layer, its garments and the ones worn.
export function outfitRows(c: ModelContent, hidden: readonly string[]): OutfitRow[] {
  const all = garmentsOf(c)
  return GARMENT_LAYER_ORDER.map(layer => {
    const garments = all.filter(o => o.garment!.layer === layer)
    return { layer, garments, worn: garments.filter(o => isWorn(o, hidden)).map(o => o.id) }
  })
}

// Whether two parts take each other's place (the same part, or a dress and a top or a bottom).
const clash = (a: GarmentPart, b: GarmentPart): boolean => a === b || (a === 'full' && (b === 'top' || b === 'bottom')) || (b === 'full' && (a === 'top' || a === 'bottom'))

// Put a garment on (or take it off when it is worn): what it clashes with in its layer comes off. The switched-off list as it is then.
export function toggleWorn(c: ModelContent, hidden: readonly string[], objectId: string): string[] {
  const o = c.objects.find(x => x.id === objectId)
  if (!o?.garment) return [...hidden]
  if (isWorn(o, hidden)) return [...hidden, o.id]
  const off = garmentsOf(c).filter(x => x.id !== o.id && x.garment!.layer === o.garment!.layer && clash(x.garment!.part, o.garment!.part)).map(x => x.id)
  return [...new Set([...hidden.filter(h => h !== o.id), ...off])]
}

// Nothing worn in a layer.
export function wearNone(c: ModelContent, hidden: readonly string[], layer: GarmentLayer): string[] {
  return [...new Set([...hidden, ...garmentsOf(c).filter(o => o.garment!.layer === layer).map(o => o.id)])]
}

const pick = <T,>(list: T[], rng: Rng): T => list[Math.min(list.length - 1, Math.floor(rng() * list.length))]

// A new outfit for the layers that are not locked: underwear always (one of each part), a base of a top and a bottom or a dress, a mid and an outer layer about half the
// time, and each kind of accessory now and then. Every other thing switched off stays as it is.
export function rollOutfit(c: ModelContent, rng: Rng, hidden: readonly string[], locks: readonly string[]): string[] {
  const locked = new Set(lockedLayers(locks))
  const rows = outfitRows(c, hidden)
  let next = [...hidden]
  for (const row of rows) {
    if (locked.has(row.layer) || row.garments.length === 0) continue
    const ids = new Set(row.garments.map(o => o.id))
    next = next.filter(h => !ids.has(h))
    const parts = new Map<GarmentPart, ModelObject[]>()
    for (const o of row.garments) parts.set(o.garment!.part, [...(parts.get(o.garment!.part) ?? []), o])
    const wear = new Set<string>()
    if (row.layer === 'base') {
      // a dress, or a top and a bottom (either alone when the other part has nothing)
      const combos: string[][] = [...(parts.get('full') ?? []).map(o => [o.id])]
      const tops = parts.get('top') ?? [], bottoms = parts.get('bottom') ?? []
      if (tops.length || bottoms.length) for (const t of tops.length ? tops : [null]) for (const b of bottoms.length ? bottoms : [null]) combos.push([t?.id, b?.id].filter((x): x is string => !!x))
      for (const id of pick(combos, rng) ?? []) wear.add(id)
      for (const [part, list] of parts) if (part !== 'full' && part !== 'top' && part !== 'bottom') wear.add(pick(list, rng).id)
    } else {
      const chance = row.layer === 'underwear' ? 1 : row.layer === 'accessory' ? 0.6 : 0.5
      const order = [...parts.keys()]
      for (const part of order) {
        if (rng() >= chance) continue
        // a dress-like garment of the layer covers a top and a bottom
        if ((part === 'top' || part === 'bottom') && [...wear].some(id => c.objects.find(o => o.id === id)?.garment?.part === 'full')) continue
        if (part === 'full' && [...wear].some(id => { const p = c.objects.find(o => o.id === id)?.garment?.part; return p === 'top' || p === 'bottom' })) continue
        wear.add(pick(parts.get(part)!, rng).id)
      }
    }
    for (const o of row.garments) if (!wear.has(o.id)) next.push(o.id)
  }
  return [...new Set(next)]
}

// The outfit worn now kept as a named outfit (a preset of the kind Outfit that switches off the garments not worn).
export function saveOutfit(c: ModelContent, hidden: readonly string[], name: string, make: MakeId = randomId): Edit & { presetId?: string } {
  if (presetsOf(c).length >= LIMITS.presetsMax) return fail(`A model may have at most ${LIMITS.presetsMax} presets.`)
  const garments = garmentsOf(c)
  if (!garments.length) return fail('The model has no garments yet: add one from the Garment menu.')
  const id = freshFormId(presetsOf(c).map(p => p.id), 'p', make)
  const preset: ModelPreset = { id, name: name.trim().slice(0, NAME_MAX) || 'Outfit', kind: OUTFIT_KIND, values: {}, hidden: garments.filter(o => !isWorn(o, hidden)).map(o => o.id) }
  return { ...done({ ...c, presets: [...presetsOf(c), preset] }), presetId: id }
}

// The model's named outfits.
export const outfitsOf = (c: ModelContent): ModelPreset[] => presetsOf(c).filter(p => p.kind.trim().toLowerCase() === OUTFIT_KIND.toLowerCase())
