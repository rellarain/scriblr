// The character creator's small geometry and colour helpers: numbers, a smooth closed outline through points (with corners), and the one shadow tone of a colour.
// The outline and the shade were the portrait builder's (taken out in C3c), so the starter set drawn from it looks the same.

export type Pt = [number, number]
// A point of an outline in the figure's units; a third value 1 makes it a corner.
export type OutlinePoint = [number, number] | [number, number, 1]

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const r = (n: number) => Math.round(n * 100) / 100
const pt = (p: readonly number[]) => `${r(p[0])} ${r(p[1])}`

// A smooth closed outline through the points (Catmull-Rom as cubic Beziers); a corner point keeps its sharp turn.
export function outline(pts: OutlinePoint[]): string {
  const n = pts.length
  if (n < 2) return ''
  let d = `M${pt(pts[0])}`
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n]
    const c1 = p1[2] ? p1 : [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = p2[2] ? p2 : [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += `C${pt(c1)} ${pt(c2)} ${pt(p2)}`
  }
  return `${d}Z`
}

// The same outline as close points along it (`per` to each stretch between two of its points): for cutting a shape, which a curve cannot be.
export function outlinePoints(pts: OutlinePoint[], per = 6): Pt[] {
  const n = pts.length
  const out: Pt[] = []
  if (n < 2) return out
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n]
    const c1 = p1[2] ? p1 : [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = p2[2] ? p2 : [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    for (let j = 0; j < per; j += 1) {
      const t = j / per, s = 1 - t
      out.push([s * s * s * p1[0] + 3 * s * s * t * c1[0] + 3 * s * t * t * c2[0] + t * t * t * p2[0], s * s * s * p1[1] + 3 * s * s * t * c1[1] + 3 * s * t * t * c2[1] + t * t * t * p2[1]])
    }
  }
  return out
}
// The part of a shape (its close points) on one side of the line from `a` to `b`: the side `keep` is on. As a path, or none when nothing of it is there.
export function cutBy(pts: Pt[], a: Pt, b: Pt, keep: Pt): string | null {
  const out = cutPoints(pts, a, b, keep)
  return out ? `M${out.map(pt).join('L')}Z` : null
}
// The same, as the points that are left.
export function cutPoints(pts: Pt[], a: Pt, b: Pt, keep: Pt): Pt[] | null {
  const side = (p: Pt) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
  const want = Math.sign(side(keep)) || 1
  const out: Pt[] = []
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i], q = pts[(i + 1) % pts.length], sp = side(p) * want, sq = side(q) * want
    if (sp >= 0) out.push(p)
    if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]) }
  }
  return out.length < 3 ? null : out
}

// (FG7) Made shapes: a smooth line through points (Catmull-Rom, `per` points to each stretch), a ribbon about a line (`half`: its half width along it, from 0
// at its start to 1 at its end), and a round (an ellipse, or the arc of one from `from` to `to`).
export function smoothLine(pts: Pt[], per = 8): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let j = 0; j < per; j += 1) {
      const t = j / per, t2 = t * t, t3 = t2 * t
      out.push([0, 1].map(c => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)) as Pt)
    }
  }
  if (pts.length > 0) out.push(pts[pts.length - 1])
  return out
}
export function ribbon(line: Pt[], half: (t: number) => number): Pt[] {
  const left: Pt[] = [], right: Pt[] = []
  for (let i = 0; i < line.length; i += 1) {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len, h = half(line.length > 1 ? i / (line.length - 1) : 0)
    left.push([line[i][0] + nx * h, line[i][1] + ny * h])
    right.push([line[i][0] - nx * h, line[i][1] - ny * h])
  }
  return [...left, ...right.reverse()]
}
export function roundOf(c: Pt, rx: number, ry = rx, from = 0, to = Math.PI * 2, n = 22): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => { const t = from + ((to - from) * i) / n; return [c[0] + Math.cos(t) * rx, c[1] + Math.sin(t) * ry] as Pt })
}

// ---- colour ----
function hexRgb(h: string): number[] {
  const s = /^#[0-9a-f]{6}$/i.test(h) ? h.slice(1) : '808080'
  return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16))
}
function rgbHex(c: number[]): string {
  return `#${c.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')}`
}
function toHsl(h: string): number[] {
  const c = hexRgb(h).map(v => v / 255)
  const mx = Math.max(...c), mn = Math.min(...c), l = (mx + mn) / 2
  let s = 0, hu = 0
  if (mx !== mn) {
    const d = mx - mn
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn)
    hu = (mx === c[0] ? (c[1] - c[2]) / d + (c[1] < c[2] ? 6 : 0) : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4) / 6
  }
  return [hu, s, l]
}
function fromHsl(hu: number, s: number, l: number): string {
  const f = (p: number, q: number, t: number) => {
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  if (s === 0) return rgbHex([l * 255, l * 255, l * 255])
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q
  return rgbHex([f(p, q, hu + 1 / 3) * 255, f(p, q, hu) * 255, f(p, q, hu - 1 / 3) * 255])
}

// The flat style's one shadow tone: every colour's shadow is the colour darkened by this much (a little warmer and more saturated, as the portrait builder shades).
export const SHADOW = 0.15
export function shade(h: string, t = SHADOW): string {
  const [hu0, s, l] = toHsl(h)
  const hu = hu0 > 0.5 ? hu0 + (1 - hu0) * 0.04 * t : hu0 - hu0 * 0.04 * t
  return fromHsl(hu, clamp(s * (1 + 0.35 * t) + 0.03 * t, 0, 1), clamp(l * (1 - t), 0, 1))
}

// Two colours mixed (t: how much of the second).
export function mix(a: string, b: string, t: number): string {
  const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
  const x = rgb(a), y = rgb(b)
  return `#${x.map((v, i) => Math.round(lerp(v, y[i], t)).toString(16).padStart(2, '0')).join('')}`
}

// The relative luminance of a colour (WCAG), 0 for black and 1 for white; and the contrast of two colours, from 1 (the same) to 21 (black on white).
export function luminance(h: string): number {
  const [r, g, b] = hexRgb(h).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a: string, b: string): number {
  const x = luminance(a), y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

// A colour to write on `bg` that can be read there: a very dark or a very light tone of the background's own hue (whichever contrasts more), and, for the mid-tones where
// such a tone is not enough (only black or white reach 4.5 to 1 there), black or white. The text of a card that takes the character's tile colour, which can be any colour.
export function readableInk(bg: string): string {
  const [hu, s] = toHsl(bg)
  const dark = fromHsl(hu, Math.min(s, 0.45), 0.08), light = fromHsl(hu, Math.min(s, 0.45) * 0.5, 0.96)
  const best = contrast(dark, bg) >= contrast(light, bg) ? dark : light
  if (contrast(best, bg) >= 4.5) return best
  return contrast('#000000', bg) >= contrast('#ffffff', bg) ? '#000000' : '#ffffff'
}

// Lips that follow the skin (the portrait builder's natural lips): the skin a little darker, mixed a third of the way to a rose.
export const naturalLips = (skin: string): string => mix(shade(skin, 0.18), '#b0505a', 0.3)
