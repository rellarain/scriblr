import type { HSL } from './contrast'
import { BLACK, TEXT_TARGET, UI_TARGET, WHITE, fitLightness, mixRgb, over, ratioOfRgb, rgbOf, type RGB } from './readable'
import { INK_STRENGTH, SURFACE_OFFSETS } from './zoneLooks'

// HUI's and AUI's colours (the shell round, SH3: shell-v1.md, Colours). An interface's rail, panel and consoles are all its accent, with no
// theme surfaces inside: HUI accent 2, AUI accent 1. The panel is the accent itself, held dark enough that light text reads on it and on every
// opaque step of it the consoles sit on, in every zone; inside it the theme's tokens are re-pointed at it (shell.scss, `.shellScope`): its
// surfaces are steps of the panel's colour, the ink is white, and what is the accent elsewhere is white with the panel's deepest step on it.

// --surface-sidebar-1's step inside a panel (theme.scss adds it to the panel's lightness): a step down, as its other surfaces are.
export const PANEL_SIDEBAR_SHADE = -4
// The ink on a white control inside a panel (a pressed tab, a primary button): the panel's colour mixed with this much black.
export const PANEL_DEEP_MIX = 40
// A white control's hover inside a panel: this light a grey.
export const PANEL_WHITE_HOVER_L = 88
// The washes inside a panel (--ov-lift-1..3, shell.scss) are lighter than the theme's (8, 14, 22%), so the panel can stay nearer its accent and
// a white label still reads on the strongest.
export const PANEL_LIFT_ALPHAS = [0.06, 0.1, 0.14]

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

// The panel's surfaces: theme.scss's offsets from the panel's lightness (SURFACE_OFFSETS, in that order), and sidebar-1's own step.
export function panelSurfaces(fill: HSL): Array<[string, HSL]> {
  const names = ['base', 'side', 'deep', 'deeper', 'sidebar-2', 'raised-a', 'raised-b', 'raised-active', 'raised']
  const at = (offset: number): HSL => ({ h: fill.h, s: fill.s, l: clamp(fill.l + offset, 0, 100) })
  return [...names.map((name, i): [string, HSL] => [name, at(SURFACE_OFFSETS[i])]), ['sidebar-1', at(PANEL_SIDEBAR_SHADE)]]
}

// The ink on a panel's white controls: the deepest step.
export const panelDeepRgb = (fill: HSL): RGB => mixRgb(BLACK, PANEL_DEEP_MIX, rgbOf(fill))
export const panelDeepCss = (fill: HSL): string => {
  const [r, g, b] = panelDeepRgb(fill).map(c => Math.round(c * 255))
  return `rgb(${r}, ${g}, ${b})`
}

export interface PanelPair { id: string; label: string; kind: 'text' | 'ui'; ratio: number }

// Everything a panel's colour carries: the white ink and the muted and faint ink on each of its surfaces, the ink and the muted ink on the
// strongest wash over the panel itself (a button's label, hovered), and the deep ink on a white control and on its hover.
export function panelPairs(fill: HSL): PanelPair[] {
  const out: PanelPair[] = []
  const strength = INK_STRENGTH.dark
  const surfaces = panelSurfaces(fill)
  for (const [name, c] of surfaces) {
    const bg = rgbOf(c)
    out.push({ id: `ink/${name}`, label: `Ink on the panel's surface-${name}`, kind: 'text', ratio: ratioOfRgb(WHITE, bg) })
    out.push({ id: `ink-muted/${name}`, label: `Muted ink on the panel's surface-${name}`, kind: 'text', ratio: ratioOfRgb(over(WHITE, strength.muted / 100, bg), bg) })
    out.push({ id: `ink-faint/${name}`, label: `Faint ink on the panel's surface-${name}`, kind: 'ui', ratio: ratioOfRgb(over(WHITE, strength.faint / 100, bg), bg) })
  }
  const lifted = over(WHITE, PANEL_LIFT_ALPHAS[PANEL_LIFT_ALPHAS.length - 1], rgbOf(fill))
  out.push({ id: 'ink/lift', label: 'Ink on the strongest wash over the panel', kind: 'text', ratio: ratioOfRgb(WHITE, lifted) })
  out.push({ id: 'ink-muted/lift', label: 'Muted ink on the strongest wash over the panel', kind: 'text', ratio: ratioOfRgb(over(WHITE, strength.muted / 100, lifted), lifted) })
  const deep = panelDeepRgb(fill)
  out.push({ id: 'deep/white', label: 'The deep ink on a white control', kind: 'text', ratio: ratioOfRgb(deep, WHITE) })
  const hover = rgbOf({ h: 0, s: 0, l: PANEL_WHITE_HOVER_L })
  out.push({ id: 'deep/white-hover', label: 'The deep ink on a white control, hovered', kind: 'text', ratio: ratioOfRgb(deep, hover) })
  return out
}

const passes = (fill: HSL) => panelPairs(fill).every(p => p.ratio >= (p.kind === 'text' ? TEXT_TARGET : UI_TARGET))

// A panel's colour from its accent: the accent's hue and saturation, its lightness as it is or lower, until every pair above reads.
const cache = new Map<string, HSL>()
export function panelFill(accent: HSL): HSL {
  const key = `${accent.h}|${accent.s}|${accent.l}`
  let fill = cache.get(key)
  if (!fill) {
    const l = fitLightness(accent.h, accent.s, accent.l, -1, c => passes(c))
    fill = { h: accent.h, s: accent.s, l }
    cache.set(key, fill)
  }
  return fill
}
