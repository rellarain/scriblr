import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { BodyPart, ModelContent } from '../../../../api/types'
import { draftEntry, modelsBackend } from '../../../../test/characterModelsBackend'
import { pick } from '../../../../test/designerUi'
import { addBodyPart } from './BodyPartMenu'
import DesignerConsole from './DesignerConsole'
import { formMorphKey } from './engine/forms'
import { normalizeContent } from './modelContent'

// Forms in the shape editor (slice 9f-3): the Overview's Forms section (a row for each axis, an amount for a blend form, a lock, one Roll with Roll back), the Forms tab
// (an object's axes, blend or swap, a card for each form), the band and the dashed base while a form is drawn, and the hairstyles part, whose styles own their locks.
vi.setConfig({ testTimeout: 90000 })

const seed = JSON.parse(readFileSync(path.resolve(__dirname, '../../../../../../backend/app/seed/body_templates.json'), 'utf-8')) as { templates: Array<{ id: string; content: ModelContent }>; parts: BodyPart[] }
const man = normalizeContent(seed.templates.find(t => t.id === 'man')!.content)
let n = 0
const withHair = (): ModelContent => {
  const r = addBodyPart(man, seed.parts.find(p => p.id === 'hairstyles')!, p => `${p}_hair${++n}`)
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
const forms = () => within(screen.getByRole('group', { name: 'Forms' }))
const row = (name: string) => within(forms().getByRole('group', { name }))
// the one Roll for forms and colours has a section of its own under the Colour palettes (slice 9f-4)
const rolls = () => within(screen.getByRole('group', { name: 'Roll' }))
const pathD = (id: string) => screen.getByRole('application').querySelector(`path[data-shape="${id}"]`)?.getAttribute('d') ?? null
const axis = (name: string) => within(screen.getByRole('region', { name: `Axis ${name}` }))

describe('the Overview’s Forms section', () => {
  it('has a row of forms for each axis, an amount for a blend form, and a lock', async () => {
    const { user } = await open()
    expect(forms().getAllByRole('group').map(g => g.getAttribute('aria-label'))).toEqual(['Eyes · Shape', 'Eyebrows · Weight', 'Nose · Shape', 'Mouth · Shape'])
    expect(row('Eyes · Shape').getByRole('button', { name: 'Almond' })).toHaveAttribute('aria-pressed', 'true')
    expect(row('Eyes · Shape').queryByRole('slider')).toBeNull()
    const before = pathD('lidupL')
    await user.click(row('Eyes · Shape').getByRole('button', { name: 'Hooded' }))
    expect(row('Eyes · Shape').getByRole('button', { name: 'Hooded' })).toHaveAttribute('aria-pressed', 'true')
    const amount = row('Eyes · Shape').getByRole('slider', { name: 'Amount' })
    expect(amount).toHaveAttribute('aria-valuetext', 'Hooded at 100 %')
    const full = pathD('lidupL')
    expect(full).not.toBe(before)
    fireEvent.change(amount, { target: { value: '40' } })
    expect(row('Eyes · Shape').getByRole('slider', { name: 'Amount' })).toHaveAttribute('aria-valuetext', 'Hooded at 40 %')
    expect(pathD('lidupL')).not.toBe(full)
    const lock = row('Nose · Shape').getByRole('button', { name: 'Lock Nose · Shape' })
    await user.click(lock)
    expect(row('Nose · Shape').getByRole('button', { name: 'Unlock Nose · Shape' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('rolls the forms but leaves a locked row, shows the seed, and rolls back', async () => {
    const { user } = await open()
    expect(rolls().getByRole('button', { name: 'Roll back' })).toBeDisabled()
    await user.click(row('Nose · Shape').getByRole('button', { name: 'Aquiline' }))
    await user.click(row('Nose · Shape').getByRole('button', { name: 'Lock Nose · Shape' }))
    for (let i = 0; i < 4; i++) {
      await user.click(rolls().getByRole('button', { name: 'Roll' }))
      expect(row('Nose · Shape').getByRole('button', { name: 'Aquiline' })).toHaveAttribute('aria-pressed', 'true')
    }
    expect(rolls().getByLabelText('Seed of the roll')).toHaveTextContent(/^seed \d+$/)
    const pressed = () => forms().getAllByRole('button').filter(b => b.getAttribute('aria-pressed') === 'true' && !/Lock/.test(b.getAttribute('aria-label') ?? '')).map(b => b.textContent)
    const rolled = pressed()
    await user.click(rolls().getByRole('button', { name: 'Roll' }))
    await user.click(rolls().getByRole('button', { name: 'Roll back' }))
    expect(pressed()).toEqual(rolled)
    expect(rolls().getByRole('button', { name: 'Roll back' })).toBeDisabled()
  })

  it('is not there for a model with no forms', async () => {
    await open(normalizeContent({ ...man, objects: man.objects.map(o => ({ ...o, axes: [] })) }))
    await screen.findByRole('heading', { name: 'Overview' })
    expect(screen.queryByRole('group', { name: 'Forms' })).toBeNull()
  })
})

describe('the Forms tab', () => {
  it('shows an object’s axes with a card for each form, and draws the chosen one with its base dashed and the rest dimmed', async () => {
    const { user } = await open()
    await pick(user, 'Eyes', 'object')
    await user.click(screen.getByRole('tab', { name: 'Forms' }))
    expect(screen.getByRole('heading', { name: 'Forms of Eyes' })).toBeInTheDocument()
    const shape = axis('Shape')
    expect(shape.getByRole('button', { name: 'Blend' })).toHaveAttribute('aria-pressed', 'true')
    expect(shape.getAllByRole('button', { pressed: false }).concat(shape.getAllByRole('button', { pressed: true })).length).toBeGreaterThan(4)
    expect(shape.getByRole('button', { name: /^Almond/ })).toHaveTextContent('base · default')
    expect(shape.getByRole('button', { name: /^Round/ })).toHaveTextContent('front only')
    expect(screen.queryByRole('group', { name: 'Drawing a form' })).toBeNull()
    await user.click(shape.getByRole('button', { name: /^Round/ }))
    const band = within(screen.getByRole('group', { name: 'Drawing a form' }))
    expect(band.getByText('Editing Round')).toBeInTheDocument()
    expect(screen.getByRole('application').querySelectorAll('path[data-form-ghost]').length).toBeGreaterThan(3)
    expect(screen.getByRole('application').querySelector('path[data-shape="chin"]')).toHaveClass('cmShape--formDim')
    expect(screen.getByRole('application').querySelector('path[data-shape="lidupL"]')).not.toHaveClass('cmShape--formDim')
    // what the form does to each shape, with a way back to the base
    const list = within(screen.getByRole('list', { name: 'What Round does to each shape' }))
    expect(list.getByText(/Eye white \(left\)/).parentElement).toHaveTextContent(/\d+ of 10 points moved/)
    await user.click(band.getByRole('button', { name: 'Side' }))
    expect(screen.getByRole('button', { name: 'Front view' })).toHaveAttribute('aria-pressed', 'false')
    await user.click(band.getByRole('button', { name: 'Front' }))
    await user.click(band.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('group', { name: 'Drawing a form' })).toBeNull()
    expect(shape.getByRole('button', { name: /^Almond/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('turns an axis into a swap axis and back, copies a form, keeps the base, and saves', async () => {
    const { user, backend } = await open()
    await pick(user, 'Nose', 'object')
    await user.click(screen.getByRole('tab', { name: 'Forms' }))
    const shape = axis('Shape')
    await user.click(shape.getByRole('button', { name: /^Straight/ }))
    expect(shape.getByRole('button', { name: 'Delete' })).toBeDisabled()
    await user.click(shape.getByRole('button', { name: /^Button/ }))
    await user.click(shape.getByRole('button', { name: 'Copy' }))
    expect(shape.getByRole('button', { name: /^Copy of Button/ })).toHaveAttribute('aria-pressed', 'true')
    await user.click(shape.getByRole('button', { name: 'Swap' }))
    expect(axis('Shape').getByRole('button', { name: 'Swap' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(axis('Shape').getByRole('button', { name: 'Blend' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(backend.entries[0].draft.objects.find(o => o.id === 'o_nose')!.axes![0].options.map(f => f.name)).toEqual(['Straight', 'Button', 'Copy of Button', 'Aquiline']))
    const draft = backend.entries[0].draft
    expect(draft.objects.find(o => o.id === 'o_nose')!.axes![0].kind).toBe('blend')
    const copy = draft.objects.find(o => o.id === 'o_nose')!.axes![0].options[2].id
    expect(draft.shapes.find(s => s.id === 'tip')!.morphs![formMorphKey('o_nose', 'shape', copy)]).toEqual(draft.shapes.find(s => s.id === 'tip')!.morphs![formMorphKey('o_nose', 'shape', 'button')])
  })

  it('keeps a point dragged in a blend form as the form’s moves, leaving the base alone', async () => {
    const { user, backend } = await open()
    const snap = screen.getByRole('button', { name: 'Snap' })
    if (snap.getAttribute('aria-pressed') === 'true') await user.click(snap)
    await pick(user, 'Eye white (left)', 'shape')
    await user.click(screen.getByRole('tab', { name: 'Forms' }))
    await user.click(axis('Shape').getByRole('button', { name: /^Round/ }))
    const canvas = screen.getByRole('application')
    const [x, y, w, h] = canvas.getAttribute('viewBox')!.split(' ').map(Number)
    const px = (wx: number, wy: number) => ({ clientX: ((wx - x) / w) * 704, clientY: ((wy - y) / h) * 616 })
    const dot = canvas.querySelectorAll('.cmPoint')[0]
    const [cx, cy] = [Number(dot.getAttribute('cx')), Number(dot.getAttribute('cy'))]
    fireEvent(dot, new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, ...px(cx, cy) }))
    fireEvent(canvas, new MouseEvent('pointermove', { bubbles: true, cancelable: true, button: 0, ...px(cx, cy - 4) }))
    fireEvent(canvas, new MouseEvent('pointerup', { bubbles: true, cancelable: true, button: 0, ...px(cx, cy - 4) }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    const key = formMorphKey('o_eyes', 'shape', 'round')
    const before = man.shapes.find(s => s.id === 'scleraL')!
    const moved = () => { const m = backend.entries[0].draft.shapes.find(s => s.id === 'scleraL')!.morphs![key]; return m.flatMap((d, i) => (Math.abs(d[1] - before.morphs![key][i][1]) > 0.01 ? [[i, Math.round((d[1] - before.morphs![key][i][1]) * 100) / 100]] : [])) }
    await waitFor(() => expect(moved().length).toBe(1))
    expect(moved()[0][1]).toBeCloseTo(-4, 0)
    const after = backend.entries[0].draft.shapes.find(s => s.id === 'scleraL')!
    expect(after.pts.map(p => [p.x, p.y])).toEqual(before.pts.map(p => [p.x, p.y]))
  })

  it('shows a hairstyle as a swap form owning its locks, on two layers', async () => {
    const { user } = await open(withHair())
    expect(row('Hairstyles · Style').getByRole('button', { name: 'Bob' })).toHaveAttribute('aria-pressed', 'true')
    expect(row('Hairstyles · Style').queryByRole('slider')).toBeNull()
    expect(row('Hairstyles · Style').getByText('A swap axis: one form at a time.')).toBeInTheDocument()
    await pick(user, 'Hairstyles', 'object')
    await user.click(screen.getByRole('tab', { name: 'Forms' }))
    const style = axis('Style')
    expect(style.getByRole('button', { name: 'Swap' })).toHaveAttribute('aria-pressed', 'true')
    expect(style.getAllByRole('button', { name: /^(Crop|Bob|Long|Curls)/ }).map(b => b.querySelector('.cmFormName')?.textContent)).toEqual(['Crop', 'Bob', 'Long', 'Curls'])
    await user.click(style.getByRole('button', { name: /^Long/ }))
    const list = within(screen.getByRole('list', { name: 'What Long does to each shape' }))
    const back = list.getByText('Back of the long hair').closest('li')!
    expect(back).toHaveTextContent('only in this form · back layer')
    expect(within(back).getByRole('checkbox', { name: 'Only in Long' })).toBeChecked()
    expect(list.getByText('Fringe').closest('li')!).toHaveTextContent('only in other forms · front layer')
  })
})
