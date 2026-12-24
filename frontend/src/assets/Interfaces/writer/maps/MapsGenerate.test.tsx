import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MapCreate, MapDoc } from '../../../../api/types'
import { newMap } from '../../../../designSystem/mockMaps'
import { mapsBackend } from '../../../../test/mapsBackend'
import MapsConsole from './MapsConsole'

// jsdom has no canvas: the canvas draws nothing here.
beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null) })

async function open(maps: MapDoc[] = [newMap('map_a', { title: 'Known World', level: 'national', width: 8, height: 6 }, 0)]) {
  const backend = mapsBackend(maps)
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => (
    String(url).endsWith('/characters/all') ? { ok: true, status: 200, statusText: 'OK', json: async () => [], text: async () => '[]' } : backend.fetch(url, init)
  )))
  render(<MapsConsole projectId="p1" />)
  await screen.findByRole('heading', { name: 'Maps', level: 2 })
  return backend
}
const bodyOf = (b: ReturnType<typeof mapsBackend>, method: string) => b.fetch.mock.calls.filter(c => (c[1] as RequestInit | undefined)?.method === method).map(c => JSON.parse((c[1] as RequestInit).body as string))

describe('generate a map (M6)', () => {
  it('makes a new map from the settings, with its land on the Environment layer, and opens it', async () => {
    const user = userEvent.setup()
    const backend = await open()
    await screen.findByRole('img', { name: /Known World/ })
    await user.click(screen.getByRole('button', { name: 'Generate a map' }))
    const dialog = screen.getByRole('dialog', { name: 'Generate a map' })
    const d = within(dialog)
    // The level of the open map, a medium size, 70% land in one land mass, a rough coast, four biomes and two rivers.
    expect(d.getByRole('combobox', { name: 'Level' })).toHaveValue('national')
    expect(d.getByRole('combobox', { name: 'Level' })).toHaveFocus()
    expect(d.getByRole('combobox', { name: 'Size' })).toHaveValue('medium')
    expect(d.getByRole('slider', { name: 'Land and water' })).toHaveValue('70')
    expect(d.getByText('70% land')).toBeInTheDocument()
    expect(d.getByRole('button', { name: '1' })).toHaveAttribute('aria-pressed', 'true')
    expect(d.getByRole('button', { name: 'Rough' })).toHaveAttribute('aria-pressed', 'true')
    expect(d.getByRole('checkbox', { name: 'Grassland' })).toBeChecked()
    expect(d.getByRole('checkbox', { name: 'Mountains' })).not.toBeChecked()
    expect(d.getByRole('spinbutton', { name: 'Rivers' })).toHaveValue(2)
    expect(d.getByRole('img', { name: /^Preview of the generated map: one land mass/ })).toBeInTheDocument()

    await user.click(d.getByRole('button', { name: '2' }))
    await user.click(d.getByRole('checkbox', { name: 'Mountains' }))
    await user.selectOptions(d.getByRole('combobox', { name: 'Size' }), 'small')
    const seed = d.getByRole('textbox', { name: 'Seed' })
    await user.clear(seed)
    await user.type(seed, 'fen-9999')
    await waitFor(() => expect(d.getByRole('img', { name: /^Preview of the generated map: two land masses.*mountains/ })).toBeInTheDocument())
    await user.click(d.getByRole('button', { name: 'Make the map' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const [made] = bodyOf(backend, 'POST') as MapCreate[]
    expect(made).toMatchObject({ title: 'Generated map (fen-9999)', level: 'national', width: 32, height: 24, base: { biome: 'saltwater' } })
    const saved = bodyOf(backend, 'PUT').at(-1) as MapDoc
    const env = saved.layers.find(l => l.kind === 'terrain')!
    expect(saved.shapes.length).toBeGreaterThan(2)
    expect(saved.shapes.every(sh => sh.type === 'biome' && sh.layerId === env.id)).toBe(true)
    expect(saved.shapes.some(sh => sh.biome === 'rocky')).toBe(true)
    // ST8: its hills and mountains are contours and spot heights; no area changes the height.
    expect(saved.shapes.some(sh => sh.contour && !sh.contour.spot)).toBe(true)
    expect(saved.shapes.every(sh => (sh.heightMode ?? 'none') === 'none')).toBe(true)
    expect(await screen.findByRole('img', { name: /Generated map \(fen-9999\)/ })).toBeInTheDocument()
  })

  it('rolls a new seed, and closes with Cancel or Escape without making a map', async () => {
    const user = userEvent.setup()
    const backend = await open([])
    expect(screen.getByText(/or generate one/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Generate a map' }))
    // No map is open: a regional map.
    const d = within(screen.getByRole('dialog', { name: 'Generate a map' }))
    expect(d.getByRole('combobox', { name: 'Level' })).toHaveValue('regional')
    const seed = d.getByRole('textbox', { name: 'Seed' })
    expect((seed as HTMLInputElement).value).toMatch(/^[a-z]+-\d{4}$/)
    const before = (seed as HTMLInputElement).value
    const random = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(before.startsWith('harbour-0000') ? 0.5 : 0)
    await user.click(d.getByRole('button', { name: 'Roll a new seed' }))
    random.mockRestore()
    expect(seed).not.toHaveValue(before)
    // An empty seed cannot make a map.
    await user.clear(seed)
    expect(d.getByRole('button', { name: 'Make the map' })).toBeDisabled()
    await user.click(d.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Generate a map' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(bodyOf(backend, 'POST')).toEqual([])
  })
})
