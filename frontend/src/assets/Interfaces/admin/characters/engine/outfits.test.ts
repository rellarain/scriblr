import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { ModelContent } from '../../../../../api/types'
import { normalizeContent } from '../modelContent'
import { addGarment } from './garments'
import { layerLockKey, outfitRows, outfitsOf, rollOutfit, saveOutfit, toggleWorn, wearNone } from './outfits'
import { applyPreset, restState } from './presets'
import { seededRng } from './previews'
import { rollLook } from './roll'

// Outfits (slice 9f-5): a row per layer of what is worn, garments for the same part taking turns, named outfits as presets, and Roll rolling the unlocked layers.
vi.setConfig({ testTimeout: 120000 })

const seed = JSON.parse(readFileSync(new URL('../../../../../../../backend/app/seed/body_templates.json', import.meta.url), 'utf-8')) as { templates: Array<{ id: string; content: ModelContent }> }
const tpl = (id: string) => normalizeContent(seed.templates.find(t => t.id === id)!.content)
let n = 0
const make = (p: string) => `${p}_o${++n}`
const ids: Record<string, string> = {}
let c = tpl('woman')
for (const k of ['briefs', 'bra', 'tshirt', 'jeans', 'alineDress', 'sweater', 'jacket', 'coat', 'shoes', 'boots', 'hat']) {
  const r = addGarment(c, k, make)
  if ('refused' in r) throw new Error(r.refused)
  c = r.content; ids[k] = r.objectId
}

describe('the outfit rows', () => {
  it('has every layer in order, with its garments, all worn to start with', () => {
    const rows = outfitRows(c, [])
    expect(rows.map(r => r.layer)).toEqual(['underwear', 'base', 'mid', 'outer', 'accessory'])
    expect(rows[1].garments.map(o => o.id)).toEqual([ids.tshirt, ids.jeans, ids.alineDress])
    expect(rows[1].worn).toHaveLength(3)
  })
  it('takes turns: a dress takes off the top and the bottom, a top takes off the dress; boots take off the shoes', () => {
    let hidden = [ids.alineDress]
    hidden = toggleWorn(c, hidden, ids.alineDress)
    expect(hidden).toContain(ids.tshirt)
    expect(hidden).toContain(ids.jeans)
    expect(hidden).not.toContain(ids.alineDress)
    hidden = toggleWorn(c, hidden, ids.tshirt)
    expect(hidden).toContain(ids.alineDress)
    // the jeans stay off: only the dress made way
    expect(hidden).toContain(ids.jeans)
    const shoes = toggleWorn(c, [ids.shoes, ids.boots], ids.boots)
    expect(shoes).toContain(ids.shoes)
    expect(shoes).not.toContain(ids.boots)
  })
  it('takes a worn garment off when pressed again, and None takes off a whole layer', () => {
    expect(toggleWorn(c, [], ids.hat)).toContain(ids.hat)
    const none = wearNone(c, [], 'outer')
    expect(none).toEqual(expect.arrayContaining([ids.jacket, ids.coat]))
    expect(outfitRows(c, none)[3].worn).toEqual([])
  })
})

describe('rolling an outfit', () => {
  it('wears a top and a bottom or a dress, one of each part in a layer, and leaves locked layers as they are', () => {
    for (let s = 1; s <= 20; s++) {
      const hidden = rollOutfit(c, seededRng(s), [ids.hat], [layerLockKey('accessory')])
      const rows = outfitRows(c, hidden)
      const base = rows[1].worn
      expect(base.length === 1 ? base[0] === ids.alineDress : base.includes(ids.tshirt) && base.includes(ids.jeans)).toBe(true)
      expect(rows[0].worn.sort()).toEqual([ids.briefs, ids.bra].sort())
      expect(rows[3].worn.length).toBeLessThanOrEqual(1)
      // the locked accessories: the hat stays off, the shoes and boots stay on
      expect(hidden).toContain(ids.hat)
      expect(hidden).not.toContain(ids.shoes)
    }
  })
  it('is the same for the same seed, and comes last in a roll of the look (a model with no garments rolls as before)', () => {
    expect(rollOutfit(c, seededRng(7), [], [])).toEqual(rollOutfit(c, seededRng(7), [], []))
    const input = { genre: null, locks: [], forms: {}, choices: {}, palette: [] }
    expect(rollLook(c, seededRng(3), input).hidden).toBeDefined()
    const plain = tpl('woman')
    expect(rollLook(plain, seededRng(3), input).hidden).toBeUndefined()
    expect(rollLook(plain, seededRng(3), input).choices).toEqual(rollLook(plain, seededRng(3), { ...input, hidden: [] }).choices)
  })
})

describe('named outfits', () => {
  it('keeps what is worn as an outfit (a preset of the kind Outfit) and puts it back', () => {
    const worn = toggleWorn(c, [...wearNone(c, [], 'outer'), ids.alineDress], ids.alineDress)
    const e = saveOutfit(c, worn, 'Summer', make)
    if (!e.ok) throw new Error(e.reason)
    const p = outfitsOf(e.content)[0]
    expect(p.kind).toBe('Outfit')
    expect(p.name).toBe('Summer')
    expect(p.hidden).toEqual(expect.arrayContaining([ids.jacket, ids.coat, ids.tshirt, ids.jeans]))
    const back = applyPreset(e.content, { ...restState(e.content), hidden: [] }, p)
    expect(new Set(back.hidden)).toEqual(new Set(p.hidden))
  })
  it('needs a garment to keep', () => {
    expect(saveOutfit(tpl('man'), [], 'Empty', make).ok).toBe(false)
  })
})
