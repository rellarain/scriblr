import { readFileSync } from 'node:fs'
import path from 'node:path'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ModelContent, ModelEntry } from '../../../../api/types'
import { draftEntry, modelsBackend } from '../../../../test/characterModelsBackend'
import DesignerConsole from './DesignerConsole'
import { addGarment } from './engine/garments'
import { normalizeContent } from './modelContent'

// Clothes in the shape editor (slice 9f-5): the tool bar's Garment menu drafts a garment on the body; its Garment section sets the layer, the fit and ease, the fabric, the
// folds and the angle it is seen from; the Overview's Outfit section has a row per layer with its lock and Save as an outfit; Roll rolls the outfit too.
vi.setConfig({ testTimeout: 120000 })

const seed = JSON.parse(readFileSync(path.resolve(__dirname, '../../../../../../backend/app/seed/body_templates.json'), 'utf-8')) as { templates: Array<{ id: string; content: ModelContent }> }
const man = normalizeContent(seed.templates.find(t => t.id === 'man')!.content)
let n = 0
const dressed = (kinds: string[]): ModelContent => {
  let c = man
  for (const k of kinds) { const r = addGarment(c, k, p => `${p}_cc${++n}`); if ('refused' in r) throw new Error(r.refused); c = r.content }
  return normalizeContent(c)
}

async function open(c: ModelContent = man) {
  const backend = modelsBackend([draftEntry('m', c)])
  const user = userEvent.setup()
  render(<DesignerConsole tools="shapes" />)
  await screen.findByRole('region', { name: 'Designer' })
  return { user, backend }
}
const draft = (b: { entries: ModelEntry[] }) => b.entries[0].draft
const save = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Save' }))
const garmentGroup = () => within(screen.getByRole('group', { name: 'Garment' }))
const outfit = () => within(screen.getByRole('group', { name: 'Outfit' }))

describe('the Garment menu', () => {
  it('lists the templates in four groups and drafts the one picked on the body, selected, with its Garment section', async () => {
    const { user, backend } = await open()
    await user.click(screen.getByRole('button', { name: 'Garment' }))
    const menu = within(screen.getByRole('dialog', { name: 'Garments' }))
    expect(menu.getAllByRole('group').map(g => g.getAttribute('aria-label'))).toEqual(['Tops and bottoms', 'Dresses and skirts', 'Outerwear', 'Shoes and accessories'])
    await user.click(menu.getByRole('button', { name: /^T-shirt/ }))
    expect(screen.queryByRole('dialog', { name: 'Garments' })).toBeNull()
    expect(garmentGroup().getByText(/Made from the T-shirt template/)).toBeInTheDocument()
    await save(user)
    const c = draft(backend)
    const o = c.objects.find(x => x.garment?.kind === 'tshirt')!
    expect(o.layer).toBe('clothing')
    expect(c.groups.find(g => g.objects.includes(o.id))!.name).toBe('Clothes')
    // the body piece and two sleeves are drawn on the canvas
    for (const id of o.shapes) expect(screen.getByRole('application').querySelector(`path[data-shape="${id}"]`)).not.toBeNull()
  })
})

describe('the Garment section', () => {
  it('changes the fit and the ease (Custom for numbers of its own), the layer and the fabric, refitting the garment', async () => {
    const { user, backend } = await open(dressed(['shirt', 'jacket']))
    await user.click(screen.getByRole('button', { name: 'Garment' }))
    await user.keyboard('{Escape}')
    // select the jacket through the tree
    const { pick } = await import('../../../../test/designerUi')
    await pick(user, 'Jacket', 'object')
    expect(garmentGroup().getByText(/Over the shirt \(Base\): it clears its cloth, 0\.6 cm thick, [\d.]+ cm from the body/)).toBeInTheDocument()
    const before = draft(backend).shapes.find(s => s.name === 'Jacket body')!.pts.map(p => p.x)
    await user.click(within(garmentGroup().getByRole('group', { name: 'Fit of the garment' })).getByRole('button', { name: 'Loose' }))
    await save(user)
    const after = draft(backend).shapes.find(s => s.name === 'Jacket body')!.pts.map(p => p.x)
    expect(Math.max(...after) - Math.min(...after)).toBeGreaterThan(Math.max(...before) - Math.min(...before))
    await user.click(within(garmentGroup().getByRole('group', { name: 'Chest' })).getByRole('button', { name: 'Raise Chest' }))
    await save(user)
    expect(draft(backend).objects.find(o => o.name === 'Jacket')!.garment!.fit).toBe('custom')
    expect(garmentGroup().getByLabelText('Fit: custom')).toBeInTheDocument()
    await user.click(within(garmentGroup().getByRole('group', { name: 'Fabric of the garment' })).getByRole('button', { name: 'Leather' }))
    await save(user)
    expect(draft(backend).objects.find(o => o.name === 'Jacket')!.garment).toMatchObject({ fabric: 'leather', stiffness: 85, weight: 600 })
    await user.click(within(garmentGroup().getByRole('group', { name: 'Layer of the garment' })).getByRole('button', { name: 'Mid' }))
    await save(user)
    expect(draft(backend).objects.find(o => o.name === 'Jacket')!.garment!.layer).toBe('mid')
  })

  it('lists the folds by cause, deletes one and brings it back, and turns the canvas to the side', async () => {
    const { user, backend } = await open(dressed(['jacket']))
    const { pick } = await import('../../../../test/designerUi')
    await pick(user, 'Jacket', 'object')
    const folds = within(screen.getByRole('group', { name: 'Folds' }))
    const pulled = within(folds.getByRole('group', { name: 'Pulled tight' }))
    expect(pulled.getAllByRole('listitem')).toHaveLength(2)
    await user.click(pulled.getByRole('button', { name: /Tension 1/ }))
    await user.click(folds.getByRole('button', { name: 'Delete' }))
    await save(user)
    expect(draft(backend).objects.find(o => o.name === 'Jacket')!.garment!.edits).toEqual([expect.objectContaining({ deleted: true })])
    await user.click(pulled.getByRole('button', { name: 'Bring back' }))
    await save(user)
    expect(draft(backend).objects.find(o => o.name === 'Jacket')!.garment!.edits).toEqual([])
    // the folds are drawn over the jacket
    expect(screen.getByRole('application').querySelectorAll('path[data-fold]').length).toBeGreaterThan(0)
    const turning = within(screen.getByRole('group', { name: 'Turning' }))
    await user.click(turning.getByRole('button', { name: 'Side' }))
    expect(turning.getByRole('button', { name: 'Side' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('the Overview’s Outfit section', () => {
  it('has a row per layer with its lock; None takes a layer off, a chip puts a garment on, and Save as an outfit keeps it', async () => {
    const { user, backend } = await open(dressed(['tshirt', 'trousers', 'jacket', 'shoes']))
    const rows = outfit().getAllByRole('group').filter(g => g.parentElement?.getAttribute('aria-label') === 'Outfit').map(g => g.getAttribute('aria-label'))
    expect(rows).toEqual(['Underwear', 'Base', 'Mid', 'Outer', 'Accessories'])
    const outer = within(outfit().getByRole('group', { name: 'Outer' }))
    expect(outer.getByRole('button', { name: /Jacket/ })).toHaveAttribute('aria-pressed', 'true')
    await user.click(outer.getByRole('button', { name: 'None' }))
    expect(outer.getByRole('button', { name: /Jacket/ })).toHaveAttribute('aria-pressed', 'false')
    const jacket = draft(backend).objects.find(o => o.name === 'Jacket')!
    expect(screen.getByRole('application').querySelector(`path[data-shape="${jacket.shapes[0]}"]`)).toBeNull()
    await user.click(outer.getByRole('button', { name: 'Lock Outer' }))
    expect(outer.getByRole('button', { name: 'Unlock Outer' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(outfit().getByRole('button', { name: 'Save as an outfit' }))
    await save(user)
    const saved = (draft(backend).presets ?? []).find(p => p.kind === 'Outfit')!
    expect(saved.name).toBe('Outfit 1')
    expect(saved.hidden).toEqual([jacket.id])
    expect(outfit().getByRole('button', { name: 'Outfit 1' })).toHaveAttribute('aria-pressed', 'true')
    // a locked layer stays as it is when the look is rolled
    for (let k = 0; k < 4; k++) await user.click(within(screen.getByRole('group', { name: 'Roll' })).getByRole('button', { name: 'Roll' }))
    expect(outer.getByRole('button', { name: /Jacket/ })).toHaveAttribute('aria-pressed', 'false')
  })
})

describe('the measurements', () => {
  it('show the waist length, the bust point and the width across the back', async () => {
    await open()
    const m = within(screen.getByRole('group', { name: 'For the garments' }))
    expect(m.getByText('Waist length')).toBeInTheDocument()
    expect(m.getByText(/\d+ back · \d+ front/)).toBeInTheDocument()
    expect(m.getByText(/\d+ down · \d+ apart/)).toBeInTheDocument()
    expect(m.getByText('Across back')).toBeInTheDocument()
  })
})
