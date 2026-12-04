import { readFileSync } from 'node:fs'
import path from 'node:path'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ModelContent, ModelShape } from '../../../../api/types'
import { content, draftEntry, modelsBackend } from '../../../../test/characterModelsBackend'
import { pick } from '../../../../test/designerUi'
import DesignerConsole from './DesignerConsole'
import { FIGURE_ANGLES } from './designerFeatures'
import { addGarment } from './engine/garments'
import { addGroup, addObject, addShape, newGroup, normalizeContent } from './modelContent'

// The front view only (2026-12-04, designerFeatures.ts FIGURE_ANGLES): with `angles={false}` the Designer has no back view, angle menu, Turn slider, Angles or Turning
// sections, no Side in the form band and no Turning for a garment; garments are drafted with no side keys.
vi.setConfig({ testTimeout: 120000 })

const sharp = (id: string, name: string, pts: Array<[number, number]>): ModelShape => ({ id, name, closed: true, z: 40, op: 1, view: 'both', half: 0, template: null, pts: pts.map(([x, y]) => ({ x, y, m: 's' as const })) })
function figure(): ModelContent {
  let c = content('Adult')
  c = addGroup(c, newGroup('gBody', 'Upper body'))
  c = addObject(c, 'gBody', { id: 'oBody', name: 'Torso part', layer: 'body', shapes: [] })
  c = addShape(c, 'oBody', sharp('body', 'Body', [[60, 60], [140, 60], [140, 160], [60, 160]]))
  return c
}
const seed = JSON.parse(readFileSync(path.resolve(__dirname, '../../../../../../backend/app/seed/body_templates.json'), 'utf-8')) as { templates: Array<{ id: string; content: ModelContent }> }
const man = normalizeContent(seed.templates.find(t => t.id === 'man')!.content)
let n = 0
function dressed(kind: string): ModelContent {
  const r = addGarment(man, kind, p => `${p}_fo${++n}`)
  if ('refused' in r) throw new Error(r.refused)
  return normalizeContent(r.content)
}

async function open(c: ModelContent, angles: boolean, tools: 'all' | 'shapes' = 'all') {
  modelsBackend([draftEntry('m', c)])
  const user = userEvent.setup()
  render(<DesignerConsole tools={tools} angles={angles} />)
  await screen.findByRole('region', { name: 'Designer' })
  return user
}

describe('the switch', () => {
  it('is off: every figure is drawn from the front', () => {
    expect(FIGURE_ANGLES).toBe(false)
  })
})

describe('the Designer drawn from the front only', () => {
  it('has no back view, angle menu, Turn slider, Angles or Turning sections', async () => {
    const user = await open(figure(), false)
    expect(screen.queryByRole('button', { name: 'Back view' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Front view' })).toBeNull()
    expect(screen.queryByRole('combobox', { name: 'Angle' })).toBeNull()
    expect(screen.queryByRole('slider', { name: 'Turn' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Angles' })).toBeNull()
    await pick(user, 'Body', 'shape')
    expect(screen.queryByRole('region', { name: 'Turning' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Raise Depth' })).toBeNull()
  })

  it('keeps them where a page asks for the angles (the console default)', async () => {
    const user = await open(figure(), true)
    expect(screen.getByRole('button', { name: 'Back view' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Angle' })).toBeInTheDocument()
    await pick(user, 'Body', 'shape')
    expect(screen.getByRole('button', { name: 'Raise Depth' })).toBeInTheDocument()
  })

  it('drafts a garment with no side keys, and its Garment section has no Turning', async () => {
    const c = dressed('shirt')
    const shirt = c.objects.find(o => o.garment?.kind === 'shirt')!
    const shapes = shirt.shapes.map(id => c.shapes.find(s => s.id === id)!)
    expect(shapes.length).toBeGreaterThan(0)
    for (const s of shapes) expect(s.turn?.angles ?? []).toEqual([])
    const user = await open(c, false, 'shapes')
    await pick(user, shirt.name, 'object')
    const garment = within(screen.getByRole('group', { name: 'Garment' }))
    expect(garment.getByText(/Made from the Shirt template/)).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Turning' })).toBeNull()
  })
})
