import { describe, expect, it } from 'vitest'
import { panelDeepCss, panelFill, panelPairs } from './panelColors'
import { TEXT_TARGET, UI_TARGET } from './readable'
import { resolvePalette } from './zoneLooks'
import { ZONE_KEYS } from './types'

describe("HUI's and AUI's panel colour (the shell round, SH3)", () => {
  it('is the accent itself where white text already reads on it and on every step of it', () => {
    const dark = { h: 260, s: 80, l: 30 }
    expect(panelFill(dark)).toEqual(dark)
  })

  it('holds a light accent dark enough for white text, keeping its hue and saturation', () => {
    const light = { h: 55, s: 90, l: 60 }
    const fill = panelFill(light)
    expect(fill.h).toBe(55)
    expect(fill.s).toBe(90)
    expect(fill.l).toBeLessThan(60)
    for (const p of panelPairs(fill)) expect(p.ratio, p.id).toBeGreaterThanOrEqual(p.kind === 'text' ? TEXT_TARGET : UI_TARGET)
  })

  it('reads in every zone, for every hue', () => {
    for (const zone of ZONE_KEYS) {
      for (let h = 0; h < 360; h += 15) {
        const { accent } = resolvePalette({ theme: { h: 330 }, accent: { h }, alert: { h: 200 }, accent2: { h } }, zone)
        for (const p of panelPairs(panelFill(accent))) expect(p.ratio, `${zone} ${h} ${p.id}`).toBeGreaterThanOrEqual(p.kind === 'text' ? 4.5 : 3)
      }
    }
  })

  it('gives its white controls the panel mixed with 40% black as their ink', () => {
    expect(panelDeepCss({ h: 0, s: 0, l: 50 })).toBe('rgb(77, 77, 77)')
  })
})
