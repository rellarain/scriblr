import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { BodyPart, ModelContent, ModelEntry } from '../../../../api/types'
import { draftEntry, modelsBackend } from '../../../../test/characterModelsBackend'
import { pick } from '../../../../test/designerUi'
import { addBodyPart } from './BodyPartMenu'
import DesignerConsole from './DesignerConsole'
import { fitsScheme, hexHsl, rampOf, rampShadow, resolveColour, slotById } from './engine/colour'
import { normalizeContent } from './modelContent'

// Palettes in the shape editor (slice 9f-4): the Overview's Colour palettes section (the genre, a row per slot with its lock, the undertone and the ramp it makes, the hair's
// dyes, the eyebrows' choice, the clothes' scheme) and the Roll section; the Colour tab beside Look and Forms, which makes the palettes and paints the selection.
vi.setConfig({ testTimeout: 90000 })

const seed = JSON.parse(readFileSync(path.resolve(__dirname, '../../../../../../backend/app/seed/body_templates.json'), 'utf-8')) as { templates: Array<{ id: string; content: ModelContent }>; parts: BodyPart[] }
const man = normalizeContent(seed.templates.find(t => t.id === 'man')!.content)
let n = 0
const withHair = (): ModelContent => {
  const r = addBodyPart(man, seed.parts.find(p => p.id === 'hairstyles')!, p => `${p}_pal${++n}`)
  if (!('content' in r)) throw new Error(r.refused)
  return normalizeContent(r.content)
}

async function open(c: ModelContent = man) {
  const backend = modelsBackend([draftEntry('m', c)])
  const user = userEvent.setup()
  render(<DesignerConsole tools="shapes" />)
  await screen.findByRole('region', { name: 'Designer' })
  return { user, backend }
}
const palettes = () => within(screen.getByRole('group', { name: 'Colour palettes' }))
const row = (name: string) => within(palettes().getByRole('group', { name }))
const rolls = () => within(screen.getByRole('group', { name: 'Roll' }))
const pathOf = (id: string) => screen.getByRole('application').querySelector(`path[data-shape="${id}"]`)
const fillOf = (id: string) => /--shape-fill:\s*([^;]+)/.exec(pathOf(id)?.getAttribute('style') ?? '')?.[1].trim() ?? null
const draft = (b: { entries: ModelEntry[] }) => b.entries[0].draft
const save = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Save' }))
const skin = slotById(man, 'k_skin')!, hair = slotById(man, 'k_hair')!
const colour = (slot: typeof skin, name: string) => slot.colours.find(k => k.name === name)!
const pressedName = (r: ReturnType<typeof row>, group: string) => within(r.getByRole('group', { name: group })).getAllByRole('button').find(b => b.getAttribute('aria-pressed') === 'true')?.getAttribute('aria-label') ?? null

describe('the Overview’s Colour palettes section', () => {
  it('has the genres and a row with a lock for every slot, under the Forms section and over the Roll section', async () => {
    await open()
    expect(within(palettes().getByRole('group', { name: 'Genre' })).getAllByRole('button').map(b => b.textContent)).toEqual(['Realistic', 'Fantasy', 'Sci-fi'])
    const rows = palettes().getAllByRole('group').filter(g => g.parentElement?.getAttribute('aria-label') === 'Colour palettes').map(g => g.getAttribute('aria-label'))
    expect(rows).toEqual(['Skin', 'Hair', 'Eyebrows', 'Eyes', 'Lips', 'Clothes', 'Accent', 'Shoes'])
    expect(row('Skin').getByRole('button', { name: 'Lock Skin' })).toHaveAttribute('aria-pressed', 'false')
    const order = [...document.querySelectorAll('[role="group"][aria-label="Forms"], [role="group"][aria-label="Colour palettes"], [role="group"][aria-label="Roll"]')].map(g => g.getAttribute('aria-label'))
    expect(order).toEqual(['Forms', 'Colour palettes', 'Roll'])
  })

  it('chooses a skin, turns it warm, and shows the ramp it makes; the shapes painted from it take it, a darker one its shadow', async () => {
    const { user } = await open()
    const monk7 = colour(skin, 'Monk 7')
    expect(within(row('Skin').getByRole('group', { name: 'Undertone of Skin' })).getByRole('button', { name: 'Warm' })).toBeDisabled()
    await user.click(row('Skin').getByRole('button', { name: 'Skin: Monk 7' }))
    expect(fillOf('browridge')).toBe(monk7.hex)
    await user.click(within(row('Skin').getByRole('group', { name: 'Undertone of Skin' })).getByRole('button', { name: 'Warm' }))
    const warm = resolveColour(skin, { src: 'colour', id: monk7.id, under: 'warm' }, []).css
    expect(fillOf('browridge')).toBe(warm)
    expect(hexHsl(warm)[0]).toBeCloseTo(hexHsl(monk7.hex)[0] + 8, 0)
    expect(row('Skin').getByRole('img', { name: /Ramp of Skin/ })).toBeInTheDocument()
    // a shape a step darker (the ear's hollow) is the ramp's shadow of the colour
    const hollow = man.shapes.find(s => s.slot === 'k_skin' && s.tone === -1 && !s.mirrorOf)!
    expect(fillOf(hollow.id)).toBe(rampShadow(warm, rampOf(skin)))
    // pressed again, the colour goes: the skin is gray
    await user.click(row('Skin').getByRole('button', { name: 'Skin: Monk 7' }))
    expect(fillOf('browridge')).not.toBe(warm)
  })

  it('keeps to the genre: a fantasy skin shows only for Fantasy', async () => {
    const { user } = await open()
    expect(row('Skin').queryByRole('button', { name: 'Skin: Sky' })).not.toBeNull()          // no genre chosen: every colour
    await user.click(within(palettes().getByRole('group', { name: 'Genre' })).getByRole('button', { name: 'Realistic' }))
    expect(row('Skin').queryByRole('button', { name: 'Skin: Sky' })).toBeNull()
    expect(row('Skin').queryByRole('button', { name: 'Skin: Chrome' })).toBeNull()
    await user.click(within(palettes().getByRole('group', { name: 'Genre' })).getByRole('button', { name: 'Fantasy' }))
    expect(row('Skin').getByRole('button', { name: 'Skin: Sky' })).toBeInTheDocument()
    expect(row('Hair').getByText('1 in 4')).toBeInTheDocument()                                // the dye chance for the genre
  })

  it('draws a dye over the hair\'s natural colour, which the eyebrows keep until they are given their own', async () => {
    const c = withHair()
    const { user } = await open(c)
    const brown = colour(hair, 'Brown'), pink = colour(hair, 'Pink')
    // a lock drawn in the hair's colour itself (not a step darker or lighter)
    const hairShape = c.shapes.filter(s => s.slot === 'k_hair' && !s.tone && !s.derive && !s.shade).map(s => s.id).find(id => pathOf(id))!
    expect(within(row('Eyebrows').getByRole('group', { name: 'Colour of Eyebrows' })).getByRole('button', { name: 'Same as hair' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(row('Hair').getByRole('button', { name: 'Hair: Brown' }))
    expect(fillOf(hairShape)).toBe(brown.hex)
    expect(fillOf('browL')).toBe(brown.hex)
    await user.click(within(row('Hair').getByRole('group', { name: 'Dyes of Hair' })).getByRole('button', { name: 'Hair: Pink' }))
    expect(fillOf(hairShape)).toBe(pink.hex)
    expect(fillOf('browL')).toBe(brown.hex)                     // the natural colour stays under the dye, for the brows
    await user.click(within(row('Eyebrows').getByRole('group', { name: 'Colour of Eyebrows' })).getByRole('button', { name: 'Their own' }))
    expect(pressedName(row('Eyebrows'), 'Colours of Eyebrows')).toBe('Eyebrows: Brown')   // they start at the colour nearest the hair's
    await user.click(row('Eyebrows').getByRole('button', { name: 'Eyebrows: Black' }))
    expect(fillOf('browL')).toBe(slotById(c, 'k_brow')!.colours.find(k => k.name === 'Black')!.hex)
    await user.click(within(row('Eyebrows').getByRole('group', { name: 'Colour of Eyebrows' })).getByRole('button', { name: 'Same as hair' }))
    expect(fillOf('browL')).toBe(brown.hex)
  })

  it('rolls everything but a locked row, and Roll back puts the look back', async () => {
    const { user } = await open()
    await user.click(row('Skin').getByRole('button', { name: 'Skin: Monk 3' }))
    await user.click(row('Skin').getByRole('button', { name: 'Lock Skin' }))
    const lips = new Set<string | null>()
    for (let i = 0; i < 6; i++) {
      await user.click(rolls().getByRole('button', { name: 'Roll' }))
      expect(fillOf('browridge')).toBe(colour(skin, 'Monk 3').hex)
      lips.add(pressedName(row('Lips'), 'Colours of Lips'))
    }
    expect(lips.size).toBeGreaterThan(1)
    expect(rolls().getByLabelText('Seed of the roll')).toHaveTextContent(/^seed \d+$/)
    const before = pressedName(row('Lips'), 'Colours of Lips')
    await user.click(rolls().getByRole('button', { name: 'Roll' }))
    await user.click(rolls().getByRole('button', { name: 'Roll back' }))
    expect(pressedName(row('Lips'), 'Colours of Lips')).toBe(before)
  })

  it('rolls the accent in the scheme chosen for it with the clothes', async () => {
    const { user } = await open()
    const scheme = () => within(row('Accent').getByRole('group', { name: 'Scheme of Accent' }))
    await user.click(scheme().getByRole('button', { name: 'Complementary' }))
    expect(scheme().getByRole('button', { name: 'Complementary' })).toHaveAttribute('aria-pressed', 'true')
    const cloth = slotById(man, 'k_cloth')!, accent = slotById(man, 'k_accent')!
    const hslOf = (slot: typeof cloth, label: string | null) => { const k = slot.colours.find(x => `${slot.name}: ${x.name}` === label); if (!k) return null; const [h, s, l] = hexHsl(k.hex); return { h, s, l } }
    let checked = 0
    for (let i = 0; i < 12; i++) {
      await user.click(rolls().getByRole('button', { name: 'Roll' }))
      // a roll may take a swatch of the palette instead of a default colour (3 times in 10): those rolls are skipped here
      const main = hslOf(cloth, pressedName(row('Clothes'), 'Colours of Clothes')), other = hslOf(accent, pressedName(row('Accent'), 'Colours of Accent'))
      if (!main || !other) continue
      if (accent.colours.some(k => { const [h, s, l] = hexHsl(k.hex); return fitsScheme('complementary', main, { h, s, l }) })) { expect(fitsScheme('complementary', main, other)).toBe(true); checked++ }
    }
    expect(checked).toBeGreaterThan(0)
    await user.click(scheme().getByRole('button', { name: 'Complementary' }))           // pressed again: any scheme
    expect(scheme().getAllByRole('button').every(b => b.getAttribute('aria-pressed') === 'false')).toBe(true)
  })

  it('keeps the look as a variant of the model', async () => {
    const { user, backend } = await open()
    await user.click(row('Eyes').getAllByRole('button', { name: /^Eyes: / })[0])
    await user.click(rolls().getByRole('button', { name: 'Save as a variant' }))
    await save(user)
    expect(draft(backend).presets!.some(p => p.kind === 'Variant' && p.picks?.k_eye)).toBe(true)
  })
})

describe('the Colour tab in the shape editor', () => {
  it('sits beside Look and Forms and makes the palettes: genres, slots, and the open slot\'s settings', async () => {
    const { user, backend } = await open()
    await user.click(screen.getByRole('tab', { name: 'Colour' }))
    expect(screen.queryByRole('region', { name: 'Test colours' })).toBeNull()          // the Overview chooses
    const slots = within(screen.getByRole('region', { name: 'Slots of the model' }))
    expect(within(slots.getByRole('group', { name: 'Slot to edit' })).getAllByRole('button').map(b => b.textContent)).toEqual(['Skin', 'Hair', 'Eyebrows', 'Eyes', 'Lips', 'Clothes', 'Accent', 'Shoes'])
    const slotBox = within(slots.getByRole('group', { name: 'Slot Skin' }))
    expect(within(slotBox.getByRole('group', { name: 'Default colours of Skin' })).getAllByText(/^(Every genre|Fantasy|Sci-fi)$/).map(e => e.textContent)).toEqual(['Every genre', 'Fantasy', 'Sci-fi'])
    expect(within(slotBox.getByRole('group', { name: 'Undertone shift of Skin' })).getByText('8°')).toBeInTheDocument()
    // the ramp, one step at a time
    const ramp = within(slotBox.getByRole('group', { name: 'Ramp of Skin' }))
    expect(within(ramp.getByRole('group', { name: 'Shadow hue of Skin' })).getByText('8° to red')).toBeInTheDocument()
    await user.click(ramp.getByRole('button', { name: 'Lower Shadow lightness of Skin' }))
    expect(within(ramp.getByRole('group', { name: 'Shadow lightness of Skin' })).getByText('−8')).toBeInTheDocument()
    // the chance of a fantasy skin
    const chances = within(slotBox.getByRole('group', { name: 'Genre chances of Skin' }))
    await user.click(chances.getByRole('button', { name: 'Raise Chance of a Fantasy colour of Skin' }))
    await save(user)
    const saved = slotById(draft(backend), 'k_skin')!
    expect(saved.ramp?.shadow).toEqual({ l: -8, s: 10, h: 8 })
    expect(saved.chance).toEqual({ g_fantasy: 34, g_scifi: 17 })
  })

  it('sets the hair\'s dye chances, makes a colour a dye, and what the dye does to the eyebrows', async () => {
    const { user, backend } = await open()
    await user.click(screen.getByRole('tab', { name: 'Colour' }))
    const slots = within(screen.getByRole('region', { name: 'Slots of the model' }))
    await user.click(within(slots.getByRole('group', { name: 'Slot to edit' })).getByRole('button', { name: 'Hair' }))
    const slotBox = within(slots.getByRole('group', { name: 'Slot Hair' }))
    const dyes = within(slotBox.getByRole('group', { name: 'Dye chances of Hair' }))
    expect(within(dyes.getByRole('group', { name: 'Dye chance of Hair in Realistic' })).getByText('10 %')).toBeInTheDocument()
    fireEvent.click(dyes.getByRole('button', { name: 'Raise Dye chance of Hair in Realistic' }), { shiftKey: true })
    await user.click(within(slotBox.getByRole('group', { name: 'Eyebrows with a dye' })).getByRole('button', { name: 'The dye' }))
    await user.click(slotBox.getByRole('button', { name: 'Edit Black' }))
    await user.click(within(slotBox.getByRole('group', { name: 'Edit colour Black' })).getByRole('button', { name: 'A dye' }))
    await save(user)
    const d = draft(backend)
    expect(slotById(d, 'k_hair')!.dyeChance).toEqual({ g_realistic: 20, g_fantasy: 25, g_scifi: 25 })
    expect(slotById(d, 'k_hair')!.colours.find(k => k.name === 'Black')!.dye).toBe(true)
    expect(slotById(d, 'k_brow')!.followsDye).toBe(true)
  })

  it('paints the selection: its slot, and its paint', async () => {
    const { user, backend } = await open()
    await pick(user, 'Brow ridge')
    await user.click(screen.getByRole('tab', { name: 'Colour' }))
    const chips = within(screen.getByRole('region', { name: 'Colour of the selection' }))
    expect(chips.getByRole('button', { name: 'Skin' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('region', { name: 'Paint of the selection' })).toBeInTheDocument()
    // the slot of the selection opens below
    expect(within(screen.getByRole('group', { name: 'Slot to edit' })).getByRole('button', { name: 'Skin' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(chips.getByRole('button', { name: 'Lips' }))
    await save(user)
    expect(draft(backend).shapes.find(s => s.id === 'browridge')!.slot).toBe('k_lip')
  })

  it('brings an older model\'s genres up to date', async () => {
    const old: ModelContent = { ...man, genres: [{ id: 'g_fiction', name: 'Fiction' }, { id: 'g_fantasy', name: 'Fantasy' }, { id: 'g_nonfiction', name: 'Non-fiction' }], slots: man.slots!.map(s => ({ ...s, colours: s.colours.map(k => ({ ...k, genres: k.genres.filter(g => g === 'g_fantasy') })) })) }
    const { user, backend } = await open(old)
    await user.click(screen.getByRole('tab', { name: 'Colour' }))
    const genres = within(screen.getByRole('region', { name: 'Genres of the model' }))
    await user.click(genres.getByRole('button', { name: 'Update the genres' }))
    expect(genres.queryByRole('group', { name: 'Older genres' })).toBeNull()
    await save(user)
    expect(draft(backend).genres).toEqual([{ id: 'g_realistic', name: 'Realistic' }, { id: 'g_fantasy', name: 'Fantasy' }, { id: 'g_scifi', name: 'Sci-fi' }])
  })
})
