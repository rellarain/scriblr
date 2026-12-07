import type { HSL } from './contrast'
import { fillDirection, fillInk, INK_STRENGTH, PAPER_LOOKS, SIDEBAR_SHADE_1, ZONE_LOOKS, pageTone, paperAccents, paperInks, paperLightness, reactLightness, resolvePalette, toneMarks, zoneInk } from './zoneLooks'
import { lightnessBounds } from './readable'
import { fillCap } from './bookColors'
import { panelDeepCss, panelFill, panelLight } from './panelColors'
import type { Role, ZoneKey, ZonePalette } from './types'

// Turns a zone's hues into the CSS custom properties the app is styled with.
// Saturation comes from the zone's fixed look (zoneLooks.ts) and lightness starts there too, moved only
// where a hue needs it for its text to read (WCAG 4.5:1; resolvePalette, readable.ts). The
// theme has ONE ink (white on a dark zone, near-black on a light one); the text
// on each accent, alert and accent 2 fill is chosen for that fill (fillInk).
// contrastAudit.ts checks every documented pair, for every hue.

const hsl = (c: HSL) => `hsl(${c.h}, ${c.s}%, ${c.l}%)`

export type ThemeVars = Record<string, string>

export function deriveTokens(pal: ZonePalette, role: Role, zone: ZoneKey): ThemeVars {
  const look = ZONE_LOOKS[zone]
  const paper = PAPER_LOOKS[look.mode]
  const colors = resolvePalette(pal, zone)
  const ink = zoneInk(look.mode, pal.theme.h)
  // Accent 2 is everyone's (the shell round, SH3: HUI wears it); it was the admin accent, which others saw as the plain accent.
  const accent2 = colors.accent2
  const dir = fillDirection(look.mode)
  const onAccent = fillInk(colors.accent, pal.theme.h)
  const onAlert = fillInk(colors.alert, pal.theme.h)
  const onAccent2 = fillInk(colors.accent2, pal.theme.h)
  // HUI's and AUI's panels (panelColors.ts): accent 2's and accent 1's colour held dark for white text, and the deep step on their white controls.
  const panel1 = panelFill(colors.accent)
  const panel2 = panelFill(accent2)
  const accents = paperAccents(zone, { theme: pal.theme.h, accent: pal.accent.h, alert: pal.alert.h })
  const tones = toneMarks(zone, colors.theme, accent2, colors.alert)
  const away = (d: 1 | -1) => (d > 0 ? 'hsl(0, 0%, 100%)' : 'hsl(0, 0%, 0%)')
  const paperHues = { theme: pal.theme.h, accent: pal.accent.h, alert: pal.alert.h }
  const paperInk = paperInks(zone, paperHues)
  // How dark and how light each colour may be drawn (readable.ts): theme.scss clamps the surfaces and the fills' hover and dim shades to these,
  // so none is black or white.
  const bounds = (name: string, c: HSL): ThemeVars => {
    const b = lightnessBounds(c.h, c.s)
    return { [`--${name}-l-min`]: `${b.min}%`, [`--${name}-l-max`]: `${b.max}%` }
  }
  // A panel's own bounds, and its light control (what is the accent elsewhere: panelColors.ts panelLight) with its bounds.
  const panelBounds = (key: string, fill: HSL): ThemeVars => {
    const light = panelLight(fill)
    return { ...bounds(`pnl-${key}`, fill), [`--pnl-${key}-light-s`]: `${light.s}%`, [`--pnl-${key}-light-l`]: `${light.l}%`, ...bounds(`pnl-${key}-light`, light) }
  }

  return {
    ...bounds('color-theme', colors.theme),
    ...bounds('color-accent', colors.accent),
    ...bounds('color-accent-dim', { ...colors.accent, s: Math.max(0, colors.accent.s - 20) }),
    ...bounds('color-accent2', accent2),
    '--color-theme-h': String(colors.theme.h),
    '--color-theme-s': `${colors.theme.s}%`,
    '--color-theme-l': `${colors.theme.l}%`,
    // The lightest a level fill drawn in the theme's own hue may be (a hue given as var(--color-theme-h): fillColorCss).
    '--theme-fill-cap': `${fillCap(pal.theme.h)}%`,
    '--color-accent-h': String(colors.accent.h),
    '--color-accent-s': `${colors.accent.s}%`,
    '--color-accent-l': `${colors.accent.l}%`,
    '--color-alert-h': String(colors.alert.h),
    '--color-alert-s': `${colors.alert.s}%`,
    '--color-alert-l': `${colors.alert.l}%`,
    '--color-accent2-h': String(accent2.h),
    '--color-accent2-s': `${accent2.s}%`,
    '--color-accent2-l': `${accent2.l}%`,
    // AUI's panel (accent 1) and HUI's (accent 2): shell.scss points a panel's theme tokens at these.
    '--pnl-a1-h': String(panel1.h),
    '--pnl-a1-s': `${panel1.s}%`,
    '--pnl-a1-l': `${panel1.l}%`,
    '--pnl-a1-deep': panelDeepCss(panel1),
    ...panelBounds('a1', panel1),
    '--pnl-a2-h': String(panel2.h),
    '--pnl-a2-s': `${panel2.s}%`,
    '--pnl-a2-l': `${panel2.l}%`,
    '--pnl-a2-deep': panelDeepCss(panel2),
    ...panelBounds('a2', panel2),
    '--ink': hsl(ink),
    '--ink-muted-a': `${INK_STRENGTH[look.mode].muted}%`,
    '--ink-faint-a': `${INK_STRENGTH[look.mode].faint}%`,
    '--on-accent': hsl(onAccent.ink),
    // The same ink, for what sits on the accent inside a level (which sets --on-accent to white for the level's own fill).
    '--zone-on-accent': hsl(onAccent.ink),
    // The user's own accent colour and the ink on it, which a level keeps (bookScopeVars drops them from its re-derived tokens, so inside a level
    // --accent is the level's colour and these stay the user's): the active tab's fill.
    '--user-accent': `hsl(${colors.accent.h}, ${colors.accent.s}%, ${colors.accent.l}%)`,
    '--user-on-accent': hsl(onAccent.ink),
    '--on-alert': hsl(onAlert.ink),
    '--on-accent2': hsl(onAccent2.ink),
    // Which way each fill's hover / dim shades step (away from its text), and the
    // colour of a wash that lifts it away (white under dark text, black under light).
    '--accent-dir': String(onAccent.dir),
    '--alert-dir': String(onAlert.dir),
    '--accent2-dir': String(onAccent2.dir),
    '--accent-away': away(onAccent.dir),
    '--alert-away': away(onAlert.dir),
    '--accent2-away': away(onAccent2.dir),
    // The same for the theme's own surfaces (and text coloured like a fill, on them).
    '--fill-dir': String(dir),
    '--away': away(dir),
    // Black recess overlays soften on light themes.
    '--shade-k': look.mode === 'dark' ? '1' : '0.55',
    // The sidebar divider's (and AUI's) own surface -- see SIDEBAR_SHADE_1.
    '--sidebar-shade-1': String(SIDEBAR_SHADE_1[look.mode]),
    // The Writer's page.
    '--paper-l': `${paperLightness(zone, paperHues)}%`,
    '--paper-dir': String(paper.dir),
    '--paper-ink-l': `${paperInk.ink.l}%`,
    '--paper-ink2-l': `${paperInk.ink2.l}%`,
    '--paper-label-l': `${paperInk.label.l}%`,
    '--paper-muted-l': `${paperInk.muted.l}%`,
    '--paper-placeholder-l': `${paperInk.placeholder.l}%`,
    '--paper-react-l': `${reactLightness(zone, paperHues)}%`,
    // The nested cards' steps from the page (frame 1..5), the page's error text and the two hearts, each fitted to read.
    '--paper-pg': `${paper.page}%`,
    '--paper-f1': `${paper.frames[0]}%`,
    '--paper-f2': `${paper.frames[1]}%`,
    '--paper-f3': `${paper.frames[2]}%`,
    '--paper-f4': `${paper.frames[3]}%`,
    '--paper-f5': `${paper.frames[4]}%`,
    '--paper-error': hsl(accents.error),
    '--paper-like': hsl(accents.like),
    '--paper-dislike': hsl(accents.dislike),
    // The Inbox's tones as marks (a glyph, a count, a line of text) on the sidebar's surfaces, each fitted to read there.
    '--tone-yes-mark': hsl(tones.yes),
    '--tone-no-mark': hsl(tones.no),
    '--tone-mid-mark': hsl(tones.mid),
    // The Preview page's day and night tones (writer.scss .wrPage--day, .wrPage--night), themed.
    ...pageTokens('day', pal),
    ...pageTokens('night', pal),
  }
}

function pageTokens(tone: 'day' | 'night', pal: ZonePalette): ThemeVars {
  const t = pageTone(tone, pal.theme.h, pal.accent.h)
  return {
    [`--page-${tone}`]: hsl(t.page),
    [`--page-${tone}-ink`]: hsl(t.ink),
    [`--page-${tone}-line`]: hsl(t.line),
    [`--page-${tone}-muted`]: hsl(t.muted),
    [`--page-${tone}-highlight`]: hsl(t.hover),
    [`--page-${tone}-highlight-selected`]: hsl(t.selected),
  }
}
