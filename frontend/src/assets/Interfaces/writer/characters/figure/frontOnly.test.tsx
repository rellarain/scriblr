import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CharacterFigure } from '../../../../../api/types'
import { copyOf } from '../../../../../designSystem/mockFigureModels'
import { previewModels } from '../../../../../designSystem/mockCharacterModels'
import { FIGURE_ANGLES } from '../../../admin/characters/designerFeatures'
import { FigureEditor } from './FigureEditor'
import { blankFigure, figureView, sceneView, withAngle } from './figureState'

// The writers' figures drawn from the front only (2026-12-04, designerFeatures.ts FIGURE_ANGLES off): the figure editor has no View group or Turn slider, and a figure
// or a scene look saved at an angle is drawn from the front (the angle is kept).
vi.setConfig({ testTimeout: 30000 })
vi.mock('../../../../../api/characterModelsApi', async importOriginal => ({ ...(await importOriginal<typeof import('../../../../../api/characterModelsApi')>()), getPublishedModels: vi.fn().mockResolvedValue({ models: [] }) }))

const sample = copyOf(previewModels()[0].draft)
const turned = (): CharacterFigure => withAngle(blankFigure(sample.id, sample.content), 90)

describe('a figure drawn from the front only', () => {
  it('is how the app is set', () => {
    expect(FIGURE_ANGLES).toBe(false)
  })

  it('keeps a saved angle but draws the figure and its scene looks from the front', () => {
    const f = turned()
    expect(f.angle).toBe(90)
    expect(figureView(f)).toBe('front')
    expect(sceneView({ figure: f, sceneLooks: { s1: { angle: 180 } } }, 's1')).toBe('front')
  })

  it('has no View group or Turn slider in the figure editor', () => {
    render(<FigureEditor projectId="p1" figure={turned()} model={sample} label="Ada, figure" setFigure={() => undefined} />)
    const bar = within(screen.getByRole('toolbar', { name: 'View and frame' }))
    expect(bar.queryByRole('group', { name: 'View' })).toBeNull()
    expect(bar.queryByRole('button', { name: 'Back view' })).toBeNull()
    expect(bar.queryByRole('combobox', { name: 'Angle' })).toBeNull()
    expect(bar.getByRole('button', { name: 'Whole figure' })).toBeInTheDocument()
    expect(screen.queryByRole('slider', { name: 'Turn' })).toBeNull()
  })
})
