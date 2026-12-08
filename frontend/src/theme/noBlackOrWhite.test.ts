import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_PALETTE } from './defaults'
import { panelFill, panelLight, panelLightHover, panelSurfaces } from './panelColors'
import { boundLightness, isBlackOrWhite, lightnessBounds, rgbOf } from './readable'
import { HOVER_STEP, SURFACE_OFFSETS, ZONE_LOOKS, fillInk, pageTone, paperGrounds, paperInks, resolvePalette, surfaceAt } from './zoneLooks'
import { ZONE_KEYS, type ZonePalette } from './types'
import type { HSL } from './contrast'

// The design system's rule (colour-zones.md, Surfaces and ink; the user, 2026-12-06): no background is opaque black or white, hovered or
// not, an input included, and no focus ring is black or white either: rings are the user's accent. Black is an OKLab lightness of 0.24 or
// less; white one of 0.93 or more with almost no colour (readable.ts). Ink (text, icons, ticks) may be either.

const HUES = Array.from({ length: 24 }, (_, i) => i * 15)
const name = (c: HSL) => `hsl(${c.h}, ${c.s}%, ${c.l}%)`
const blackOrWhite = (c: HSL) => isBlackOrWhite(rgbOf(c))

describe('no colour the theme draws a ground in is black or white', () => {
  it('holds every hue and saturation inside its bounds', () => {
    const bad: string[] = []
    for (const h of HUES) for (const s of [0, 20, 45, 70, 100]) {
      const { min, max } = lightnessBounds(h, s)
      for (const l of [min, max]) if (blackOrWhite({ h, s, l })) bad.push(name({ h, s, l }))
      if (boundLightness({ h, s, l: 0 }).l !== min || boundLightness({ h, s, l: 100 }).l !== max) bad.push(`bound ${h}/${s}`)
    }
    expect(bad).toEqual([])
  })

  it.each(ZONE_KEYS)('in %s: the surfaces, the fills and their hover and dim shades, the paper and the panels', zone => {
    const bad: string[] = []
    const check = (label: string, c: HSL) => { if (blackOrWhite(c)) bad.push(`${label} ${name(c)}`) }
    for (const h of HUES) {
      const pal: ZonePalette = { theme: { h }, accent: { h: (h + 120) % 360 }, alert: { h: (h + 200) % 360 }, accent2: { h: (h + 60) % 360 } }
      const colors = resolvePalette(pal, zone)
      for (const offset of SURFACE_OFFSETS) check(`surface ${offset}`, surfaceAt(colors.theme, offset))
      for (const key of ['accent', 'alert', 'accent2'] as const) {
        const fill = colors[key]
        const d = fillInk(fill, h).dir
        check(key, fill)
        check(`${key} hover`, boundLightness({ ...fill, l: fill.l + HOVER_STEP * d }))
        if (key === 'accent') check('accent dim', boundLightness({ ...fill, s: Math.max(0, fill.s - 20), l: fill.l + 14 * d }))
      }
      const g = paperGrounds(zone, { theme: h, accent: pal.accent.h })
      for (const [label, c] of [['paper', g.paper], ['paper soft', g.soft], ['page', g.page], ...g.frames.map((f, i) => [`frame ${i + 1}`, f])] as Array<[string, HSL]>) check(label, c)
      // An input (g.field) is a translucent recess, not an opaque ground (the user's choice): it may darken a dark sheet further.
      // Ink may be black or white, but the paper's inks exist (they read on every ground above).
      expect(Object.keys(paperInks(zone, { theme: h, accent: pal.accent.h }))).toHaveLength(5)
      for (const key of ['accent', 'accent2'] as const) {
        const panel = panelFill(colors[key])
        for (const [label, c] of panelSurfaces(panel)) check(`panel ${label}`, c)
        check('panel light', panelLight(panel))
        check('panel light hover', panelLightHover(panel))
      }
    }
    expect(bad).toEqual([])
  })

  it('draws the Preview page, by day and by night, off black and white', () => {
    const bad: string[] = []
    for (const h of HUES) for (const tone of ['day', 'night'] as const) {
      const t = pageTone(tone, h, (h + 120) % 360)
      for (const key of ['page', 'hover', 'selected'] as const) if (blackOrWhite(t[key])) bad.push(`${tone} ${key} ${name(t[key])}`)
    }
    expect(bad).toEqual([])
  })

  it('starts from the zone looks the default palette is resolved with', () => {
    for (const zone of ZONE_KEYS) expect(resolvePalette(DEFAULT_PALETTE, zone).theme.s).toBe(ZONE_LOOKS[zone].themeS)
  })
})

// The stylesheets: every .scss under src/ but the design system's own preview chrome, whose grounds are not the app's.
const SRC = path.resolve(__dirname, '..')
function sheets(dir: string): string[] {
  return readdirSync(dir).flatMap(entry => {
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) return entry === 'designSystem' || entry === 'node_modules' ? [] : sheets(full)
    return entry.endsWith('.scss') ? [full] : []
  })
}
const files = sheets(SRC).map(file => ({ file: path.relative(SRC, file).split(path.sep).join('/'), text: readFileSync(file, 'utf-8') }))

// A colour that is black or white whatever the zone: written out, the inks (black in a light zone, white in a dark one) and currentColor
// (which is the ink).
const BW = String.raw`(?:#fff(?:fff)?\b|#000(?:000)?\b|\bwhite\b|\bblack\b|hsl\(0,? 0%,? (?:0|100)%\)|rgb\((?:0,? ?0,? ?0|255,? ?255,? ?255)\)|currentColor|var\(--(?:ink|level-ink|wr-ink|rd-ink|rail-ink)\))`
// What may be: a map brush's own colour (a picture of what it paints) and the schedule printed on paper.
const EXEMPT = [/\.mapBrushDot/, /wrPrintSchedule/]

describe('no stylesheet draws a black or white background or focus ring', () => {
  it('reads the stylesheets', () => {
    expect(files.length).toBeGreaterThan(40)
    expect(files.map(f => f.file)).toContain('assets/Interfaces/writer/styles/_schedule.scss')
  })

  it('fills no background with black, white or the ink', () => {
    const solid = new RegExp(String.raw`background(?:-color)?:\s*${BW}\s*[;}]`)
    const bad = files.flatMap(({ file, text }) => text.split('\n')
      .map((line, i) => [i + 1, line] as const)
      .filter(([, line]) => solid.test(line) && !EXEMPT.some(e => e.test(line)))
      .map(([n, line]) => `${file}:${n}: ${line.trim().slice(0, 90)}`))
    expect(bad).toEqual([])
  })

  it('draws every focus ring in an accent, never in black, white or the ink', () => {
    const bad: string[] = []
    for (const { file, text } of files) {
      for (const m of text.matchAll(/:focus(?:-visible|-within)?\b/g)) {
        const open = text.indexOf('{', m.index)
        if (open < 0 || /[;}]/.test(text.slice(m.index + m[0].length, open))) continue
        let depth = 0
        let end = open
        for (; end < text.length; end++) {
          if (text[end] === '{') depth++
          else if (text[end] === '}' && --depth === 0) break
        }
        const block = text.slice(open + 1, end)
        for (const d of block.matchAll(/(outline(?:-color)?|box-shadow|border-bottom-color)\s*:\s*([^;}]+)/g)) {
          if (new RegExp(BW).test(d[2]) || /var\(--(?:on-accent|cardInk|pv-fg)\)/.test(d[2])) {
            bad.push(`${file}:${text.slice(0, m.index).split('\n').length}: ${d[1]}: ${d[2].trim().slice(0, 70)}`)
          }
        }
      }
    }
    expect(bad).toEqual([])
  })

  // A surface stepped by hand from the theme's lightness must stay inside its bounds, as theme.scss's own surfaces do.
  it('steps the theme lightness only inside its bounds', () => {
    const bad = files.flatMap(({ file, text }) => text.split('\n')
      .map((line, i) => [i + 1, line] as const)
      .filter(([, line]) => line.includes('calc(var(--color-theme-l)') && !line.includes('--color-theme-l-min'))
      .map(([n, line]) => `${file}:${n}: ${line.trim().slice(0, 90)}`))
    expect(bad).toEqual([])
  })

  it('rings keyboard focus in the user accent wherever a control draws none of its own', () => {
    const app = files.find(f => f.file === 'App.scss')!.text
    expect(app).toContain(':where(:focus-visible) { outline: 2px solid var(--user-accent, var(--accent)); outline-offset: 2px; }')
  })
})
