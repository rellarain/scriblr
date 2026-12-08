import { inkColor, type HSL } from './contrast'
import {
  BLACK, TEXT_TARGET, UI_TARGET, bestInk, boundLightness, fitFill, fitLightness, isBlackOrWhite, over, ratioOf, ratioOfRgb, rgbOf, type RGB,
} from './readable'
import type { PaletteKey, ZoneKey, ZonePalette } from './types'

// Each time zone has a fixed LOOK: whether the background is dark or light, and
// how saturated and how light every colour is. The user only chooses the four
// hues (theme, accent, alert, accent 2); everything else comes from here.
//
//   night  dark background, light text, muted colours
//   dusk   dark background, light text, vivid colours
//   day    light background, dark text, vivid colours
//   dawn   light background, dark text, muted colours
//
// The numbers in a look are where each colour STARTS. Readability is by WCAG contrast (readable.ts), not
// by lightness, which is blind to hue: where a hue would leave text under 4.5:1, the colour's lightness is
// moved a little (resolvePalette, below) until it reads, so any hue the user picks stays readable.
export type ZoneMode = 'dark' | 'light'

export interface ZoneLook {
  mode: ZoneMode
  summary: string
  themeS: number
  themeL: number
  accentS: number
  accentL: number
  alertS: number
  alertL: number
  // The Writer's page (paper) sits at this lightness before its own steps.
  paperL: number
}


const MUTED = { themeS: 15, accentS: 45, alertS: 70 }
const VIVID = { themeS: 30, accentS: 80, alertS: 100 }
const DARK_FILLS = { accentL: 62, alertL: 66 }
const LIGHT_FILLS = { accentL: 42, alertL: 46 }

export const ZONE_LOOKS: Record<ZoneKey, ZoneLook> = {
  night: { mode: 'dark', summary: 'Dark background, light text, muted colours', ...MUTED, themeL: 26, ...DARK_FILLS, paperL: 12 },
  dusk: { mode: 'dark', summary: 'Dark background, light text, vivid colours', ...VIVID, themeL: 34, ...DARK_FILLS, paperL: 18 },
  day: { mode: 'light', summary: 'Light background, dark text, vivid colours', ...VIVID, themeL: 86, ...LIGHT_FILLS, paperL: 97 },
  dawn: { mode: 'light', summary: 'Light background, dark text, muted colours', ...MUTED, themeL: 80, ...LIGHT_FILLS, paperL: 97 },
}

// The zone's one text colour: light on a dark zone, dark (tinted with the theme
// hue) on a light one.
export const zoneInk = (mode: ZoneMode, themeHue: number): HSL => inkColor(mode === 'dark' ? 'light' : 'dark', themeHue)

const LIGHT_INK: HSL = { h: 0, s: 0, l: 100 }
const darkInk = (themeHue: number): HSL => inkColor('dark', themeHue)

// The text on an accent, alert or accent 2 fill: whichever ink reads better on it (the fill itself has been fitted for one of
// them, resolvePalette). Its hover / dim shades step AWAY from that text: darker under light text, lighter under dark text (`dir`).
export function fillInk(fill: HSL, themeHue: number): { ink: HSL; dir: 1 | -1 } {
  return bestInk(fill, LIGHT_INK, darkInk(themeHue))
}

// The direction "away from the text" for the theme's own surfaces: darker on a dark
// zone (light text), lighter on a light one.
export const fillDirection = (mode: ZoneMode): 1 | -1 => (mode === 'dark' ? -1 : 1)
export const HOVER_STEP = 12
export const DIM_STEP = 14
export const DIM_SATURATION_DROP = 20

// How strong the muted and faint versions of the ink are (percent of the ink over what it sits on). They are text too, so
// they are held to the same 4.5:1: the fit of the theme's lightness (themeLightness) includes them. Light zones have no
// translucent tier: their ink is already as dark as it can be, so muted and faint are the ink itself.
export const INK_STRENGTH: Record<ZoneMode, { muted: number; faint: number }> = {
  dark: { muted: 90, faint: 84 },
  light: { muted: 100, faint: 100 },
}

// The theme's surfaces, as lightness offsets from its base (theme.scss):
// base, side, deep, deeper, the sidebar's second shade, the two ends of the older raised gradient, and
// the active raised card, then the flat raised surface (cards, tiles). The sidebar's first shade isn't a fixed offset -- see
// SIDEBAR_SHADE_1 below -- so it's checked on its own, not in this list.
export const SURFACE_OFFSETS = [0, -4, -10, -20, -9, -1, -8, 3, -5]

// --surface-sidebar-1's step from --color-theme-l (theme.scss): a light zone's
// already-bright background can afford a deeper recess, but the same subtraction on
// a dark zone's already-low lightness crushes toward pure black, so dark zones step
// up instead, by less than light zones step down.
export const SIDEBAR_SHADE_1: Record<ZoneMode, number> = { light: -17, dark: 6 }

// The overlays a surface can carry (--ov-sink-*: black at 0.16 / 0.25 / 0.35 times --shade-k) darken it below its tier.
export const SINK_ALPHAS = [0, 0.16, 0.25, 0.35]
export const shadeK = (mode: ZoneMode): number => (mode === 'dark' ? 1 : 0.55)

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

// A surface of the theme: its offset from the theme's lightness, held off black and white (readable.ts, lightnessBounds; theme.scss clamps
// the same way with --color-theme-l-min and --color-theme-l-max). Night's deepest surface, 20 points under a dark theme, would be black.
export const surfaceAt = (theme: HSL, offset: number): HSL => boundLightness({ ...theme, l: clamp(theme.l + offset, 0, 100) })

// The deepest lift overlay (--ov-lift-3: the ink at 22%) a surface carries on hover or press.
export const LIFT_ALPHA = 0.22
// The strength of the ink of the kind label on the card of an inherited answer (a recess, --ov-sink-1, in its field group's recess), which is fainter than
// its title (a light zone's muted and faint ink are the ink itself, so it is its own tier). `.wrAnswerFromKind` in _plot-fields.scss says 80%.
export const ANSWER_KIND_ALPHA = 0.8
// A keyword chip in a row of the Plot contents sits on the sink overlay (--ov-sink-1) and its text is the row's ink at 72%, fainter than the name and the description (72% is near the
// least that reads: 65% does not reach 4.5:1). `.wrNavChip` in _plot.scss says 72%.
export const NAV_CHIP_INK_ALPHA = 0.72
// The subtle ink of a value's card and a plotpoint's tile (the place line, the fieldset and the field: PlotValueHead.tsx): the card's ink at 80% on its
// category colour. `.wrValuePlace` and `.wrValueField` in _plot-fields.scss say 80%.
export const PLOT_SUBTLE_ALPHA = 0.8

// The Schedule console's facet colours: a hue the user picks, at one saturation and lightness, light enough to read on the dark level fill the console sits on
// (a line, a dot or a bar, 3:1 on the tile). A shift's block is the facet colour mixed into the card behind it at these shares (`.wrSchedBlock` in _schedule.scss
// says 14, 26, 20 and 20%), with the level's white ink as its text.
export const FACET_COLOR = { s: 55, l: 78 }
// The Schedule console's roles (UUI U5): a fixed hue each, at a middle lightness, for the stripe on a role's block and its dot (the role is always
// named in words too, so the colour is never the only sign).
// `mix` is the share of the role's own colour; the rest is the zone's ink (`color-mix(in srgb, <role> 50%, var(--ink))`).
export const ROLE_COLOR = { s: 60, l: 46, mix: 50 }
export const ROLE_HUES = { writing: 32, reading: 200, learning: 140, helper: 300, admin: 260 } as const
export const BLOCK_MIX = { base: 0.14, done: 0.26, partly: 0.2, inProgress: 0.2 }

// Does the zone's ink (and its muted and faint tiers) read on every surface of a theme at this lightness?
function surfacesRead(hue: number, look: ZoneLook, themeL: number): boolean {
  const ink = rgbOf(zoneInk(look.mode, hue))
  const { muted, faint } = INK_STRENGTH[look.mode]
  const offsets = [...SURFACE_OFFSETS, SIDEBAR_SHADE_1[look.mode]]
  for (const offset of offsets) {
    const surface = rgbOf(surfaceAt({ h: hue, s: look.themeS, l: themeL }, offset))
    for (const sink of SINK_ALPHAS) {
      const bg = over(BLACK, sink * shadeK(look.mode), surface)
      for (const strength of [100, muted, faint]) {
        if (ratioOfRgb(over(ink, strength / 100, bg), bg) < TEXT_TARGET) return false
      }
    }
  }
  // A hovered or pressed surface (the ink lifts it by up to LIFT_ALPHA): measured on the base and the deep surface.
  for (const offset of [0, SURFACE_OFFSETS[2]]) {
    const surface = rgbOf(surfaceAt({ h: hue, s: look.themeS, l: themeL }, offset))
    const bg = over(ink, LIFT_ALPHA, surface)
    for (const strength of [100, muted]) {
      if (ratioOfRgb(over(ink, strength / 100, bg), bg) < TEXT_TARGET) return false
    }
  }
  return true
}

// The lightness a theme of this hue is drawn at: the zone's own, moved the least that lets the ink read on every one of its
// surfaces (darker on a dark zone, lighter on a light one).
const themeCache = new Map<string, number>()
export function themeLightness(hue: number, look: ZoneLook): number {
  const key = `${look.mode}/${look.themeS}/${look.themeL}/${hue}`
  let l = themeCache.get(key)
  if (l === undefined) {
    l = fitLightness(hue, look.themeS, look.themeL, look.mode === 'dark' ? -1 : 1, c => surfacesRead(hue, look, c.l))
    themeCache.set(key, l)
  }
  return l
}

// The Writer's page. Its shades are written as `paper-l - N% * dir`, so they
// step toward the text colour: darker on a light sheet (dir 1), lighter on a
// dark one (dir -1). Fields go the other way (`paper-l + N% * dir`).
export interface PaperLook {
  dir: 1 | -1
  // The page's text inks, as lightness (hue and saturation: the theme's, desaturated; see theme.scss).
  ink: number
  ink2: number
  label: number
  muted: number
  placeholder: number
  // How far the Writer's page, and then each nested card on it (frame 1..5), steps from the sheet, in points: deep enough to see,
  // shallow enough that the inks still read on it.
  page: number
  frames: [number, number, number, number, number]
  // Reaction bar fills (lightness).
  react: number
}

export const PAPER_LOOKS: Record<ZoneMode, PaperLook> = {
  light: { dir: 1, ink: 10, ink2: 18, label: 24, muted: 28, placeholder: 32, page: 4, frames: [6, 9, 12, 15, 18], react: 91 },
  dark: { dir: -1, ink: 100, ink2: 96, label: 93, muted: 91, placeholder: 88, page: 4, frames: [5, 8, 10, 12, 14], react: 21 },
}

export interface PaperHues { theme: number; accent: number; alert: number }

// The sheet's lightness for these hues: the zone's own (paperL), moved the least that keeps the sheet and every ground stepped from it off
// white on a light zone and off black on a dark one (readable.ts; the user, 2026-12-06): a light sheet a little deeper, a dark one a little lighter.
const paperLCache = new Map<string, number>()
export function paperLightness(zone: ZoneKey, hues: Pick<PaperHues, 'theme' | 'accent'>): number {
  const key = `${zone}/${hues.theme}/${hues.accent}`
  let l = paperLCache.get(key)
  if (l === undefined) {
    const look = ZONE_LOOKS[zone]
    const p = PAPER_LOOKS[look.mode]
    const grounds = (at: number): HSL[] => [
      { h: hues.accent, s: 45, l: at }, { h: hues.accent, s: 30, l: at - 2 * p.dir }, { h: hues.theme, s: look.themeS, l: at - p.page * p.dir },
      ...p.frames.map(n => ({ h: hues.theme, s: look.themeS, l: at - n * p.dir })),
    ]
    l = fitLightness(hues.accent, 45, look.paperL, p.dir === 1 ? -1 : 1, c => grounds(c.l).every(g => !isBlackOrWhite(rgbOf(g))))
    paperLCache.set(key, l)
  }
  return l
}
// An input on the paper is a recess of what it sits on (--paper-field: --ov-sink-1), not a lighter box: as a colour, the recess over a ground.
export const fieldOver = (zone: ZoneKey, ground: HSL): RGB => over(BLACK, SINK_ALPHAS[1] * shadeK(ZONE_LOOKS[zone].mode), rgbOf(ground))
// The page grounds: the sheet (`--paper`, `--paper-soft`), the Writer's chapter page and its nested cards, which are the theme's hue, and an input
// (a recess) on the sheet and on the deepest card.
export interface PaperGrounds { paper: HSL; soft: HSL; page: HSL; field: RGB; fieldDeep: RGB; frames: HSL[] }

// The paper's grounds (theme.scss `--paper`, `--paper-soft`; writer.scss `.wrPage--chapter`: `--wr-page`, `--paper-field`, `--wr-frame-1..5`).
export function paperGrounds(zone: ZoneKey, hues: Pick<PaperHues, 'theme' | 'accent'>): PaperGrounds {
  const look = ZONE_LOOKS[zone]
  const p = PAPER_LOOKS[look.mode]
  const paperL = paperLightness(zone, hues)
  const at = (h: number, s: number, step: number): HSL => ({ h, s, l: paperL - step * p.dir })
  const frames = p.frames.map(n => at(hues.theme, look.themeS, n))
  const paper = at(hues.accent, 45, 0)
  return {
    paper,
    soft: at(hues.accent, 30, 2),
    page: at(hues.theme, look.themeS, p.page),
    field: fieldOver(zone, paper),
    fieldDeep: fieldOver(zone, frames[frames.length - 1]),
    frames,
  }
}

// The inks of the page, as colours (theme.scss `--paper-ink`..`--paper-placeholder`): each starts at its PAPER_LOOKS lightness and is moved toward
// the text's side only as far as it needs to read (4.5:1) on every ground it can sit on (the placeholder only in an input or on the sheet).
// Fitted once per zone and hues (every book's tokens ask for them, on every render).
const paperInksCache = new Map<string, Record<'ink' | 'ink2' | 'label' | 'muted' | 'placeholder', HSL>>()
export function paperInks(zone: ZoneKey, hues: Pick<PaperHues, 'theme' | 'accent'>): Record<'ink' | 'ink2' | 'label' | 'muted' | 'placeholder', HSL> {
  const key = `${zone}/${hues.theme}/${hues.accent}`
  const cached = paperInksCache.get(key)
  if (cached) return cached
  const p = PAPER_LOOKS[ZONE_LOOKS[zone].mode]
  const g = paperGrounds(zone, hues)
  const sheet = [rgbOf(g.paper), rgbOf(g.soft), rgbOf(g.page), g.field, g.fieldDeep]
  const every = [...sheet, ...g.frames.map(rgbOf)]
  const dir: 1 | -1 = p.dir === 1 ? -1 : 1
  // The ink also reads at 88% (the page's own muted text, --wr-page-muted).
  const fit = (s: number, l: number, grounds: RGB[], strength = 1): HSL =>
    ({ h: hues.theme, s, l: fitLightness(hues.theme, s, l, dir, c => grounds.every(b => ratioOfRgb(over(rgbOf(c), strength, b), b) >= TEXT_TARGET && ratioOfRgb(rgbOf(c), b) >= TEXT_TARGET)) })
  const inks = { ink: fit(12, p.ink, every, 0.88), ink2: fit(10, p.ink2, every), label: fit(8, p.label, every), muted: fit(8, p.muted, every), placeholder: fit(6, p.placeholder, sheet) }
  paperInksCache.set(key, inks)
  return inks
}

// The reaction bars' lightness (`--paper-react-l`): PAPER_LOOKS's, moved the least that keeps all six bars off white (a light zone) or black (a dark one).
const reactCache = new Map<string, number>()
export function reactLightness(zone: ZoneKey, hues: Pick<PaperHues, 'accent' | 'alert'>): number {
  const key = `${zone}/${hues.accent}/${hues.alert}`
  const cached = reactCache.get(key)
  if (cached !== undefined) return cached
  const p = PAPER_LOOKS[ZONE_LOOKS[zone].mode]
  const bars = (l: number): HSL[] => [...LIKE_BAR_SATURATIONS.map(s => ({ h: hues.accent, s, l })), ...DISLIKE_BAR_SATURATIONS.map(s => ({ h: hues.alert, s, l }))]
  const l = fitLightness(hues.accent, 30, p.react, p.dir === 1 ? -1 : 1, c => bars(c.l).every(b => !isBlackOrWhite(rgbOf(b))))
  reactCache.set(key, l)
  return l
}

// The reaction bars' fills at their three strengths: the accent's hue for a like, the alert's for a dislike.
export const LIKE_BAR_SATURATIONS = [30, 62, 96]
export const DISLIKE_BAR_SATURATIONS = [26, 58, 92]

export interface PaperAccents { error: HSL; like: HSL; dislike: HSL }

// The three coloured marks on the page, each moved only as far as it needs to read: the page's error text (4.5:1 on the sheet, its soft
// shade, the chapter page, a field and the first card) and the like and dislike hearts (3:1 on their three fills, as icons).
export function paperAccents(zone: ZoneKey, hues: PaperHues): PaperAccents {
  const look = ZONE_LOOKS[zone]
  const p = PAPER_LOOKS[look.mode]
  const g = paperGrounds(zone, hues)
  const dir: 1 | -1 = p.dir === 1 ? -1 : 1 // away from the page: darker on a light sheet
  const errorGrounds = [rgbOf(g.paper), rgbOf(g.soft), rgbOf(g.page), g.field, rgbOf(g.frames[0])]
  const errorL = fitLightness(hues.alert, look.alertS, look.alertL, dir, c => errorGrounds.every(b => ratioOfRgb(rgbOf(c), b) >= TEXT_TARGET))
  const react = reactLightness(zone, hues)
  const likeBars = LIKE_BAR_SATURATIONS.map(s => ({ h: hues.accent, s, l: react }))
  const likeL = fitLightness(hues.accent, 72, look.accentL, dir, c => likeBars.every(b => ratioOf(c, b) >= UI_TARGET))
  const dislikeBars = DISLIKE_BAR_SATURATIONS.map(s => ({ h: hues.alert, s, l: react }))
  const dislikeL = fitLightness(hues.alert, look.alertS, look.alertL, dir, c => dislikeBars.every(b => ratioOf(c, b) >= UI_TARGET))
  return {
    error: { h: hues.alert, s: look.alertS, l: errorL },
    like: { h: hues.accent, s: 72, l: likeL },
    dislike: { h: hues.alert, s: look.alertS, l: dislikeL },
  }
}

// A palette's hues with the zone's saturation and lightness filled in -- the lightness moved, where the hue needs it, until text reads
// on it: the theme's so the ink reads on every surface; each fill's so one of the two inks reads on it (fillInk picks it).
export type ResolvedPalette = Record<PaletteKey, HSL>

const paletteCache = new Map<string, ResolvedPalette>()
export function resolvePalette(pal: ZonePalette, zone: ZoneKey): ResolvedPalette {
  const key = `${zone}/${pal.theme.h}/${pal.accent.h}/${pal.alert.h}/${pal.accent2.h}`
  const cached = paletteCache.get(key)
  if (cached) return cached
  const look = ZONE_LOOKS[zone]
  const prefer = look.mode === 'dark' ? 'dark' : 'light'
  const dark = darkInk(pal.theme.h)
  // Held off black and white too (a bright, pale fill would be white); its ink still reads there, by a wide margin.
  const fill = (h: number, s: number, l: number) => boundLightness(fitFill({ h, s, l }, LIGHT_INK, dark, prefer).fill)
  const resolved: ResolvedPalette = {
    theme: boundLightness({ h: pal.theme.h, s: look.themeS, l: themeLightness(pal.theme.h, look) }),
    accent: fill(pal.accent.h, look.accentS, look.accentL),
    alert: fill(pal.alert.h, look.alertS, look.alertL),
    accent2: fill(pal.accent2.h, look.accentS, look.accentL),
  }
  paletteCache.set(key, resolved)
  return resolved
}


// The Preview page's own tone (the reader's day or night choice, writer.scss `.wrPage--day` and `--night`): the page, its text, its rules and
// its quiet text, themed like the paper of the Day or the Night zone whatever zone the app is in. They are the same pairs the audit
// measures for those zones (the chapter page, `paperInks`), so they read for every hue. The sentence highlights (a hovered and a selected
// sentence) are the accent's hue, starting where they were drawn (light by day, deep by night) and moved only as far as the page's text
// and quiet text read on them.
export type PageTone = Record<'page' | 'ink' | 'line' | 'muted' | 'hover' | 'selected', HSL>
const HIGHLIGHT_START: Record<'day' | 'night', { hover: [number, number]; selected: [number, number] }> = {
  day: { hover: [90, 92], selected: [90, 88] },
  night: { hover: [40, 26], selected: [45, 32] },
}
export function pageTone(tone: 'day' | 'night', theme: number, accent: number): PageTone {
  const zone: ZoneKey = tone
  const look = ZONE_LOOKS[zone]
  const p = PAPER_LOOKS[look.mode]
  const inks = paperInks(zone, { theme, accent })
  const toward: 1 | -1 = p.dir === 1 ? 1 : -1 // away from the text: lighter on the Day page, darker on the Night page
  // Held off white and black (a pale highlight on the Day page would be white); the text reads there with room to spare (the audit measures it).
  const highlight = ([s, l]: [number, number]): HSL => boundLightness({
    h: accent, s, l: fitLightness(accent, s, l, toward, c => ratioOf(inks.ink, c) >= TEXT_TARGET && ratioOf(inks.muted, c) >= TEXT_TARGET),
  })
  return {
    page: paperGrounds(zone, { theme, accent }).page,
    ink: inks.ink,
    line: { h: theme, s: look.themeS, l: paperLightness(zone, { theme, accent }) - 18 * p.dir },
    muted: inks.muted,
    hover: highlight(HIGHLIGHT_START[tone].hover),
    selected: highlight(HIGHLIGHT_START[tone].selected),
  }
}

// The admin Inbox's three tones (yes, no, neutral: App.scss `.inboxSection`) drawn as a mark: a face, a vote's glyph or a check mark in the tone's
// colour (an icon, held to 3:1), on the sidebar's two surfaces and under the deepest recess. Each is the tone's own hue (accent 2, the alert,
// and the theme for neutral), moved only as far as it needs to read there: lighter on a dark zone, darker on a light one. As a fill (a
// swatch, a bar, a pressed face) a tone is still the colour itself, with its own ink on it (the 'Fills' pairs).
export function toneMarks(zone: ZoneKey, theme: HSL, yes: HSL, no: HSL): Record<'yes' | 'no' | 'mid', HSL> {
  const look = ZONE_LOOKS[zone]
  const grounds = [SIDEBAR_SHADE_1[look.mode], SURFACE_OFFSETS[4]].flatMap(offset => {
    const surface = rgbOf(surfaceAt(theme, offset))
    return [surface, over(BLACK, SINK_ALPHAS[SINK_ALPHAS.length - 1] * shadeK(look.mode), surface)]
  })
  const toward: 1 | -1 = look.mode === 'dark' ? 1 : -1
  const mark = (c: HSL): HSL => ({ ...c, l: fitLightness(c.h, c.s, c.l, toward, m => grounds.every(g => ratioOfRgb(rgbOf(m), g) >= UI_TARGET)) })
  return { yes: mark(yes), no: mark(no), mid: mark({ h: theme.h, s: theme.s, l: 50 }) }
}

// The Schedule console's activity grid: a day's shade is one of four steps of the accent hue, in OKLCH so that a step is as light in every hue (a hue's own
// lightness is not), mid tones at a fair chroma, never white or black. `.wrSchedCalCell--1` to `--4` in _schedule.scss say the same lightnesses and chroma.
// The lowest step must read against the tile (3:1) in every hue.
export const CAL_STEPS = { lightness: [0.67, 0.72, 0.77, 0.82], chroma: 0.17, source: { s: 90, l: 50 } }
