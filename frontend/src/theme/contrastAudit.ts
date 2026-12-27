import { chipLight, sliderLight, fillCap, fillHsl, stripeHsl, SAT_LOUD, SAT_MIDDLE, SAT_QUIET, SAT_TIERS } from './bookColors'
import { readableInk, type HSL } from './contrast'
import { levelPairs } from './levelContrast'
import { panelFill, panelPairs } from './panelColors'
import { OFF_SKY_SATURATION, skyLook } from './skyLook'
import {
  BLACK, TEXT_TARGET, WHITE, boundLightness, mixRgb, oklchHueOf, oklchToRgb, over, ratioOfRgb, rgbOf, type RGB,
} from './readable'
import {
  ANSWER_KIND_ALPHA, BLOCK_MIX, CAL_STEPS, ROLE_COLOR, ROLE_HUES, DISLIKE_BAR_SATURATIONS, FACET_COLOR, INK_STRENGTH, LIFT_ALPHA, LIKE_BAR_SATURATIONS, NAV_CHIP_INK_ALPHA, PLOT_SUBTLE_ALPHA, SIDEBAR_SHADE_1, SINK_ALPHAS, SURFACE_OFFSETS, ZONE_LOOKS,
  fillInk, pageTone, paperAccents, paperGrounds, paperInks, reactLightness, resolvePalette, shadeK, surfaceAt, toneMarks, zoneInk,
} from './zoneLooks'
import type { ZoneKey, ZonePalette } from './types'

// Is every piece of text, and every icon and control edge, readable in every zone? The audit lists the pairs the design system
// documents (what sits on what, in the colours the theme derives), computes the WCAG contrast ratio of each, and holds it to the
// threshold of its kind: 4.5:1 for text, 3:1 for large text, icons and control edges. It works from the same functions the theme
// draws with (resolvePalette, paperGrounds, fillHsl, ...), following theme.scss and writer.scss line for line, and it is run over
// every hue a user can pick (a 30-degree grid of the palette hues, every 5 degrees of a level colour). contrastAudit.test.ts keeps
// the theme honest; the design system's Contrast page is generated from it.

export type PairKind = 'text' | 'large' | 'ui'
export const MIN_RATIO: Record<PairKind, number> = { text: 4.5, large: 3, ui: 3 }

export interface Pair {
  id: string
  group: string
  label: string
  kind: PairKind
  ratio: number
}

export interface AuditHues { theme: number; accent: number; alert: number }
export const DEFAULT_HUES: AuditHues = { theme: 330, accent: 32, alert: 200 }

const hsl = (h: number, s: number, l: number): HSL => ({ h, s, l })
/** The ink's share in the global Schedule's pledged hours (schedule.scss, --sg-pledged). */
const PLEDGED_INK = 0.09
/** The ink's share in its strong marks (schedule.scss, --sg-mark). */
const MARK_INK = 0.8
/** The ink's share in the same mark stepped back: a milestone that is reached, or a later round's (schedule.scss, --sg-mark-soft). */
export const MARK_SOFT_INK = 0.64
/** The share of an item's fill in the base surface where the timeline steps it back (schedule.scss): a fresh card and the head of a later round's or a
 *  finished phase (in the zone's ink), and a loose card (still under a level's white). */
export const STEPPED_BACK = { soft: 45, loose: 88 }
/** How much of the ink an option that cannot be chosen keeps, in the list a dropdown opens (theme.scss: the rest is the list's ground). */
export const LIST_OFF_INK = 0.55
/** The banner's cards and squares (schedule.scss, .sgBnCard, .sgBnSq--on): a phase's colour's share in the surface, and in the ink. */
const BANNER_MIX = { card: 50, todo: 45 }
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

// ---------------------------------------------------------------- the pairs that depend on the palette

// The theme-derived pairs for one zone and one set of hues.
export function paletteRatios(zone: ZoneKey, hues: AuditHues = DEFAULT_HUES): Pair[] {
  const look = ZONE_LOOKS[zone]
  const palette: ZonePalette = { theme: { h: hues.theme }, accent: { h: hues.accent }, alert: { h: hues.alert }, accent2: { h: hues.accent } }
  const colors = resolvePalette(palette, zone)
  const ink = rgbOf(zoneInk(look.mode, hues.theme))
  const strength = INK_STRENGTH[look.mode]
  const out: Pair[] = []
  const add = (id: string, group: string, label: string, kind: PairKind, fg: RGB, bg: RGB) => out.push({ id, group, label, kind, ratio: ratioOfRgb(fg, bg) })

  // ---- text on the theme's surfaces (and under the darkest recess overlay a surface can carry)
  const sinkDeepest = SINK_ALPHAS[SINK_ALPHAS.length - 1] * shadeK(look.mode)
  const surfaces: Array<[string, number]> = [
    ['base', 0], ['side', SURFACE_OFFSETS[1]], ['deep', SURFACE_OFFSETS[2]], ['deeper', SURFACE_OFFSETS[3]], ['sidebar-1', SIDEBAR_SHADE_1[look.mode]],
    ['sidebar-2', SURFACE_OFFSETS[4]], ['raised-a', SURFACE_OFFSETS[5]], ['raised-b', SURFACE_OFFSETS[6]], ['raised-active', SURFACE_OFFSETS[7]], ['raised', SURFACE_OFFSETS[8]],
  ]
  for (const [name, offset] of surfaces) {
    const surface = rgbOf(surfaceAt(colors.theme, offset))
    for (const [suffix, bg] of [['', surface], [' under a recess', over(BLACK, sinkDeepest, surface)]] as Array<[string, RGB]>) {
      add(`ink/${name}${suffix ? '/sunk' : ''}`, 'Theme surfaces', `Ink on surface-${name}${suffix}`, 'ui', ink, bg)
      add(`ink-muted/${name}${suffix ? '/sunk' : ''}`, 'Theme surfaces', `Muted ink on surface-${name}${suffix}`, 'text', over(ink, strength.muted / 100, bg), bg)
      add(`ink-faint/${name}${suffix ? '/sunk' : ''}`, 'Theme surfaces', `Faint ink on surface-${name}${suffix}`, 'text', over(ink, strength.faint / 100, bg), bg)
    }
  }

  // ---- the list a dropdown opens (theme.scss): the system draws it apart from the page, from an option's own two colours, so every list is the
  // zone's ink on its base surface, whatever the dropdown itself stands on; an option that cannot be chosen keeps LIST_OFF_INK of the ink.
  {
    const base = rgbOf(surfaceAt(colors.theme, 0))
    add('list/option', 'Dropdown lists', 'An option in the list a dropdown opens (the ink on the base surface)', 'text', ink, base)
    add('list/option-off', 'Dropdown lists', 'An option that cannot be chosen (the ink at 55% in the base surface)', 'ui', over(ink, LIST_OFF_INK, base), base)
  }

  // ---- the Schedule console's role stripes and dots (UUI U5, schedule/roleSchedule.scss): each role's colour on a block (the base surface under the
  // middle recess, --ov-sink-2) and on the panel (the base surface), the role's hue mixed toward the zone's ink so it reads on any theme; the worst role.
  {
    const base = rgbOf(surfaceAt(colors.theme, 0))
    const sunk = over(BLACK, SINK_ALPHAS[2] * shadeK(look.mode), base)
    let worst = Infinity
    for (const h of Object.values(ROLE_HUES)) {
      const role = mixRgb(rgbOf({ h, s: ROLE_COLOR.s, l: ROLE_COLOR.l }), ROLE_COLOR.mix, ink)
      worst = Math.min(worst, ratioOfRgb(role, sunk), ratioOfRgb(role, base))
    }
    out.push({ id: 'schedule/role-stripe', group: 'Schedule', label: "A role's stripe or dot on its block (the recess) or on the panel, the worst role", kind: 'ui', ratio: worst })
  }

  // ---- the global Schedule (schedule/global/schedule.scss, roadmap GS6): the pledged hours are the ink stepped 9% into the base surface (emphasised by
  // the zone: darker by day, lighter by night), under a missed item's ink (a dashed outline, no fill) and under the stretch being dragged out (the
  // accent at 22% over them, the ink on it).
  {
    const base = rgbOf(surfaceAt(colors.theme, 0))
    const pledged = over(ink, PLEDGED_INK, base)
    add('schedule/pledged-ink', 'Schedule', 'Ink on the pledged hours (a missed item, the hours)', 'text', ink, pledged)
    add('schedule/drag-ink', 'Schedule', 'Ink on the stretch being dragged out (the accent at 22% over the pledged hours)', 'text', ink, over(rgbOf(colors.accent), 0.22, pledged))
    // A strong mark (--sg-mark, the ink at 80% in the base surface): a milestone's key on it, and the meter's ends on its track (a recess in the
    // tile's head, surface-raised-b).
    const mark = over(ink, MARK_INK, base)
    add('schedule/milestone-key', 'Schedule', "A milestone's key (the base surface) on its mark", 'text', base, mark)
    add('schedule/milestone-key-soft', 'Schedule', "A reached milestone's key (the base surface) on its softer mark", 'text', base, over(ink, MARK_SOFT_INK, base))
    const track = over(BLACK, SINK_ALPHAS[2] * shadeK(look.mode), rgbOf(surfaceAt(colors.theme, SURFACE_OFFSETS[6])))
    add('schedule/meter-end', 'Schedule', "The pledge meter's ends (the mark) on its track", 'ui', mark, track)
    // The timeline's fills that are stepped back into the surface (STEPPED_BACK), the worst item hue: the ink on the soft one, white on a loose card.
    let [softInk, looseWhite] = [Infinity, Infinity]
    for (let h = 0; h < 360; h += 5) {
      const fill = rgbOf(fillHsl(h, colors.accent))
      softInk = Math.min(softInk, ratioOfRgb(ink, mixRgb(fill, STEPPED_BACK.soft, base)))
      looseWhite = Math.min(looseWhite, ratioOfRgb(WHITE, mixRgb(fill, STEPPED_BACK.loose, base)))
    }
    out.push({ id: 'schedule/stepped-back', group: 'Schedule', label: "Ink on a fresh card or the head of a finished phase (the item's fill at 45% in the surface), the worst hue", kind: 'text', ratio: softInk })
    out.push({ id: 'schedule/loose-card', group: 'Schedule', label: "White on a loose card (the item's fill at 88% in the surface), the worst hue", kind: 'text', ratio: looseWhite })
    // The top bar's strip as Now and next (shell.scss .scheduleStrip--nn; GS10): the ink on surface-raised-b, and on it hovered (the ink at 6%).
    const strip = rgbOf(surfaceAt(colors.theme, SURFACE_OFFSETS[6]))
    add('schedule/now-next', 'Schedule', 'Now and next in the top bar (the ink on its raised ground, hovered)', 'text', ink, over(ink, 0.06, strip))
  }

  // ---- the Project outline's series card (ProjectOutline.tsx, .wrProjSeries): the series' colour at the theme's saturation (its quiet tier) and
  // lightness is the card's ground, under the ink, the ink at 90% (its number and counts) and its fields and buttons (recesses, --ov-sink-2, in it).
  // A series' colour is any hue, so each pair is the worst of them.
  {
    const sunkAlpha = SINK_ALPHAS[2] * shadeK(look.mode)
    let [onTint, mutedOnTint, onSunk] = [Infinity, Infinity, Infinity]
    for (let h = 0; h < 360; h += 5) {
      const tint = rgbOf(hsl(h, colors.theme.s * SAT_QUIET, colors.theme.l))
      const sunk = over(BLACK, sunkAlpha, tint)
      onTint = Math.min(onTint, ratioOfRgb(ink, tint))
      mutedOnTint = Math.min(mutedOnTint, ratioOfRgb(over(ink, 0.9, tint), tint))
      onSunk = Math.min(onSunk, ratioOfRgb(ink, sunk))
    }
    out.push({ id: 'proj-series/ink', group: 'Project outline', label: "Ink on a series card's tint, the worst series hue", kind: 'text', ratio: onTint })
    out.push({ id: 'proj-series/ink-90', group: 'Project outline', label: "The ink at 90% (number, counts) on a series card's tint, the worst series hue", kind: 'text', ratio: mutedOnTint })
    out.push({ id: 'proj-series/field', group: 'Project outline', label: "Ink in a field or button (a recess) on a series card's tint, the worst series hue", kind: 'text', ratio: onSunk })
  }

  // ---- text on the accent, alert and accent 2 fills (and their hover / dim shades)
  const onAccent = fillInk(colors.accent, hues.theme)
  // theme.scss clamps a fill's shades off black and white (lightnessBounds), as here.
  const shade = (c: HSL, step: number, dir: 1 | -1, s = c.s) => rgbOf(boundLightness(hsl(c.h, s, clamp(c.l + step * dir, 0, 100))))
  add('on-accent/accent', 'Fills', 'Text on the accent', 'text', rgbOf(onAccent.ink), rgbOf(colors.accent))
  add('on-accent/hover', 'Fills', 'Text on the accent, hovered', 'text', rgbOf(onAccent.ink), shade(colors.accent, 12, onAccent.dir))
  add('on-accent/dim', 'Fills', 'Text on the dimmed accent', 'text', rgbOf(onAccent.ink), shade(colors.accent, 14, onAccent.dir, colors.accent.s - 20))
  const onAlert = fillInk(colors.alert, hues.theme)
  add('on-alert/alert', 'Fills', 'Text on the alert', 'text', rgbOf(onAlert.ink), rgbOf(colors.alert))
  const onAccent2 = fillInk(colors.accent2, hues.theme)
  add('on-accent2/accent2', 'Fills', 'Text on accent 2', 'text', rgbOf(onAccent2.ink), rgbOf(colors.accent2))
  add('on-accent2/hover', 'Fills', 'Text on accent 2, hovered', 'text', rgbOf(onAccent2.ink), shade(colors.accent2, 12, onAccent2.dir))
  // The Writer's inline alert (.wrError, .wrPageError): the alert colour as the ground, the zone's on-alert ink for text and outline.
  add('alert-box', 'Fills', 'Alert message text on the alert', 'text', rgbOf(onAlert.ink), rgbOf(colors.alert))

  // ---- HUI's and AUI's rail and panel (the shell round, SH3: panelColors.ts, shell.scss .shellScope): accent 2's and accent 1's colour held
  // dark, with the white ink, muted and faint ink on every step of it, a label on its strongest wash, and the deep ink on its white controls
  for (const [name, accent] of [['AUI', colors.accent], ['HUI', colors.accent2]] as Array<[string, HSL]>) {
    for (const p of panelPairs(panelFill(accent))) out.push({ id: `panel-${name.toLowerCase()}/${p.id}`, group: 'Panels', label: `${name}: ${p.label}`, kind: p.kind, ratio: p.ratio })
  }

  // ---- the Writer's paper
  const grounds = paperGrounds(zone, hues)
  const inks = paperInks(zone, hues)
  // An input is a recess (--paper-field): measured over the sheet and over the deepest card.
  const pg: Array<[string, RGB]> = [
    ['paper', rgbOf(grounds.paper)], ['paper-soft', rgbOf(grounds.soft)], ['page', rgbOf(grounds.page)], ['field', grounds.field], ['field-deep', grounds.fieldDeep],
    ...grounds.frames.map((f, i): [string, RGB] => [`frame-${i + 1}`, rgbOf(f)]),
  ]
  const inkRgb = rgbOf(inks.ink)
  for (const [gname, ground] of pg) {
    const bg = ground
    for (const key of ['ink', 'ink2', 'label', 'muted', 'placeholder'] as const) {
      // A placeholder shows only in an input (the field), or on the sheet.
      if (key === 'placeholder' && !['field', 'field-deep', 'paper', 'paper-soft', 'page'].includes(gname)) continue
      add(`paper-${key}/${gname}`, 'Paper', `Paper ${key} on ${gname}`, 'text', rgbOf(inks[key]), bg)
    }
    // The page's own muted text (--wr-page-muted): the ink at 88%.
    add(`paper-ink-88/${gname}`, 'Paper', `Page muted text (ink at 88%) on ${gname}`, 'text', over(inkRgb, 0.88, bg), bg)
    // The number badge in the Draft level's chapter tile (frame-1): the ink on the recess (--ov-sink-2) the number sits in.
    if (gname === 'frame-1') add('paper-badge/frame-1', 'Paper', 'Number badge ink on its recess, on frame-1', 'text', inkRgb, over(BLACK, SINK_ALPHAS[2] * shadeK(look.mode), bg))
  }
  const accents = paperAccents(zone, hues)
  for (const [gname, ground] of pg.filter(([n]) => ['paper', 'paper-soft', 'page', 'field', 'frame-1'].includes(n))) {
    add(`paper-error/${gname}`, 'Paper', `Page error text on ${gname}`, 'text', rgbOf(accents.error), ground)
  }

  // The Draft's page (bookcase/draft/draft.scss): its words where they are selected or a plotpoint is held over them, and where a search found them.
  const onPage = [['selected', 'accent', 30], ['found', 'accent', 26], ['noted', 'accent', 16], ['flagged', 'alert', 14], ['placeholder', 'accent', 12]] as const
  for (const [name, colour, share] of onPage) add(`paper-ink/${name}`, 'Paper', `Page text, ${name}: the ${colour} at ${share}% over the paper`, 'text', inkRgb, over(rgbOf(colors[colour]), share / 100, rgbOf(grounds.paper)))

  // ---- reaction bars (icons, 3:1): the like heart on its three fills, the dislike heart on the alert's three
  const react = reactLightness(zone, hues)
  for (const s of LIKE_BAR_SATURATIONS) add(`like/${s}`, 'Reactions', `Like heart on its fill (S ${s})`, 'ui', rgbOf(accents.like), rgbOf(hsl(hues.accent, s, react)))
  for (const s of DISLIKE_BAR_SATURATIONS) add(`dislike/${s}`, 'Reactions', `Dislike heart on its fill (S ${s})`, 'ui', rgbOf(accents.dislike), rgbOf(hsl(hues.alert, s, react)))

  // ---- a hovered or pressed surface: the ink lifts the surface by 8, 14 or 22% (--ov-lift-1..3), the deepest of which is measured
  const lifted = (surface: RGB) => over(ink, LIFT_ALPHA, surface)
  for (const [name, offset] of [['base', 0], ['deep', SURFACE_OFFSETS[2]]] as Array<[string, number]>) {
    const bg = lifted(rgbOf(surfaceAt(colors.theme, offset)))
    add(`ink/lift/${name}`, 'Hover and pressed', `Ink on surface-${name} lifted 22%`, 'text', ink, bg)
    add(`ink-muted/lift/${name}`, 'Hover and pressed', `Muted ink on surface-${name} lifted 22%`, 'text', over(ink, strength.muted / 100, bg), bg)
  }

  // ---- the Preview page's day and night tones (theme.scss --page-day, --page-night), themed like the paper of those zones
  for (const tone of ['day', 'night'] as const) {
    const t = pageTone(tone, hues.theme, hues.accent)
    add(`page-${tone}-ink`, 'Preview page', `Preview page text, ${tone} tone`, 'text', rgbOf(t.ink), rgbOf(t.page))
    add(`page-${tone}-muted`, 'Preview page', `Preview page quiet text, ${tone} tone`, 'text', rgbOf(t.muted), rgbOf(t.page))
    for (const [name, colour, share] of onPage) if (name !== 'selected') add(`page-${tone}-ink/${name}`, 'Preview page', `Preview page text, ${name}, ${tone} tone`, 'text', rgbOf(t.ink), over(rgbOf(colors[colour]), share / 100, rgbOf(t.page)))
    for (const [name, highlight] of [['hovered', t.hover], ['selected', t.selected]] as const) {
      add(`page-${tone}-ink/${name}`, 'Preview page', `Preview page text on a ${name} sentence, ${tone} tone`, 'text', rgbOf(t.ink), rgbOf(highlight))
      add(`page-${tone}-muted/${name}`, 'Preview page', `Preview page quiet text on a ${name} sentence, ${tone} tone`, 'text', rgbOf(t.muted), rgbOf(highlight))
    }
  }

  // ---- the admin Inbox's tones (App.scss .inboxSection): yes is accent 2, no the alert, mid the ink at 34% over sidebar-2. Their ink
  // on them as a fill is the 'Fills' pairs (and the neutral tone's here); as a mark (a face, a vote's glyph, a check mark: icons, 3:1) each tone is fitted
  // (toneMarks) to read on the sidebar's two surfaces and under a field's recess.
  const sidebars: Array<[string, RGB]> = [
    ['sidebar-1', rgbOf(surfaceAt(colors.theme, SIDEBAR_SHADE_1[look.mode]))],
    ['sidebar-2', rgbOf(surfaceAt(colors.theme, SURFACE_OFFSETS[4]))],
  ]
  add('tone-mid-ink', 'Inbox tones', 'Ink on the neutral tone', 'text', ink, over(ink, 0.34, sidebars[1][1]))
  const marks = toneMarks(zone, colors.theme, colors.accent2, colors.alert)
  for (const [gname, ground] of sidebars) {
    for (const [suffix, bg] of [['', ground], [' under a recess', over(BLACK, sinkDeepest, ground)]] as Array<[string, RGB]>) {
      for (const tone of ['yes', 'no', 'mid'] as const) {
        add(`tone-${tone}-mark/${gname}${suffix ? '/sunk' : ''}`, 'Inbox tones', `${tone} tone as a mark on ${gname}${suffix}`, 'ui', rgbOf(marks[tone]), bg)
      }
    }
  }

  // ---- the plot editor's colours: a category is the theme's colour at its hue (the ink on it; its row in the plot contents is the level fill of its hue,
  // white on it), a subcategory's or cluster's surface the level fill of its hue (white on it, as on any level); each worst over every hue a plot node can carry,
  // and the fills also at the app theme's own hue. Each at its saturation tier: a category the quietest, a subcategory the middle one, a cluster the loudest.
  let worstCategory = Infinity
  let worstAnswerKind = Infinity
  let worstValueSubtle = Infinity
  let worstCategoryFill = ratioOfRgb(WHITE, rgbOf(fillHsl(hues.theme, colors.accent, SAT_QUIET)))
  let worstSubcategory = ratioOfRgb(WHITE, rgbOf(fillHsl(hues.theme, colors.accent, SAT_MIDDLE)))
  let worstCluster = ratioOfRgb(WHITE, rgbOf(fillHsl(hues.theme, colors.accent, SAT_LOUD)))
  // A keyword chip in a row of the contents (on the sink overlay, its text the row's ink a little fainter): on a plotline row (the ink on its category's colour, and the row as hovered or open,
  // 15% towards the away colour: white under dark text, black under light) and on the category, subcategory and cluster rows (white on their fills).
  const chipRatio = (rowInk: RGB, rowBg: RGB) => {
    const chip = over(BLACK, SINK_ALPHAS[1] * shadeK(look.mode), rowBg)
    return ratioOfRgb(over(rowInk, NAV_CHIP_INK_ALPHA, chip), chip)
  }
  const chipOnLine = (h: number | string) => {
    const bg = rgbOf(hsl(h as number, colors.theme.s * SAT_QUIET, colors.theme.l))
    return Math.min(chipRatio(ink, bg), chipRatio(ink, over(look.mode === 'light' ? WHITE : BLACK, 0.15, bg)))
  }
  const chipOnFills = (h: number) => Math.min(...[SAT_QUIET, SAT_MIDDLE, SAT_LOUD].map(tier => chipRatio(WHITE, rgbOf(fillHsl(h, colors.accent, tier)))))
  // A keyword chip on a folded parent chip of the Plot editor: the chip's own ink (the tile ink on a category, white on a subcategory's or cluster's fill) on a 10% tint of that ink over its fill.
  const parentChip = (fg: RGB, bg: RGB) => ratioOfRgb(fg, over(fg, 0.10, bg))
  const parentChipAt = (h: number) => Math.min(
    parentChip(ink, rgbOf(hsl(h, colors.theme.s * SAT_QUIET, colors.theme.l))),
    ...[SAT_MIDDLE, SAT_LOUD].map(tier => parentChip(WHITE, rgbOf(fillHsl(h, colors.accent, tier)))),
  )
  // A link chip is the keyword chip of its place recoloured: the W3C "color" blend of the linked node's hue at the category's quiet saturation (whatever its
  // kind) over the chip keeps the chip's luminosity and takes that hue. Worst over every linked hue.
  const linkChip = (fg: RGB, chip: RGB) => Math.min(...Array.from({ length: 24 }, (_, k) => k * 15).map(lh => ratioOfRgb(fg, colorBlend(rgbOf(hsl(lh, colors.theme.s * SAT_QUIET, colors.theme.l)), chip))))
  const linkOnLine = (h: number) => {
    const bg = rgbOf(hsl(h, colors.theme.s * SAT_QUIET, colors.theme.l))
    const chip = over(BLACK, SINK_ALPHAS[1] * shadeK(look.mode), bg)
    return linkChip(over(ink, NAV_CHIP_INK_ALPHA, chip), chip)
  }
  const linkOnParent = (h: number) => {
    const quiet = rgbOf(hsl(h, colors.theme.s * SAT_QUIET, colors.theme.l))
    return Math.min(linkChip(ink, over(ink, 0.10, quiet)), ...[SAT_MIDDLE, SAT_LOUD].map(tier => { const f = rgbOf(fillHsl(h, colors.accent, tier)); return linkChip(WHITE, over(WHITE, 0.10, f)) }))
  }
  // In an editor's Keywords field (`.wrChip`, the deeper sink): the ink on a category's or plotline's card, white on a subcategory's or cluster's fill.
  const linkOnField = (h: number) => {
    const sink = SINK_ALPHAS[2] * shadeK(look.mode)
    const quiet = rgbOf(hsl(h, colors.theme.s * SAT_QUIET, colors.theme.l))
    return Math.min(linkChip(ink, over(BLACK, sink, quiet)), ...[SAT_MIDDLE, SAT_LOUD].map(tier => linkChip(WHITE, over(BLACK, sink, rgbOf(fillHsl(h, colors.accent, tier))))))
  }
  let worstLinkLine = Infinity
  let worstLinkParent = Infinity
  let worstLinkField = Infinity
  for (let h = 0; h < 360; h += 30) {
    worstLinkLine = Math.min(worstLinkLine, linkOnLine(h))
    worstLinkParent = Math.min(worstLinkParent, linkOnParent(h))
    worstLinkField = Math.min(worstLinkField, linkOnField(h))
  }
  let worstParentChip = parentChipAt(hues.theme)
  let worstChipLine = chipOnLine(hues.theme)
  let worstChipFill = chipOnFills(hues.theme)
  for (let h = 0; h < 360; h += 5) {
    worstChipLine = Math.min(worstChipLine, chipOnLine(h))
    worstChipFill = Math.min(worstChipFill, chipOnFills(h))
    worstParentChip = Math.min(worstParentChip, parentChipAt(h))
    worstCategory = Math.min(worstCategory, ratioOfRgb(ink, rgbOf(hsl(h, colors.theme.s * SAT_QUIET, colors.theme.l))))
    // The card of an answer inherited from a category (a recess of black at 16%) in the node's field group (another, black on black) on the category's colour.
    const group = over(BLACK, SINK_ALPHAS[1] * shadeK(look.mode), rgbOf(hsl(h, colors.theme.s * SAT_QUIET, colors.theme.l)))
    const card = over(BLACK, SINK_ALPHAS[1] * shadeK(look.mode), group)
    worstAnswerKind = Math.min(worstAnswerKind, ratioOfRgb(over(ink, ANSWER_KIND_ALPHA, card), card))
    // A value's card and a plotpoint's tile lie on the category's colour (a Compare tile under the pointer keeps it and gains a ring).
    const quiet = rgbOf(hsl(h, colors.theme.s * SAT_QUIET, colors.theme.l))
    worstValueSubtle = Math.min(worstValueSubtle, ratioOfRgb(over(ink, PLOT_SUBTLE_ALPHA, quiet), quiet))
    worstCategoryFill = Math.min(worstCategoryFill, ratioOfRgb(WHITE, rgbOf(fillHsl(h, colors.accent, SAT_QUIET))))
    worstSubcategory = Math.min(worstSubcategory, ratioOfRgb(WHITE, rgbOf(fillHsl(h, colors.accent, SAT_MIDDLE))))
    worstCluster = Math.min(worstCluster, ratioOfRgb(WHITE, rgbOf(fillHsl(h, colors.accent, SAT_LOUD))))
  }
  out.push({ id: 'plot-category', group: 'Plot colours', label: 'Ink on a plot category, the worst hue', kind: 'text', ratio: worstCategory })
  out.push({ id: 'plot-category-fill', group: 'Plot colours', label: 'White on a plot category row in the contents, the worst hue', kind: 'text', ratio: worstCategoryFill })
  out.push({ id: 'plot-value-subtle', group: 'Plot colours', label: 'The place, fieldset and field heading a value card or a plotpoint tile, the worst hue', kind: 'text', ratio: worstValueSubtle })
  out.push({ id: 'plot-answer-kind', group: 'Plot colours', label: 'The faint kind label on the card of an inherited answer, the worst hue', kind: 'text', ratio: worstAnswerKind })
  out.push({ id: 'plot-subcategory', group: 'Plot colours', label: 'White on a plot subcategory, the worst hue', kind: 'text', ratio: worstSubcategory })
  // A cluster's surface is the same fill at the loudest tier, over the same hues (within 30 degrees of its subcategory's).
  out.push({ id: 'plot-cluster', group: 'Plot colours', label: 'White on a plot cluster, the worst hue', kind: 'text', ratio: worstCluster })
  out.push({ id: 'plot-nav-chip-line', group: 'Plot colours', label: 'A keyword chip on a plotline row of the contents (also hovered), the worst hue', kind: 'text', ratio: worstChipLine })
  out.push({ id: 'plot-parent-chip', group: 'Plot colours', label: 'A keyword chip on a folded parent chip of the Plot editor, the worst hue', kind: 'text', ratio: worstParentChip })
  out.push({ id: 'plot-nav-chip-fill', group: 'Plot colours', label: 'A keyword chip on a category, subcategory or cluster row, the worst hue', kind: 'text', ratio: worstChipFill })
  out.push({ id: 'plot-link-chip-line', group: 'Plot colours', label: 'A link chip on a plotline row of the contents, the worst row and linked hue', kind: 'text', ratio: worstLinkLine })
  out.push({ id: 'plot-link-chip-field', group: 'Plot colours', label: 'A link chip in the Keywords field of a plot editor, the worst card and linked hue', kind: 'text', ratio: worstLinkField })
  out.push({ id: 'plot-link-chip-parent', group: 'Plot colours', label: 'A link chip on a parent chip or a child row of the Plot editor, the worst card and linked hue', kind: 'text', ratio: worstLinkParent })

  // ---- Theme settings: the timeline's icon on its segment (the zone's accent hue at 50% lightness, as ThemeSettingsPanel draws it)
  const segment = hsl(colors.accent.h, colors.accent.s, 50)
  add('timeline-icon', 'Theme panel', 'Timeline icon on its zone segment', 'ui', rgbOf(readableInk(segment)), rgbOf(segment))

  // ---- Theme settings: the number of uses inside a hue's swatch (the swatch is the hue at this zone's accent saturation and lightness;
  // the ink is whichever of the zone's two reads better on it, as for the accent fills)
  const hueSwatch = hsl(colors.accent.h, colors.accent.s, colors.accent.l)
  add('hue-swatch-count', 'Theme panel', 'Uses counted inside a hue swatch', 'text', rgbOf(fillInk(hueSwatch, hues.theme).ink), rgbOf(hueSwatch))

  // ---- the header's sky toggle (and the zone cards in Theme settings): the time and date, against the worst colour of the sky behind
  const worstOn = (look: ReturnType<typeof skyLook>, text: string) => {
    const [h, s, l] = text.slice(4, -1).split(',').map(part => parseFloat(part))
    return Math.min(...look.backgrounds.map(bg => ratioOfRgb(rgbOf(hsl(h, s, l)), bg)))
  }
  const sky = skyLook(zone, palette)
  out.push({ id: 'sky-text', group: 'Sky toggle', label: 'Time and date on the sky', kind: 'text', ratio: worstOn(sky, sky.text) })
  out.push({ id: 'sky-text-locked', group: 'Sky toggle', label: 'Time and date on the sky, locked', kind: 'text', ratio: worstOn(sky, sky.textLocked) })
  // A zone card that is turned off: its sky made of the theme hue alone, at a share of the saturation.
  const offPalette: ZonePalette = { theme: { h: hues.theme }, accent: { h: hues.theme }, alert: { h: hues.theme }, accent2: { h: hues.theme } }
  const off = skyLook(zone, offPalette, OFF_SKY_SATURATION)
  out.push({ id: 'sky-text-off', group: 'Sky toggle', label: 'Name and time on the sky of a time of day that is off', kind: 'text', ratio: worstOn(off, off.text) })
  return out
}

// ---------------------------------------------------------------- the pairs that depend on a level's colour

// One level's panel: the text on its fill and on the shades nested inside it, in a zone, for a hue.
// A level's colours come in three saturation tiers (a series quiet, a book middle, the rest loud), so each pair is the worst of the three.
export function levelRatios(zone: ZoneKey, hue: number): Pair[] {
  const look = ZONE_LOOKS[zone]
  const accent = { s: look.accentS, l: look.accentL }
  const worst = new Map<string, Pair>()
  const keep = (p: Pair) => { const seen = worst.get(p.id); if (!seen || p.ratio < seen.ratio) worst.set(p.id, p) }
  for (const k of SAT_TIERS) {
    const fill = fillHsl(hue, accent, k)
    for (const p of levelPairs(fill)) keep({ id: p.id, group: 'Level panels', label: p.label, kind: 'text', ratio: p.ratio })
    // The 7px accent stripe on a card's edge (an arc, a chapter, a book), against the lightest ground it sits on (the level's page, fill-1).
    const stripe = rgbOf(stripeHsl(hue, accent, k))
    // The Schedule console sits on the level: a facet's colour (any hue the user picks) on the console's tile (fill-3), and white on a shift's block, which is that colour mixed into the card behind it (fill-4).
    const [tile, card] = [mixRgb(rgbOf(fill), 70, BLACK), mixRgb(rgbOf(fill), 60, BLACK)]
    let line = Infinity
    let block = Infinity
    for (let h = 0; h < 360; h += FACET_HUE_STEP) {
      const f = rgbOf({ h, s: FACET_COLOR.s, l: FACET_COLOR.l })
      line = Math.min(line, ratioOfRgb(f, tile))
      for (const share of Object.values(BLOCK_MIX)) block = Math.min(block, ratioOfRgb(WHITE, over(f, share, card)))
    }
    let calLow = Infinity
    for (let h = 0; h < 360; h += FACET_HUE_STEP) {
      const hue = oklchHueOf(rgbOf({ h, s: CAL_STEPS.source.s, l: CAL_STEPS.source.l }))
      calLow = Math.min(calLow, ratioOfRgb(oklchToRgb(CAL_STEPS.lightness[0], CAL_STEPS.chroma, hue), tile))
    }
    keep({ id: 'schedule/cal-low', group: 'Schedule', label: "The lowest shade of an activity-grid day (the accent hue in OKLCH) on the console's tile, the worst hue", kind: 'ui', ratio: calLow })
    keep({ id: 'schedule/facet-line', group: 'Schedule', label: "A facet's line, dot, icon or bar on the console's tile, the worst facet hue", kind: 'ui', ratio: line })
    keep({ id: 'schedule/block', group: 'Schedule', label: "White on a shift's block (the facet colour mixed into the card), the worst facet hue and state", kind: 'text', ratio: block })
    keep({ id: 'level/stripe', group: 'Level panels', label: 'Card stripe (the accent colour, lifted) on the level page', kind: 'ui', ratio: ratioOfRgb(stripe, mixRgb(rgbOf(fill), 90, BLACK)) })
  }
  // The Writer as a bookcase (bookcase.scss): inside a shelf, the focus ring is the user's accent and what wants looking at is the alert colour, each lifted
  // toward white so it reads on every step of the shelf's fill, whatever hues the user has picked (the worst of them).
  for (const k of SAT_TIERS) {
    const fill = rgbOf(fillHsl(hue, accent, k))
    const grounds = [90, 80, 70, 60].map(share => mixRgb(fill, share, BLACK))
    let ring = Infinity
    let hot = Infinity
    let hotText = Infinity
    let onHot = Infinity
    for (let h = 0; h < 360; h += HUE_STEP) {
      const colors = resolvePalette({ theme: { h: DEFAULT_HUES.theme }, accent: { h }, alert: { h }, accent2: { h } }, zone)
      const [accentRgb, alertRgb] = [rgbOf(colors.accent), rgbOf(colors.alert)]
      for (const bg of grounds) {
        ring = Math.min(ring, ratioOfRgb(mixRgb(accentRgb, LIFTED.mark, WHITE), bg))
        hot = Math.min(hot, ratioOfRgb(mixRgb(alertRgb, LIFTED.mark, WHITE), bg))
        hotText = Math.min(hotText, ratioOfRgb(mixRgb(alertRgb, LIFTED.text, WHITE), bg))
      }
      onHot = Math.min(onHot, ratioOfRgb(mixRgb(alertRgb, LIFTED.ink, BLACK), mixRgb(alertRgb, LIFTED.mark, WHITE)))
    }
    keep({ id: 'bookcase/ring', group: 'Bookcase', label: 'The focus ring and drop gap (the accent, lifted) on a shelf, the worst accent hue', kind: 'ui', ratio: ring })
    keep({ id: 'bookcase/hot', group: 'Bookcase', label: 'A mark in the alert colour, lifted, on a shelf, the worst alert hue', kind: 'ui', ratio: hot })
    keep({ id: 'bookcase/hot-text', group: 'Bookcase', label: 'Text in the alert colour, lifted further, on a shelf, the worst alert hue', kind: 'text', ratio: hotText })
    keep({ id: 'bookcase/on-hot', group: 'Bookcase', label: 'The dark ink on a button in the lifted alert colour, the worst alert hue', kind: 'text', ratio: onHot })
  }
  // The global Schedule's banner (schedule/global/schedule.scss, .sgBn*): a card is a phase's colour (the level fill of its hue) at 50% in the base
  // surface; a task on it still to do is that colour at 45% in the ink (emphasised: darker by day, lighter by night). A task done steps back toward the
  // surface; it says so in the card's own words too.
  {
    const colors = resolvePalette({ theme: { h: DEFAULT_HUES.theme }, accent: { h: DEFAULT_HUES.accent }, alert: { h: DEFAULT_HUES.alert }, accent2: { h: DEFAULT_HUES.accent } }, zone)
    const ink = rgbOf(zoneInk(look.mode, DEFAULT_HUES.theme))
    const base = rgbOf(surfaceAt(colors.theme, 0))
    for (const k of SAT_TIERS) {
      const fill = rgbOf(fillHsl(hue, accent, k))
      const card = mixRgb(fill, BANNER_MIX.card, base)
      keep({ id: 'schedule/banner-todo', group: 'Schedule', label: "A task still to do (the phase's colour in the ink) on its card in the timeline's banner", kind: 'ui', ratio: ratioOfRgb(mixRgb(fill, BANNER_MIX.todo, ink), card) })
    }
  }
  // The degree chip of a colour slider: white on the slider's colour for the hue, deepened as far as the white needs (bookColors.chipLight).
  const chip = hsl(hue, look.themeS, chipLight(hue, look.themeS, sliderLight(zone, look.themeL)))
  worst.set('hue-chip', { id: 'hue-chip', group: 'Hue slider', label: "White on the degree chip (the slider's colour for the hue, deepened as far as white needs)", kind: 'text', ratio: ratioOfRgb(WHITE, rgbOf(chip)) })
  return [...worst.values()]
}

// ---------------------------------------------------------------- the whole audit

export const ZONES: ZoneKey[] = ['dawn', 'day', 'dusk', 'night']

export interface AuditRow extends Pair { zone: ZoneKey; min: number; pass: boolean; worst: number; worstAt?: string }

const HUE_STEP = 30
const LEVEL_HUE_STEP = 5
const FACET_HUE_STEP = 5
// How much of the accent or the alert colour is left when it is lifted toward white on a shelf (bookcase.scss --bk-ring and --bk-hot, --bk-hot-text), and in the
// ink on it (--bk-on-hot).
const LIFTED = { mark: 35, text: 20, ink: 25 }

// Every documented pair in every zone: its ratio at the default hues, and its worst ratio across hues (every palette hue on a
// 30-degree grid; every level hue in 5-degree steps), since a user may choose any hue.
export function audit(): AuditRow[] {
  const rows: AuditRow[] = []
  for (const zone of ZONES) {
    const base = new Map(paletteRatios(zone).map(p => [p.id, p]))
    const worst = new Map<string, { ratio: number; at: string }>()
    for (let t = 0; t < 360; t += HUE_STEP) {
      for (let a = 0; a < 360; a += HUE_STEP) {
        for (let al = 0; al < 360; al += HUE_STEP) {
          for (const p of paletteRatios(zone, { theme: t, accent: a, alert: al })) {
            const w = worst.get(p.id)
            if (!w || p.ratio < w.ratio) worst.set(p.id, { ratio: p.ratio, at: `theme ${t}, accent ${a}, alert ${al}` })
          }
        }
      }
    }
    for (const [id, p] of base) {
      const w = worst.get(id)!
      const min = MIN_RATIO[p.kind]
      rows.push({ ...p, zone, min, pass: w.ratio >= min, worst: w.ratio, worstAt: w.at })
    }
    const levelBase = new Map(levelRatios(zone, DEFAULT_HUES.accent).map(p => [p.id, p]))
    const levelWorst = new Map<string, { ratio: number; at: string }>()
    for (let h = 0; h < 360; h += LEVEL_HUE_STEP) {
      for (const p of levelRatios(zone, h)) {
        const w = levelWorst.get(p.id)
        if (!w || p.ratio < w.ratio) levelWorst.set(p.id, { ratio: p.ratio, at: `hue ${h}` })
      }
    }
    for (const [id, p] of levelBase) {
      const w = levelWorst.get(id)!
      const min = MIN_RATIO[p.kind]
      rows.push({ ...p, zone, min, pass: w.ratio >= min, worst: w.ratio, worstAt: w.at })
    }
  }
  return rows
}

export { TEXT_TARGET, fillCap }

// The W3C compositing "color" blend (Compositing and Blending Level 1, non-separable modes): the source's hue and saturation with the backdrop's
// luminosity. Channels 0..1, as everywhere in the audit.
export function colorBlend(src: RGB, backdrop: RGB): RGB {
  const lum = ([r, g, b]: number[]) => 0.3 * r + 0.59 * g + 0.11 * b
  const clip = (c: number[]) => {
    const l = lum(c), lo = Math.min(...c), hi = Math.max(...c)
    let out = c
    if (lo < 0) out = out.map(v => l + ((v - l) * l) / (l - lo))
    if (hi > 1) out = out.map(v => l + ((v - l) * (1 - l)) / (hi - l))
    return out
  }
  const d = lum(backdrop) - lum(src)
  return clip(src.map(v => v + d)).map(v => Math.min(1, Math.max(0, v))) as RGB
}
