import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { CharacterDoc } from '../../../../api/types'
import { newCharacter } from '../../../../designSystem/mockCharacters'
import { charactersBackend } from '../../../../test/charactersBackend'
import CharactersConsole from './CharactersConsole'
import { ToolSavesContext, createToolSaves } from '../../../../lib/toolSaves'
import { BODY_PRESETS, choose, lookOfPortrait, withPreset } from './creator/look'
import { renderLook, standingBox } from './creator/render'
import { starterLibrary } from './creator/starterSet'
import { bodyTileLook } from './creator/tiles'
import { BODY_LIMBS_KEY, BODY_MORE_KEY } from './CreatorSection'
import { readableInk } from './creator/geometry'
import { LIST_WIDTH_KEY } from './listWidth'
import { __resetSettingsForTests, getKv } from '../../../../settings/settingsStore'

const ada = (): CharacterDoc => newCharacter('chr_a', { name: 'Ada' }, 0)
const bram = (): CharacterDoc => newCharacter('chr_b', { name: 'Bram' }, 1)

type User = ReturnType<typeof userEvent.setup>

// These tests open the console on the words (Appearance); `look` goes on to the Look section (the character creator), where they work.
async function open(cast: CharacterDoc[] = [ada(), bram()], look = true) {
  const backend = charactersBackend(cast)
  render(<CharactersConsole projectId="p1" initialSection="appearance" />)
  await screen.findByRole('heading', { name: 'Characters', level: 2 })
  const user = userEvent.setup()
  if (look && cast.length > 0) {
    await user.click(await screen.findByRole('button', { name: 'Look' }))
    await screen.findByRole('tablist', { name: 'What to change' })
  }
  return { backend, user }
}
type Backend = ReturnType<typeof charactersBackend>
const save = () => screen.getByRole('button', { name: 'Save' })
// (What the console remembers for the writer, its section and its tab, is saved to the settings: those are not saves of a character.)
const puts = (b: Backend) => b.fetch.mock.calls.filter(c => (c[1] as RequestInit | undefined)?.method === 'PUT' && !String(c[0]).includes('/user-settings/'))
const lastPut = (b: Backend) => JSON.parse((puts(b).at(-1)![1] as RequestInit).body as string) as CharacterDoc
// Open a tab of the creator, and press a tile of a category's choices.
const tab = (user: User, name: string) => user.click(screen.getByRole('tab', { name }))
const tiles = (category: string) => within(screen.getByRole('group', { name: `${category} choices` }))
const tile = (category: string, name: string) => tiles(category).getByRole('button', { name })

describe('the Characters console', () => {
  it('lists the cast and opens the first character, drawn from its look', async () => {
    await open()
    const list = within(await screen.findByRole('navigation', { name: 'Cast' }))
    expect(list.getAllByRole('button', { name: /^Open / }).map(b => b.textContent)).toEqual(['Ada', 'Bram'])
    expect(await screen.findByRole('img', { name: 'Ada, portrait' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'The look' })).getByText('Ada')).toBeInTheDocument()
  })

  it('says so when there is no cast, and makes a character with the plus', async () => {
    const { backend, user } = await open([])
    expect(await screen.findByText(/Make a character to start/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'New character' }))
    expect(await screen.findByRole('textbox', { name: 'Name of the character' })).toHaveValue('Unnamed character')
    await user.click(screen.getByRole('button', { name: 'Look' }))
    expect(await screen.findByRole('img', { name: 'Unnamed character, portrait' })).toBeInTheDocument()
    expect(backend.of('POST')).toHaveLength(1)
  })

  it('shows the role and the age from the profile under the name', async () => {
    const doc = ada()
    doc.profile = { ...doc.profile, role: 'Navigator', age: '29' }
    await open([doc])
    expect(await screen.findByText('Navigator · age 29')).toBeInTheDocument()
  })

  it('keeps a pick waiting until Save, then saves the character whole', async () => {
    const { backend, user } = await open()
    expect(save()).toBeDisabled()
    await tab(user, 'Hair and colours')
    await user.click(tile('hair', 'Afro'))
    expect(puts(backend)).toHaveLength(0)
    expect(save()).toBeEnabled()
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).creatorLook?.parts.hair).toEqual(['hair.afro'])
    expect(lastPut(backend).name).toBe('Ada')
  })
})

describe('the cast list', () => {
  const rows = () => within(screen.getByRole('navigation', { name: 'Cast' })).getAllByRole('listitem')
  const cardOf = (row: HTMLElement) => ({ bg: row.style.getPropertyValue('--cardBg'), ink: row.style.getPropertyValue('--cardInk') })
  // Ada has the usual tile; Bram a tile of his own (on his look).
  const withBram = (): CharacterDoc[] => { const b = bram(); b.creatorLook = { ...lookOfPortrait(b.portrait), tile: '#e9d39a' }; return [ada(), b] }

  it('shows each character as a card: the portrait on the character\'s own colour, and the name', async () => {
    await open(withBram())
    await screen.findByRole('img', { name: 'Ada, portrait' })
    const [ada, bram] = rows()
    // the colour of each character's tile is the card's background, and the ink is one that can be read on it
    expect(cardOf(ada)).toEqual({ bg: '#e6d6c3', ink: readableInk('#e6d6c3') })
    expect(cardOf(bram)).toEqual({ bg: '#e9d39a', ink: readableInk('#e9d39a') })
    for (const row of [ada, bram]) {
      const open = within(row).getByRole('button', { name: /^Open / })
      // a portrait that is only a picture (hidden from a screen reader: the button already says whose it is), and the name as the only text
      const art = open.querySelector('svg')
      expect(art).not.toBeNull()
      expect(art).toHaveAttribute('aria-hidden', 'true')
      expect(art).not.toHaveAttribute('role')
      await waitFor(() => expect(open.querySelectorAll('path').length).toBeGreaterThan(20))
      expect(row.classList.contains('charRowItem--card')).toBe(true)
    }
    expect(within(ada).getByRole('button', { name: 'Open Ada' })).toHaveAttribute('aria-current', 'true')
    expect(within(bram).getByRole('button', { name: 'Open Bram' })).not.toHaveAttribute('aria-current')
    // the tools are still there, with their names
    for (const name of ['Save Ada to a file', 'Copy Ada', 'Delete Ada']) expect(within(ada).getByRole('button', { name })).toBeInTheDocument()
  })

  it('shows the open character\'s tile colour as it is chosen, before Save, and the others as they were', async () => {
    const { backend, user } = await open(withBram())
    expect(cardOf(rows()[0]).bg).toBe('#e6d6c3')
    await tab(user, 'Hair and colours')
    await user.click(within(screen.getByRole('group', { name: 'Tile' })).getByRole('button', { name: 'Tile #d9d0ec' }))
    expect(puts(backend)).toHaveLength(0)
    expect(cardOf(rows()[0])).toEqual({ bg: '#d9d0ec', ink: readableInk('#d9d0ec') })
    expect(cardOf(rows()[1]).bg).toBe('#e9d39a')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    // once saved, the list has it from the server's answer too
    expect(cardOf(rows()[0]).bg).toBe('#d9d0ec')
    expect(lastPut(backend).creatorLook?.tile).toBe('#d9d0ec')
  })

  it('takes a colour that is not a colour as the default tile, and still reads it', async () => {
    const odd = ada()
    odd.portrait = { ...odd.portrait, tileColor: 'not-a-colour' }
    await open([odd])
    const { bg, ink } = cardOf(rows()[0])
    expect(bg).toBe('#e6d6c3')
    expect(ink).toBe(readableInk('#e6d6c3'))
  })

  it('is written as a row beside a larger card below: the stylesheet right-aligns the name and stacks the card with the name first in a narrow console', async () => {
    const { readFileSync } = await import('node:fs')
    const path = await import('node:path')
    const css = readFileSync(path.resolve(__dirname, 'characters.scss'), 'utf-8')
    // The base (wide) rules come first: the name is right-aligned, the portrait small and square, in a row.
    const card = /\.charRowCard \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? ''
    expect(card).toMatch(/\.charCardName \{[^}]*text-align: right/)
    expect(card).toMatch(/\.charPortraitArt \{[^}]*width: 52px; height: 52px/)
    expect(card).not.toMatch(/flex-direction: column/)
    // The narrow overrides are in the console's own @container block, after those rules: the name above a larger portrait.
    const wideAt = css.indexOf('.charRowCard {')
    const narrowAt = css.indexOf('@container charPage (max-width: 859px)')
    expect(wideAt).toBeGreaterThan(0)
    expect(narrowAt).toBeGreaterThan(wideAt)
    const narrow = css.slice(narrowAt)
    const narrowCard = /\.charRowCard \{([\s\S]*?)\n  \}/.exec(narrow)?.[1] ?? ''
    expect(narrowCard).toMatch(/flex-direction: column/)
    expect(narrowCard).toMatch(/\.charCardName \{[^}]*order: -1/)
    expect(narrowCard).toMatch(/\.charPortraitArt \{[^}]*max-width: 88px/)
    expect(narrow).toMatch(/\.charRows \{[^}]*display: grid/)
  })

  it('lays nothing over a card\'s portrait at rest: the tools\' ground is drawn only while they show', async () => {
    const { readFileSync } = await import('node:fs')
    const path = await import('node:path')
    const css = readFileSync(path.resolve(__dirname, 'characters.scss'), 'utf-8')
    const tools = /\n\.charRowTools \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(tools).toMatch(/position: absolute/)
    expect(tools).not.toMatch(/background/)
    expect(css).toMatch(/\.charRowItem:hover \.charRowTools, \.charRowItem:focus-within \.charRowTools \{ background: var\(--cardBg\); \}/)
  })

  it('leaves no literal colour in the card\'s rules (the colours are the character\'s, set on the card), and leaves the items list alone', async () => {
    const { readFileSync } = await import('node:fs')
    const path = await import('node:path')
    const css = readFileSync(path.resolve(__dirname, 'characters.scss'), 'utf-8')
    const rules = css.slice(css.indexOf('.charRowItem--card {'), css.indexOf('.charRowTools {'))
    expect(rules.length).toBeGreaterThan(200)
    expect(rules).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|\b(white|black)\b/)
    expect(rules).toMatch(/var\(--cardBg\)/)
    expect(rules).toMatch(/var\(--cardInk\)/)
    const items = readFileSync(path.resolve(__dirname, '../items/ItemsConsole.tsx'), 'utf-8')
    expect(items).not.toContain('charRowItem--card')
  })
})

describe('the width of the cast list', () => {
  const handle = () => screen.getByRole('separator', { name: 'Cast width' })
  const column = () => document.querySelector('.charListCol') as HTMLElement
  const widthVar = () => column().style.getPropertyValue('--char-list-w')
  // jsdom lays nothing out: the console is 1000px wide, and the column is as wide as its variable says (200px when it has none), held as the CSS would hold it.
  function layout() {
    const rect = (width: number) => ({ width, height: 600, x: 0, y: 0, top: 0, left: 0, right: width, bottom: 600, toJSON: () => ({}) }) as DOMRect
    return vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.classList.contains('charSplit')) return rect(1000)
      if (!this.classList.contains('charListCol')) return rect(0)
      const set = /max\((\d+)px/.exec((this as HTMLElement).style.getPropertyValue('--char-list-w'))
      return rect(set ? Math.min(Math.max(Number(set[1]), 160), 420, 400) : 200)
    })
  }

  it('has a handle between the list and the page, that a screen reader and the keyboard can reach', async () => {
    await open()
    await screen.findByRole('img', { name: 'Ada, portrait' })
    expect(handle()).toHaveAttribute('aria-orientation', 'vertical')
    expect(handle()).toHaveAttribute('aria-valuenow', '200')
    expect(handle()).toHaveAttribute('tabindex', '0')
    expect(handle().title).toMatch(/arrow keys.*double-click to reset/)
    // the handle is beside the list, not inside the part of it that scrolls
    expect(handle().parentElement).toBe(column())
    expect(screen.getByRole('navigation', { name: 'Cast' }).parentElement).toBe(column())
    expect(widthVar()).toBe('')
  })

  it('is dragged within 160px and 40% of the console (never over 420px), and the width is kept', async () => {
    const spy = layout()
    await open()
    await screen.findByRole('img', { name: 'Ada, portrait' })
    fireEvent.mouseDown(handle(), { clientX: 210 })
    act(() => { fireEvent.mouseMove(window, { clientX: 310 }) })
    expect(widthVar()).toBe('min(max(300px, 160px), 420px, 40%)') // 200 + 100, live
    act(() => { fireEvent.mouseMove(window, { clientX: 900 }) })
    expect(widthVar()).toBe('min(max(400px, 160px), 420px, 40%)') // held at 40% of 1000
    act(() => { fireEvent.mouseMove(window, { clientX: 0 }) })
    expect(widthVar()).toBe('min(max(160px, 160px), 420px, 40%)') // held at the minimum
    act(() => { fireEvent.mouseMove(window, { clientX: 260 }) })
    act(() => { fireEvent.mouseUp(window) })
    expect(JSON.parse(window.localStorage.getItem(LIST_WIDTH_KEY) ?? 'null')).toBe(250)
    await waitFor(() => expect(widthVar()).toBe('min(max(250px, 160px), 420px, 40%)'))
    expect(handle()).toHaveAttribute('aria-valuenow', '250')
    spy.mockRestore()
  })

  it('is moved by the arrow keys, 16px at a time or 80px with Shift, within the same limits', async () => {
    const spy = layout()
    const { user } = await open()
    await screen.findByRole('img', { name: 'Ada, portrait' })
    handle().focus()
    await user.keyboard('{ArrowRight}')
    expect(widthVar()).toBe('min(max(216px, 160px), 420px, 40%)')
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(LIST_WIDTH_KEY) ?? 'null')).toBe(216))
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}')
    expect(widthVar()).toBe('min(max(296px, 160px), 420px, 40%)')
    await user.keyboard('{ArrowLeft}')
    expect(widthVar()).toBe('min(max(280px, 160px), 420px, 40%)')
    for (let i = 0; i < 4; i++) await user.keyboard('{Shift>}{ArrowRight}{/Shift}')
    expect(widthVar()).toBe('min(max(400px, 160px), 420px, 40%)') // 40% of 1000
    for (let i = 0; i < 6; i++) await user.keyboard('{Shift>}{ArrowLeft}{/Shift}')
    expect(widthVar()).toBe('min(max(160px, 160px), 420px, 40%)')
    // the other keys do nothing
    await user.keyboard('{ArrowUp}{Enter}x')
    expect(widthVar()).toBe('min(max(160px, 160px), 420px, 40%)')
    spy.mockRestore()
  })

  it('goes back to the default on a double click and on Home, and a stored width is there when the console opens again', async () => {
    window.localStorage.setItem(LIST_WIDTH_KEY, '320')
    __resetSettingsForTests()
    const { user } = await open()
    await screen.findByRole('img', { name: 'Ada, portrait' })
    expect(widthVar()).toBe('min(max(320px, 160px), 420px, 40%)')
    expect(handle()).toHaveAttribute('aria-valuenow', '320')
    await user.dblClick(handle())
    expect(widthVar()).toBe('')
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(LIST_WIDTH_KEY) ?? 'null')).toBeNull())
    expect(handle()).toHaveAttribute('aria-valuenow', '200')
    window.localStorage.setItem(LIST_WIDTH_KEY, '300')
    __resetSettingsForTests()
    document.body.innerHTML = ''
    render(<CharactersConsole projectId="p1" initialSection="portrait" />)
    await screen.findByRole('img', { name: 'Ada, portrait' })
    expect(widthVar()).toBe('min(max(300px, 160px), 420px, 40%)')
    handle().focus()
    await userEvent.setup().keyboard('{Home}')
    expect(widthVar()).toBe('')
  })

  it('is a column of its own in the stylesheet: the width in a variable with 200px as the default, no handle where the list lies above the page, the Items list untouched', async () => {
    const { readFileSync } = await import('node:fs')
    const path = await import('node:path')
    const css = readFileSync(path.resolve(__dirname, 'characters.scss'), 'utf-8')
    const col = /\.charListCol \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? ''
    expect(col).toMatch(/flex: 0 0 var\(--char-list-w, 200px\)/)
    expect(css).toMatch(/\.charResizer \{[^}]*cursor: col-resize/)
    const narrow = css.slice(css.indexOf('@container charPage (max-width: 859px)'))
    expect(narrow).toMatch(/\.charResizer \{ display: none; \}/)
    expect(narrow).toMatch(/\.charListCol \{ flex: 0 0 auto; \}/)
    // the Items list keeps its own 200px column
    expect(css).toMatch(/^\.charList \{ flex: 0 0 200px;/m)
    const items = readFileSync(path.resolve(__dirname, '../items/ItemsConsole.tsx'), 'utf-8')
    expect(items).not.toContain('charListCol')
  })
})

// A tab draws a tile for each choice (the Face tab some eighty), so these take longer than most under a full run.
describe('the look: the character creator', () => {
  it('draws the whole figure and the portrait cropped from it, with the inventory beside them, and five tabs', async () => {
    await open()
    expect(await screen.findByRole('img', { name: 'Ada, the whole figure' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Ada, portrait' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'The look' })).getByRole('region', { name: 'Inventory' })).toBeInTheDocument()
    const tabs = within(screen.getByRole('tablist', { name: 'What to change' })).getAllByRole('tab')
    expect(tabs.map(t => t.textContent)).toEqual(['Body', 'Face', 'Hair and colours', 'Clothes and accessories', 'Pose and emotion'])
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', tabs[0].id)
  })

  it('moves between the tabs with the arrow keys', async () => {
    const { user } = await open()
    screen.getByRole('tab', { name: 'Body' }).focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Face' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Face' })).toHaveFocus()
    await user.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'Pose and emotion' })).toHaveAttribute('aria-selected', 'true')
  })

  it('starts from the look the portrait becomes, and the first change makes it the character\'s own', async () => {
    const doc = ada()
    doc.portrait = { ...doc.portrait, headShape: 'round', eyes: 'hooded', skin: '#8d5524', hairLength: 'chest', hairTexture: '4B', hairStyle: 'boxbraids', top: 'turtle', topColor: '#2f4a5a' }
    const { backend, user } = await open([doc])
    await tab(user, 'Face')
    expect(tile('head', 'Round')).toHaveAttribute('aria-pressed', 'true')
    expect(tile('eyes', 'Hooded')).toHaveAttribute('aria-pressed', 'true')
    await tab(user, 'Hair and colours')
    expect(tile('hair', 'Box braids')).toHaveAttribute('aria-pressed', 'true')
    await tab(user, 'Clothes and accessories')
    expect(tile('top', 'Turtleneck')).toHaveAttribute('aria-pressed', 'true')
    await user.click(tile('shoes', 'Boots'))
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    const look = lastPut(backend).creatorLook!
    expect(look.parts).toMatchObject({ head: ['head.round'], eyes: ['eyes.hooded'], hair: ['hair.boxbraids'], top: ['top.turtleneck'], shoes: ['shoes.boots'] })
    expect(look.colours.skin).toBe('#8d5524')
    expect(look.partColours).toMatchObject({ 'top.turtleneck': '#2f4a5a' })
  })

  it('Body: a starting body sets the weight and the frame, and many moves of a slider are one undo step', async () => {
    const { backend, user } = await open()
    const presets = within(screen.getByRole('group', { name: 'Body to start from' }))
    // Fourteen bodies to start from, none of them the default.
    expect(presets.getAllByRole('button')).toHaveLength(14)
    expect(presets.queryByRole('button', { name: 'Average' })).toBeNull()
    expect(presets.queryByRole('button', { pressed: true })).toBeNull()
    await user.click(presets.getByRole('button', { name: 'Curvy' }))
    expect(presets.getByRole('button', { name: 'Curvy' })).toHaveAttribute('aria-pressed', 'true')
    const hips = screen.getByRole('slider', { name: 'Hips' })
    fireEvent.change(hips, { target: { value: '1.2' } })
    fireEvent.change(hips, { target: { value: '1.25' } })
    expect(presets.getByRole('button', { name: 'Curvy' })).toHaveAttribute('aria-pressed', 'false')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).creatorLook?.body).toMatchObject({ hips: 1.25, weight: 0.55, sits: 'chestHips', cm: 166 })
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(2))
    expect(lastPut(backend).creatorLook?.body).toMatchObject({ hips: 1.08 })
  })

  it('Body: the sliders say what they are in words, More folds the legs and the widths away, and each Reset puts its own back', async () => {
    const { backend, user } = await open()
    const value = (name: string) => screen.getByRole('slider', { name }).closest('label')!.querySelector('.charValue')!.textContent
    expect(value('Height')).toBe('170 cm (5 ft 7 in)')
    expect(value('Weight')).toBe('Average')
    expect(value('Muscle')).toBe('Soft')
    expect(value('Age')).toBe('Adult')
    fireEvent.change(screen.getByRole('slider', { name: 'Age' }), { target: { value: '2' } })
    expect(value('Age')).toBe('Child')
    expect(value('Height')).toBe('127 cm (4 ft 2 in)')
    fireEvent.change(screen.getByRole('slider', { name: 'Weight' }), { target: { value: '1.9' } })
    expect(value('Weight')).toBe('Very heavy')
    fireEvent.change(screen.getByRole('slider', { name: 'Muscle' }), { target: { value: '0.8' } })
    expect(value('Muscle')).toBe('Very muscular')
    // The frame is in view, with a Reset of its own.
    expect(screen.getByRole('button', { name: 'Reset the frame' })).toBeDisabled()
    fireEvent.change(screen.getByRole('slider', { name: 'Shoulders' }), { target: { value: '1.1' } })
    expect(value('Shoulders')).toBe('Wider')
    expect(value('Hips')).toBe('Average')
    // The legs and the other widths are folded under More, which the writer's settings remember.
    const more = () => screen.getByRole('button', { name: 'More: the legs and the widths' })
    expect(more()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('slider', { name: 'Waist' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Reset the legs and the widths' })).toBeNull()
    await user.click(more())
    expect(more()).toHaveAttribute('aria-expanded', 'true')
    for (const name of ['Legs', 'Neck', 'Waist', 'Thighs', 'Calves']) expect(value(name)).toBe('Average')
    fireEvent.change(screen.getByRole('slider', { name: 'Waist' }), { target: { value: '0.9' } })
    expect(value('Waist')).toBe('Narrower')
    fireEvent.change(screen.getByRole('slider', { name: 'Thighs' }), { target: { value: '1.2' } })
    expect(value('Thighs')).toBe('Much thicker')
    fireEvent.change(screen.getByRole('slider', { name: 'Legs' }), { target: { value: '1.04' } })
    expect(value('Legs')).toBe('Longer')
    await user.click(screen.getByRole('button', { name: 'Reset the legs and the widths' }))
    for (const name of ['Legs', 'Waist', 'Thighs']) expect(value(name)).toBe('Average')
    expect(screen.getByRole('button', { name: 'Reset the legs and the widths' })).toBeDisabled()
    // (the frame is not the widths' to reset)
    expect(value('Shoulders')).toBe('Wider')
    await user.click(screen.getByRole('button', { name: 'Reset the frame' }))
    expect(value('Shoulders')).toBe('Average')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).creatorLook?.body).toMatchObject({ age: 'child', waist: 1, thighs: 1, legs: 1, shoulders: 1, muscle: 0.8, weight: 1.9 })
    expect(getKv(BODY_MORE_KEY)).toBe(true)
  })

  it('Body (FG6): the starting bodies are under four headings, pictured in close clothes at their true heights', async () => {
    const doc = ada()
    doc.creatorLook = choose(choose(lookOfPortrait(doc.portrait), 'outer', 'outer.blazer'), 'shoes', 'shoes.boots')
    await open([doc])
    const presets = within(screen.getByRole('group', { name: 'Body to start from' }))
    expect(['Lighter', 'Muscular', 'Fuller', 'Heavier'].map(name => within(presets.getByRole('group', { name })).getAllByRole('button').map(b => b.textContent))).toEqual([
      ['Slight', 'Lean', 'Wiry', 'Tall'], ['Athletic', 'Sturdy', 'Stocky'], ['Soft', 'Curvy', 'Full hips'], ['Round middle', 'Broad top', 'Heavy', 'Very heavy'],
    ])
    expect(presets.getAllByRole('heading', { level: 5 }).map(h => h.textContent)).toEqual(['Lighter', 'Muscular', 'Fuller', 'Heavier'])
    const box = (name: string) => presets.getByRole('button', { name }).querySelector('svg')!.getAttribute('viewBox')!.split(' ').map(Number)
    const lib = starterLibrary()
    // Each picture is the character in close clothes, five wide to eight tall, all of one height in centimetres: Tall fills its picture, Slight stands lower in its own.
    for (const name of ['Slight', 'Tall', 'Very heavy']) {
      const id = BODY_PRESETS.find(p => p.name === name)!.id
      const drawing = renderLook(lib, bodyTileLook(lib, withPreset(doc.creatorLook!, id)))
      const b = standingBox(drawing, 194)
      const r = (n: number) => Math.round(n * 100) / 100
      expect(box(name), name).toEqual([r(b.x), r(b.y), r(b.w), r(b.h)])
      expect(presets.getByRole('button', { name }).querySelectorAll('path')).toHaveLength(drawing.shapes.length)
    }
    // The large figure keeps the character's own clothes.
    const own = renderLook(lib, doc.creatorLook!)
    expect(screen.getByRole('img', { name: 'Ada, the whole figure' }).querySelectorAll('path')).toHaveLength(own.shapes.length)
    expect(own.shapes.length).not.toBe(renderLook(lib, bodyTileLook(lib, doc.creatorLook!)).shapes.length)
  })

  it('Body (FG6): where the weight sits is picked by picture, on a body that carries more than average weight', async () => {
    const { backend, user } = await open()
    const sits = () => within(screen.getByRole('group', { name: 'Where the weight sits' }))
    const region = within(screen.getByRole('region', { name: 'Where the weight sits' }))
    expect(sits().getAllByRole('button').map(b => b.textContent)).toEqual(['Evenly', 'Middle', 'Hips and thighs', 'Chest and hips', 'Chest and shoulders'])
    // On a body of average weight there is none to place: the pictures are greyed, and a line says why.
    for (const b of sits().getAllByRole('button')) expect(b).toBeDisabled()
    expect(region.getByText('Shows on a body that carries more than average weight.')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('slider', { name: 'Weight' }), { target: { value: '0.9' } })
    for (const b of sits().getAllByRole('button')) expect(b).toBeEnabled()
    expect(region.queryByText('Shows on a body that carries more than average weight.')).toBeNull()
    expect(sits().getByRole('button', { name: 'Evenly' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(sits().getByRole('button', { name: 'Hips and thighs' }))
    expect(sits().getByRole('button', { name: 'Hips and thighs' })).toHaveAttribute('aria-pressed', 'true')
    expect(sits().getByRole('button', { name: 'Evenly' })).toHaveAttribute('aria-pressed', 'false')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).creatorLook?.body).toMatchObject({ weight: 0.9, sits: 'hips' })
    // A starting body sets it too.
    await user.click(within(screen.getByRole('group', { name: 'Body to start from' })).getByRole('button', { name: 'Round middle' }))
    expect(sits().getByRole('button', { name: 'Middle' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('Body (FG6): a pregnancy in four steps and the stature are picked by picture, on a grown body', async () => {
    const { backend, user } = await open()
    const group = (name: string) => within(screen.getByRole('group', { name }))
    expect(group('Pregnancy').getAllByRole('button').map(b => b.textContent)).toEqual(['Not pregnant', 'Early', 'Midway', 'Late'])
    expect(group('Stature').getAllByRole('button').map(b => b.textContent)).toEqual(['Average', 'Short stature, short-limbed', 'Short stature, in proportion'])
    expect(group('Pregnancy').getByRole('button', { name: 'Not pregnant' })).toHaveAttribute('aria-pressed', 'true')
    expect(group('Stature').getByRole('button', { name: 'Average' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(group('Pregnancy').getByRole('button', { name: 'Midway' }))
    expect(group('Pregnancy').getByRole('button', { name: 'Midway' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(group('Stature').getByRole('button', { name: 'Short stature, short-limbed' }))
    expect(group('Stature').getByRole('button', { name: 'Short stature, short-limbed' })).toHaveAttribute('aria-pressed', 'true')
    const value = (name: string) => screen.getByRole('slider', { name }).closest('label')!.querySelector('.charValue')!.textContent
    expect(value('Height')).toBe('128 cm (4 ft 2 in)')
    // The stature's own pictures stand at their true heights: the average body fills its picture, the two of short stature stand lower in theirs.
    const tall = (name: string) => Number(group('Stature').getByRole('button', { name }).querySelector('svg')!.getAttribute('viewBox')!.split(' ')[3])
    expect(tall('Average')).toBeGreaterThan(0)
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).creatorLook?.body).toMatchObject({ pregnant: 0.67, stature: 'shortLimbed', cm: 128 })
    // Each pick is a step of the undo.
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(group('Stature').getByRole('button', { name: 'Average' })).toHaveAttribute('aria-pressed', 'true')
    expect(group('Pregnancy').getByRole('button', { name: 'Midway' })).toHaveAttribute('aria-pressed', 'true')
    // On a child neither is drawn: the pictures are greyed, and a line says why.
    fireEvent.change(screen.getByRole('slider', { name: 'Age' }), { target: { value: '2' } })
    for (const name of ['Pregnancy', 'Stature']) {
      for (const b of group(name).getAllByRole('button')) expect(b).toBeDisabled()
      expect(within(screen.getByRole('region', { name })).getByText('For a grown body: a young adult or older.')).toBeInTheDocument()
    }
    expect(group('Pregnancy').getByRole('button', { name: 'Not pregnant' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('Face: a tile for each choice drawn on the character, marks are several, and the lips follow the skin until they are chosen', async () => {
    const { backend, user } = await open()
    await tab(user, 'Face')
    // a tile is the character with that choice: a picture hidden beside its name
    const round = tile('head', 'Round')
    expect(round.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    await user.click(round)
    expect(round).toHaveAttribute('aria-pressed', 'true')
    expect(tile('head', 'Oval')).toHaveAttribute('aria-pressed', 'false')
    expect(tiles('head').queryByRole('button', { name: 'None' })).toBeNull()
    await user.click(tile('marks', 'Freckles'))
    await user.click(tile('marks', 'Mole'))
    expect(tile('marks', 'Freckles')).toHaveAttribute('aria-pressed', 'true')
    expect(tile('marks', 'None')).toHaveAttribute('aria-pressed', 'false')
    const lips = within(screen.getByRole('group', { name: 'Lips' }))
    expect(lips.getByRole('button', { name: 'Natural, from the skin' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(lips.getByRole('button', { name: 'Lips #a5525a' }))
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).creatorLook).toMatchObject({ parts: { head: ['head.round'], marks: ['marks.freckles', 'marks.mole'] }, colours: { lips: '#a5525a' } })
    await user.click(lips.getByRole('button', { name: 'Natural, from the skin' }))
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(2))
    expect(lastPut(backend).creatorLook?.colours.lips).toBeUndefined()
  })

  it('Hair and colours: a hairstyle or none, and the colours of the skin, the hair and the eyes from the palettes', async () => {
    const { backend, user } = await open()
    await tab(user, 'Hair and colours')
    expect(tiles('hair').getAllByRole('button').length).toBe(46)
    await user.click(tile('hair', 'None'))
    await user.click(tile('facialHair', 'Full beard'))
    await user.click(within(screen.getByRole('group', { name: 'Skin' })).getByRole('button', { name: 'Skin #7d5236' }))
    await user.click(within(screen.getByRole('group', { name: 'Hair' })).getByRole('button', { name: 'Hair #8f3c25' }))
    await user.click(within(screen.getByRole('group', { name: 'Eyes' })).getByRole('button', { name: 'Eyes #4f6b3d' }))
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).creatorLook).toMatchObject({
      parts: { hair: [], facialHair: ['facial.full'] }, colours: { skin: '#7d5236', hair: '#8f3c25', eyes: '#4f6b3d' },
    })
  })

  it('Clothes: a dress is instead of a top and bottoms, a garment keeps its colour when another of its kind is picked, and accessories are several', async () => {
    const { backend, user } = await open()
    await tab(user, 'Clothes and accessories')
    // the colour of what is worn: the top first
    const colour = () => screen.getByRole('group', { name: /^Colour of the / })
    expect(colour()).toHaveAccessibleName('Colour of the t-shirt')
    await user.click(within(colour()).getByRole('button', { name: 'Colour of the t-shirt #a5492f' }))
    await user.click(tile('top', 'Tank top'))
    expect(colour()).toHaveAccessibleName('Colour of the tank top')
    await user.click(tile('accessory', 'Belt'))
    await user.click(tile('accessory', 'Shoulder bag'))
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).creatorLook).toMatchObject({ parts: { top: ['top.tank'], accessory: ['accessory.belt', 'accessory.bag'] }, partColours: { 'top.tank': '#a5492f' } })
    expect(lastPut(backend).creatorLook?.partColours).not.toHaveProperty('top.tee')
    await user.click(tile('dress', 'Sundress'))
    expect(tile('top', 'None')).toHaveAttribute('aria-pressed', 'true')
    expect(tile('bottom', 'None')).toHaveAttribute('aria-pressed', 'true')
    await user.click(tile('top', 'Shirt'))
    expect(tile('dress', 'None')).toHaveAttribute('aria-pressed', 'true')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(2))
    expect(lastPut(backend).creatorLook?.parts).toMatchObject({ top: ['top.shirt'], bottom: [], dress: [] })
  })

  it('Body (FG7): a limb that ends is picked by picture in the Limbs fold: which limb, where it ends, what is in its place', async () => {
    const { backend, user } = await open()
    const fold = () => screen.getByRole('button', { name: 'Limbs' })
    const group = (name: string) => within(screen.getByRole('group', { name }))
    const names = (name: string) => group(name).getAllByRole('button').map(b => b.textContent)
    // Closed until opened, and kept for the writer.
    expect(fold()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('group', { name: 'Which limb' })).toBeNull()
    await user.click(fold())
    expect(fold()).toHaveAttribute('aria-expanded', 'true')
    expect(getKv(BODY_LIMBS_KEY)).toBe(true)
    // The limbs by the character's own left and right; a whole limb offers where it can end, and nothing more.
    expect(names('Which limb')).toEqual(['Left arm', 'Right arm', 'Left leg', 'Right leg'])
    expect(group('Which limb').getByRole('button', { name: 'Left arm' })).toHaveAttribute('aria-pressed', 'true')
    expect(names('Where the left arm ends')).toEqual(['Whole', 'At the wrist', 'Below the elbow', 'At the elbow', 'Above the elbow', 'At the shoulder'])
    expect(group('Where the left arm ends').getByRole('button', { name: 'Whole' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('group', { name: "In the left arm's place" })).toBeNull()
    // It ends below the elbow: nothing is in its place at first, so its sleeve and its end are offered.
    await user.click(group('Where the left arm ends').getByRole('button', { name: 'Below the elbow' }))
    expect(group('Where the left arm ends').getByRole('button', { name: 'Below the elbow' })).toHaveAttribute('aria-pressed', 'true')
    expect(names("In the left arm's place")).toEqual(['Nothing', 'Shaped like the arm', 'Mechanical arm', 'Split hook'])
    expect(group("In the left arm's place").getByRole('button', { name: 'Nothing' })).toHaveAttribute('aria-pressed', 'true')
    expect(names("The left arm's sleeve")).toEqual(['Shortened', 'Pinned up', 'Knotted', 'Left hanging'])
    expect(names("The left arm's end")).toEqual(['Plain', 'A scar line', 'Small nubs'])
    expect(group("The left arm's sleeve").getByRole('button', { name: 'Shortened' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('group', { name: 'Colour of the left arm' })).toBeNull()
    await user.click(group("The left arm's sleeve").getByRole('button', { name: 'Pinned up' }))
    await user.click(group("The left arm's end").getByRole('button', { name: 'A scar line' }))
    // The figure is drawn with it, and the description says it.
    expect(screen.getByRole('region', { name: 'Description' })).toHaveTextContent('The left arm ends below the elbow.')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    // (a character's own left arm is on the right of the picture: `armR`)
    expect(lastPut(backend).creatorLook?.body.limbs).toEqual({ armR: { at: 'below', device: 'none', cloth: 'pinned', end: 'scar' } })
    // A split hook in its place: its colour is offered in place of the sleeve and the end.
    await user.click(group("In the left arm's place").getByRole('button', { name: 'Split hook' }))
    expect(screen.queryByRole('group', { name: "The left arm's sleeve" })).toBeNull()
    expect(screen.queryByRole('group', { name: "The left arm's end" })).toBeNull()
    const colour = group('Colour of the left arm')
    expect(colour.getByRole('button', { name: 'Its usual colour' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(colour.getByRole('button', { name: 'Colour of the left arm #a8322d' }))
    expect(screen.getByRole('region', { name: 'Description' })).toHaveTextContent('The left arm ends below the elbow, a split hook in its place.')
    // Another limb: a leg has its own places and devices; the chip of a limb that ends is marked.
    await user.click(group('Which limb').getByRole('button', { name: 'Right leg' }))
    expect(names('Where the right leg ends')).toEqual(['Whole', 'At the ankle', 'Below the knee', 'At the knee', 'Above the knee', 'At the hip'])
    await user.click(group('Where the right leg ends').getByRole('button', { name: 'Above the knee' }))
    expect(names("In the right leg's place")).toEqual(['Nothing', 'Shaped like the leg', 'Mechanical leg', 'Socket and pylon', 'Running blade', 'Peg'])
    expect(names("The right leg's trouser leg")).toEqual(['Shortened', 'Pinned up', 'Knotted', 'Left hanging'])
    await user.click(group("In the right leg's place").getByRole('button', { name: 'Running blade' }))
    expect(group('Which limb').getAllByRole('button').map(b => !!b.querySelector('.charLimbMark'))).toEqual([true, false, false, true])
    expect(group('Which limb').getByRole('button', { name: 'Right leg' })).toHaveAttribute('title', 'Right leg: ends above the knee, a running blade in its place')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(2))
    expect(lastPut(backend).creatorLook?.body.limbs).toEqual({
      armR: { at: 'below', cloth: 'pinned', end: 'scar', device: 'hook', colour: '#a8322d' }, legL: { at: 'above', device: 'blade' },
    })
    // Whole again takes the limb out; each pick is a step of the undo.
    await user.click(group('Where the right leg ends').getByRole('button', { name: 'Whole' }))
    expect(screen.queryByRole('group', { name: "In the right leg's place" })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(group("In the right leg's place").getByRole('button', { name: 'Running blade' })).toHaveAttribute('aria-pressed', 'true')
    // The pictures of a limb are all of one box, the limb's own.
    const boxes = new Set(group('Where the right leg ends').getAllByRole('button').map(b => b.querySelector('svg')!.getAttribute('viewBox')))
    expect(boxes.size).toBe(1)
    const [, , w, h] = [...boxes][0]!.split(' ').map(Number)
    expect(w / h).toBeCloseTo(5 / 8, 2)
  })

  it('Body (FG7): the Limbs fold is open by itself on a character with a limb that ends, and the dice leaves the limbs', async () => {
    const doc = ada()
    const look = lookOfPortrait(doc.portrait)
    doc.creatorLook = { ...look, body: { ...look.body, limbs: { legR: { at: 'below', device: 'pylon' } } } }
    const { backend, user } = await open([doc, bram()])
    expect(screen.getByRole('button', { name: 'Limbs' })).toHaveAttribute('aria-expanded', 'true')
    // It opens on the limb that ends.
    const limbs = within(screen.getByRole('group', { name: 'Which limb' }))
    expect(limbs.getByRole('button', { name: 'Left leg' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(screen.getByRole('group', { name: "In the left leg's place" })).getByRole('button', { name: 'Socket and pylon' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('region', { name: 'Description' })).toHaveTextContent('The left leg ends below the knee, a prosthetic leg on a pylon in its place.')
    // The writer can close it; closed, it says a limb ends.
    await user.click(screen.getByRole('button', { name: 'Limbs' }))
    expect(screen.getByRole('button', { name: 'Limbs' })).toHaveAttribute('aria-expanded', 'false')
    expect(within(screen.getByRole('region', { name: 'Limbs' })).getByText('One ends')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Roll a new look' }))
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).creatorLook?.body.limbs).toEqual({ legR: { at: 'below', device: 'pylon' } })
  })

  it('picks a pose, and Roll makes a new look in one undo step, keeping the body and the tile', async () => {
    const doc = ada()
    doc.creatorLook = { ...lookOfPortrait(doc.portrait), body: { ...lookOfPortrait(doc.portrait).body, age: 'elderly', weight: 0.9, sits: 'middle', muscle: 0.3, cm: 158 }, tile: '#cfe0dc' }
    const { backend, user } = await open([doc])
    await tab(user, 'Pose and emotion')
    await user.click(tile('stance', 'Walking'))
    await user.click(screen.getByRole('button', { name: 'Roll a new look' }))
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    const rolled = lastPut(backend).creatorLook!
    expect(rolled).toMatchObject({ pose: 'walking', tile: '#cfe0dc', body: { age: 'elderly', weight: 0.9, sits: 'middle', muscle: 0.3, cm: 158 } })
    expect(rolled.parts).not.toEqual(doc.creatorLook.parts)
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(2))
    expect(lastPut(backend).creatorLook).toEqual({ ...doc.creatorLook, pose: 'walking' })
  })

  it('picks a stance, then an emotion, its level and its variation from tiles, the character in each (R2)', async () => {
    const { backend, user } = await open([ada()])
    expect(screen.queryByRole('combobox', { name: 'Pose' })).toBeNull()
    await tab(user, 'Pose and emotion')
    expect(tiles('stance').getAllByRole('button').map(b => b.textContent)).toEqual(['Standing', 'Sitting', 'Walking', 'Arms crossed', 'Hands on hips', 'Pointing'])
    expect(tile('stance', 'Standing')).toHaveAttribute('aria-pressed', 'true')
    // The emotions, none shown yet: so no level and no variation to pick.
    expect(tiles('emotion').getAllByRole('button')).toHaveLength(24)
    expect(tiles('emotion').getAllByRole('button').filter(b => b.getAttribute('aria-pressed') === 'true')).toHaveLength(0)
    expect(screen.queryByRole('group', { name: 'level choices' })).toBeNull()
    // Each tile draws the character: the stances whole, the emotions as the face.
    expect(tile('stance', 'Sitting').querySelector('svg')).toBeTruthy()
    expect(tile('emotion', 'Angry').querySelector('svg')).toBeTruthy()
    await user.click(tile('stance', 'Hands on hips'))
    await user.click(tile('emotion', 'Angry'))
    expect(tile('emotion', 'Angry')).toHaveAttribute('aria-pressed', 'true')
    // Its ten levels by picture, the middle one picked, which says its word; and the variations made for that level, by their letters.
    expect(tiles('level').getAllByRole('button').map(b => b.textContent)).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'])
    expect(tile('level', 'Level 5: angry')).toHaveAttribute('aria-pressed', 'true')
    expect(within(screen.getByRole('region', { name: 'Level' })).getByText('5 · angry')).toBeTruthy()
    expect(tiles('variation').getAllByRole('button').map(b => b.textContent)).toEqual(['A', 'B', 'C'])
    expect(tile('variation', 'Variation A')).toHaveAttribute('aria-pressed', 'true')
    await user.click(tile('level', 'Level 8: furious'))
    expect(within(screen.getByRole('region', { name: 'Level' })).getByText('8 · furious')).toBeTruthy()
    expect(tiles('variation').getAllByRole('button').map(b => b.textContent)).toEqual(['A', 'B', 'C', 'D'])
    await user.click(tile('variation', 'Variation D'))
    expect(tile('variation', 'Variation D')).toHaveAttribute('title', 'The face, arms, hands, legs')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).creatorLook).toMatchObject({ pose: 'hips', emotion: { id: 'angry', level: 8, variation: 'D' } })
    // A level the variation is not made for gives way to the face alone; the emotion pressed again is taken off.
    await user.click(tile('level', 'Level 2: annoyed'))
    expect(tiles('variation').getAllByRole('button').map(b => b.textContent)).toEqual(['A'])
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(2))
    expect(lastPut(backend).creatorLook?.emotion).toEqual({ id: 'angry', level: 2, variation: 'A' })
    await user.click(tile('emotion', 'Angry'))
    expect(screen.queryByRole('group', { name: 'level choices' })).toBeNull()
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(3))
    expect(lastPut(backend).creatorLook?.emotion ?? null).toBeNull()
  }, 20000)

  it('lets the creator scroll on its own beside the stage: the stylesheet gives each its own scroll', async () => {
    const { readFileSync } = await import('node:fs')
    const path = await import('node:path')
    const css = readFileSync(path.resolve(__dirname, 'characters.scss'), 'utf-8')
    const rule = (sel: string) => new RegExp(`${sel.replace(/\./g, '\\.')} \\{([^}]*)\\}`).exec(css)?.[1] ?? ''
    expect(rule('.charCreator')).toMatch(/min-height: 0/)
    expect(rule('.charCreatorStage')).toMatch(/overflow-y: auto/)
    expect(rule('.charCreatorScroll')).toMatch(/overflow-y: auto/)
    // the tiles and tabs are buttons written past the Writer's button reset (an element and a parent, not a single class)
    expect(css).toMatch(/\.charCreator button\.charTile \{/)
    expect(css).toMatch(/\.charCreator button\.charCreatorTab \{/)
  })
}, 20000)

describe('the character in the cast', () => {
  it('renames the character when the field is left, and a blank name is put back', async () => {
    const { backend, user } = await open(undefined, false)
    const name = await screen.findByRole('textbox', { name: 'Name of the character' })
    await user.clear(name)
    await user.type(name, 'Ada Marsh')
    await user.tab()
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).name).toBe('Ada Marsh')
    expect(await within(screen.getByRole('navigation', { name: 'Cast' })).findByRole('button', { name: 'Open Ada Marsh' })).toBeInTheDocument()
    await user.clear(screen.getByRole('textbox', { name: 'Name of the character' }))
    await user.tab()
    expect(screen.getByRole('textbox', { name: 'Name of the character' })).toHaveValue('Ada Marsh')
  })

  it('keeps the old look and the portrait in the saved character, untouched', async () => {
    const doc = ada()
    doc.look = { height: 1.1, hair: 'braid' }
    const { backend, user } = await open([doc])
    await tab(user, 'Face')
    await user.click(tile('nose', 'Button'))
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).look).toEqual({ height: 1.1, hair: 'braid' })
    expect(lastPut(backend).portrait).toEqual(doc.portrait)
  })

  it('copies a character and deletes one after asking', async () => {
    const { backend, user } = await open()
    const list = within(await screen.findByRole('navigation', { name: 'Cast' }))
    await user.click(list.getByRole('button', { name: 'Copy Ada' }))
    expect(await list.findByRole('button', { name: 'Open Ada (copy)' })).toBeInTheDocument()
    expect(backend.of('POST')).toHaveLength(1)
    await user.click(list.getByRole('button', { name: 'Delete Bram' }))
    await user.click(list.getByRole('button', { name: 'Cancel delete' }))
    expect(backend.of('DELETE')).toHaveLength(0)
    await user.click(list.getByRole('button', { name: 'Delete Bram' }))
    await user.click(list.getByRole('button', { name: 'Confirm delete' }))
    await waitFor(() => expect(backend.of('DELETE')).toHaveLength(1))
    await waitFor(() => expect(list.queryByRole('button', { name: 'Open Bram' })).not.toBeInTheDocument())
  })

  it('a copy keeps the portrait and the look', async () => {
    const doc = ada()
    doc.portrait = { ...doc.portrait, hairColor: '#8f3a1e', age: 'older' }
    doc.creatorLook = { ...lookOfPortrait(doc.portrait), pose: 'sitting' }
    const { backend, user } = await open([doc])
    await user.click(within(await screen.findByRole('navigation', { name: 'Cast' })).getByRole('button', { name: 'Copy Ada' }))
    await waitFor(() => expect(backend.of('POST')).toHaveLength(1))
    const copy = [...backend.cast.values()].find(c => c.name === 'Ada (copy)')
    expect(copy?.portrait).toMatchObject({ hairColor: '#8f3a1e', age: 'older' })
    expect(copy?.creatorLook).toEqual(doc.creatorLook)
  })

  it('keeps the edit and rings Save when saving fails', async () => {
    const { backend, user } = await open()
    await tab(user, 'Face')
    await user.click(tile('mouth', 'Wide'))
    backend.failNext('/projects/p1/characters/chr_a', 500, 'Could not write')
    await user.click(save())
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not write')
    expect(save()).toBeEnabled()
  })
})

// R0 FX2: a character opens on its Look, and what the writer was last working on is kept for the next one.
describe('where a character opens', () => {
  const sections = () => within(screen.getByRole('toolbar', { name: 'What to work on' }))

  it('is the Look, with what to work on said in words', async () => {
    charactersBackend([ada(), bram()])
    render(<CharactersConsole projectId="p1" />)
    expect(await screen.findByRole('tablist', { name: 'What to change' })).toBeInTheDocument()
    expect(sections().getByRole('button', { name: 'Look' })).toHaveAttribute('aria-pressed', 'true')
    expect(sections().getAllByRole('button').map(b => b.textContent)).toEqual(['Appearance', 'Look', 'Profile', 'Relationships', 'Story', 'The cast'])
  })

  it('is the section and the tab the writer was last in', async () => {
    charactersBackend([ada(), bram()])
    const user = userEvent.setup()
    const first = render(<CharactersConsole projectId="p1" />)
    await screen.findByRole('tablist', { name: 'What to change' })
    await tab(user, 'Hair and colours')
    expect(screen.getByRole('tab', { name: 'Hair and colours' })).toHaveAttribute('aria-selected', 'true')
    first.unmount()

    const second = render(<CharactersConsole projectId="p1" />)
    expect(await screen.findByRole('tab', { name: 'Hair and colours' })).toHaveAttribute('aria-selected', 'true')
    await user.click(sections().getByRole('button', { name: 'Profile' }))
    second.unmount()

    render(<CharactersConsole projectId="p1" />)
    expect(await screen.findByRole('button', { name: 'Profile' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('tablist', { name: 'What to change' })).not.toBeInTheDocument()
  })
})

// R0 FX1: the figure stays in view while tiles are picked. (A stylesheet is not laid out here, so its rules are read: on the desk the editor was 2,115 px
// tall in a 766 px pane and the figure scrolled away, and in a console under 860 px wide the stage had no height and the figure lay behind the creator.)
describe('the figure kept in view', () => {
  const read = async (file: string) => {
    const { readFileSync } = await import('node:fs')
    const path = await import('node:path')
    return readFileSync(path.resolve(__dirname, file), 'utf-8')
  }

  it('is as tall as its stage beside the tiles, which scroll on their own', async () => {
    const css = await read('characters.scss')
    const wide = css.slice(0, css.indexOf('@container charPage (max-width: 859px)'))
    expect(wide).toMatch(/\.charCreatorStage \{[^}]*overflow-y: auto;[^}]*container-type: size; container-name: charStage;/)
    expect(wide).toMatch(/\.charCreatorScroll \{[^}]*overflow-y: auto/)
    expect(wide).toMatch(/@container charStage \(min-height: 1px\) \{ \.charCreatorFigArt \{ height: clamp\(240px, calc\(100cqh - 132px\), 520px\); \} \}/)
  })

  it('stays at the top with its portrait where the console is narrow (800 px): the stage is not a box that can have no height', async () => {
    const css = await read('characters.scss')
    // The page is the container asked, by name: the stage is a container too, and must not answer for it.
    expect(css).toMatch(/\.charPage \{\s+container-type: inline-size; container-name: charPage;/)
    const narrow = css.slice(css.indexOf('@container charPage (max-width: 859px)'))
    expect(narrow).toMatch(/\.charCreatorStage \{ display: contents; container-type: normal; \}/)
    const view = /\.charCreatorView \{([\s\S]*?)\n  \}/.exec(narrow)?.[1] ?? ''
    expect(view).toMatch(/position: sticky; top: 0;/)
    expect(view).toMatch(/background: var\(--surface-raised\)/)
    expect(view).toMatch(/--char-band: clamp\(140px, 22vh, 236px\)/)
    expect(narrow).toMatch(/\.charCreatorFigArt \{ height: var\(--char-band\); \}/)
    expect(narrow).not.toMatch(/\.charCreatorStage[^{]*\{[^}]*overflow-y: visible/)
  })

  it('is in an editor held to the height of the desk\'s pane: a tool does not grow past it, and the map editor is held the same way', async () => {
    const plot = await read('../bookcase/plot/plot.scss')
    expect(plot).toMatch(/\.bkNode:has\(> \.bkWorldTools\), \.bkNode:has\(> \.bkMap\) \{ flex: 1 1 auto; min-height: 0; \}/)
    const held = /\.bkNode > \.bkWorldTools, \.bkMapBody--edit > \.bkWorldTools \{([\s\S]*?)\n  \}/.exec(plot)?.[1] ?? ''
    expect(held).toMatch(/min-height: 0; display: flex; flex-direction: column; overflow: auto;/)
    expect(held).toMatch(/> \.charPage, > \.mapPage \{ flex: 1 1 auto; height: auto; min-height: 0; \}/)
    // Stacked, the map editor's parts scroll inside the held page.
    const maps = await read('../maps/maps.scss')
    expect(maps).toMatch(/@container \(max-width: 859px\) \{\s+\.mapSplit \{ flex-direction: column; overflow-y: auto; \}/)
  })
})

// R0 FX5: on the desk there is one Save and one Undo. The character has none of its own there: it tells the desk of its waiting edits.
describe('a character on the desk', () => {
  it('has no Save of its own: the desk\'s saves it and undoes in it', async () => {
    const backend = charactersBackend([ada(), bram()])
    const desk = createToolSaves()
    const user = userEvent.setup()
    render(<ToolSavesContext.Provider value={desk}><CharactersConsole projectId="p1" /></ToolSavesContext.Provider>)
    await screen.findByRole('tablist', { name: 'What to change' })
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
    await waitFor(() => expect(desk.shown().views).toHaveLength(1))
    expect(desk.shown().views[0]).toMatchObject({ status: { state: 'saved', dirty: false }, canUndo: false })

    // A pick waits, and the desk knows; the tool is the one in use (the pointer was last in it).
    await tab(user, 'Face')
    await user.click(tile('mouth', 'Wide'))
    await waitFor(() => expect(desk.shown().views[0]).toMatchObject({ status: { state: 'unsaved', dirty: true }, canUndo: true }))
    expect(desk.shown().inUse).toBe(desk.shown().views[0].key)
    expect(puts(backend)).toHaveLength(0)

    // The desk's Undo takes the pick back and its Redo puts it on again; its Save saves the character.
    act(() => desk.undo(desk.shown().views[0].key))
    await waitFor(() => expect(tile('mouth', 'Wide')).toHaveAttribute('aria-pressed', 'false'))
    await waitFor(() => expect(desk.shown().views[0].canRedo).toBe(true))
    act(() => desk.redo(desk.shown().views[0].key))
    await waitFor(() => expect(tile('mouth', 'Wide')).toHaveAttribute('aria-pressed', 'true'))
    await act(async () => { await desk.saveAll() })
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).creatorLook?.parts.mouth).toBeTruthy()
    await waitFor(() => expect(desk.shown().views[0].status.dirty).toBe(false))
  })
})
