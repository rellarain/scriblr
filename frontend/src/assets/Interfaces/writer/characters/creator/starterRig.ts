import type { CreatorExpression, CreatorPart, CreatorPin, CreatorPoint, CreatorShape } from '../../../../../api/types'

// The starter set's face rig (C5b): its eyes, brows and mouths follow the face's landmarks, so the expressions move them. Each point follows a blend of landmarks by
// weight (a `follow` pin), where it is drawn: a brow bends between its inner and its outer end, a lip between its corner and its middle, a lid most in its middle.
//
// An eye opens wider by its lids (lidUp, lidLo) and closes over the iris by two more (lidShut, lidLoShut): a skin cover above the white and one below are drawn
// over the iris, each as thin as nothing until its lid closes. A mouth opens by its lips (lipUp, lipLo): a dark opening and the upper teeth behind the lips, as thin
// as nothing until the lips part. Shapes are known by their place in the part, as the starter set draws them: an eye is its creases (skin shadows), its white, the
// iris, pupils and highlights, and its lash line (the last); a mouth is the chin's shadow, the upper lip, the lower lip and the line between them.

// (No minus zero: the seed is JSON, which has none.)
const r4 = (n: number) => Math.round(n * 10000) / 10000 || 0
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
type Follow = Record<string, number>
const follow = (f: Follow): CreatorPin => ({ follow: Object.fromEntries(Object.entries(f).filter(([, w]) => w > 0.001).map(([k, w]) => [k, r4(w)])) })
const withFollow = (shape: CreatorShape, of: (p: CreatorPoint, i: number) => Follow): CreatorShape => {
  const pins: Record<string, CreatorPin> = { ...(shape.pins ?? {}) }
  shape.points.forEach((p, i) => { const pin = follow(of(p, i)); if (Object.keys((pin as { follow: Follow }).follow).length) pins[String(i)] = pin })
  return Object.keys(pins).length ? { ...shape, pins } : shape
}

// The chain of an outline along its top (or its bottom), from its leftmost point to its rightmost, as v at each u.
function chainOf(points: CreatorPoint[], top: boolean): (u: number) => number {
  const left = points.reduce((a, b) => (b[0] < a[0] ? b : a)), right = points.reduce((a, b) => (b[0] > a[0] ? b : a))
  const lineV = (u: number) => left[1] + ((right[1] - left[1]) * (u - left[0])) / ((right[0] - left[0]) || 1)
  const side = points.filter(p => (top ? p[1] <= lineV(p[0]) : p[1] >= lineV(p[0])))
  const chain = [...new Map([left, ...side, right].map(p => [p[0], p])).values()].sort((a, b) => a[0] - b[0])
  return u => {
    if (u <= chain[0][0]) return chain[0][1]
    for (let i = 1; i < chain.length; i += 1) {
      if (u <= chain[i][0]) { const t = (u - chain[i - 1][0]) / ((chain[i][0] - chain[i - 1][0]) || 1); return chain[i - 1][1] + (chain[i][1] - chain[i - 1][1]) * t }
    }
    return chain[chain.length - 1][1]
  }
}
const range = (points: CreatorPoint[]) => ({ min: Math.min(...points.map(p => p[0])), max: Math.max(...points.map(p => p[0])) })
const spread = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1))
// A band between two chains along the same u's (the second reversed), with how each point follows.
function band(us: number[], v1: (u: number) => number, v2: (u: number) => number, f1: (u: number) => Follow, f2: (u: number) => Follow, base: Partial<CreatorShape>): CreatorShape {
  const points: CreatorPoint[] = [...us.map(u => [r4(u), r4(v1(u))] as CreatorPoint), ...[...us].reverse().map(u => [r4(u), r4(v2(u))] as CreatorPoint)]
  const fs = [...us.map(f1), ...[...us].reverse().map(f2)]
  const pins: Record<string, CreatorPin> = {}
  fs.forEach((f, i) => { const pin = follow(f); if (Object.keys((pin as { follow: Follow }).follow).length) pins[String(i)] = pin })
  return { tone: 'base', ...base, points, pins }
}

// ---- eyes ----
function rigEye(part: CreatorPart): CreatorPart {
  const whiteAt = part.shapes.findIndex(s => s.slot === 'white' && s.tone === 'base' && s.points.length >= 10)
  if (whiteAt < 0) return part
  const white = part.shapes[whiteAt]
  const { min, max } = range(white.points)
  const uc = (min + max) / 2, hw = (max - min) / 2
  const top = chainOf(white.points, true), bottom = chainOf(white.points, false)
  const vc = (top(uc) + bottom(uc)) / 2
  // How much a lid moves at a place along it: all in the middle, a quarter at the corners.
  const w = (u: number) => clamp(1 - (0.75 * Math.abs(u - uc)) / (hw || 1), 0.25, 1)
  const upper = (u: number): Follow => ({ lidUp: w(u) })
  const lower = (u: number): Follow => ({ lidLo: w(u) })
  const shapes = part.shapes.map((s, i) => {
    if (i === whiteAt) return withFollow(s, p => (p[1] <= vc ? upper(p[0]) : lower(p[0])))
    if (i === part.shapes.length - 1 && s.slot === 'dark') return withFollow(s, p => ({ lidUp: w(p[0]), lidShut: w(p[0]) }))
    if (s.slot === 'skin' && s.tone === 'shadow') return withFollow(s, p => ({ lidUp: 0.8 * w(p[0]), lidShut: 0.5 * w(p[0]) }))
    return s
  })
  // The lid covers, in the skin, drawn over the iris and under the lash line.
  const us = spread(min, max, 11)
  const upCover = band(us, top, top, u => upper(u), u => ({ lidUp: w(u), lidShut: w(u) }), { slot: 'skin', name: 'Upper lid, closing' })
  const loCover = band(us, bottom, bottom, u => lower(u), u => ({ lidLo: w(u), lidLoShut: w(u) }), { slot: 'skin', name: 'Lower lid, closing' })
  const lash = shapes.length - 1
  return { ...part, shapes: [...shapes.slice(0, lash), loCover, upCover, ...shapes.slice(lash)] }
}

// ---- brows: each point between the inner end and the outer, by where it is along ----
function rigBrow(part: CreatorPart, inU: number, outU: number): CreatorPart {
  return { ...part, shapes: part.shapes.map(s => withFollow(s, p => { const t = clamp((p[0] - inU) / ((outU - inU) || 1), 0, 1); return { browIn: 1 - t, browOut: t } })) }
}

// ---- mouths ----
function rigMouth(part: CreatorPart): CreatorPart {
  if (part.shapes.length < 4) return part
  const [chin, upperLip, lowerLip, line] = part.shapes
  const hw = Math.max(range(upperLip.points).max, -range(upperLip.points).min, range(lowerLip.points).max)
  // The corners pull the ends of the lips; the middle follows its lip.
  const c = (u: number) => clamp(Math.pow(Math.abs(u) / (hw || 1), 1.6), 0, 1)
  const up = (u: number): Follow => ({ mouthCorner: c(u), lipUp: 1 - c(u) })
  const lo = (u: number): Follow => ({ mouthCorner: c(u), lipLo: 1 - c(u) })
  // Where the lips meet: the middle of the line between them.
  const meetTop = chainOf(line.points, true), meetBottom = chainOf(line.points, false)
  const meet = (u: number) => (meetTop(u) + meetBottom(u)) / 2
  const us = spread(-hw * 0.94, hw * 0.94, 11)
  const opening = band(us, meet, meet, up, lo, { slot: 'dark', name: 'Opening' })
  const teethUs = spread(-hw * 0.62, hw * 0.62, 9)
  const teeth = band(teethUs, meet, meet, up, u => ({ mouthCorner: c(u), lipUp: 0.55 * (1 - c(u)), lipLo: 0.45 * (1 - c(u)) }), { slot: 'white', name: 'Teeth' })
  const shapes = [
    withFollow(chin, p => ({ lipLo: 0.5, mouthCorner: 0.15 * c(p[0]) })),
    opening, teeth,
    withFollow(meetingEdge(upperLip, 'upper'), p => up(p[0])),
    withFollow(meetingEdge(lowerLip, 'lower'), p => lo(p[0])),
    withFollow(line, p => up(p[0])),
  ]
  return { ...part, shapes }
}

// A lip with points of its own along the edge where it meets the other (drawn as a line between the corners), so its middle can part from the other's: the
// corners as corners, its outer edge as drawn, and the meeting edge where it was.
function meetingEdge(lip: CreatorShape, which: 'upper' | 'lower'): CreatorShape {
  const pts = lip.points
  const left = pts.reduce((a, b) => (b[0] < a[0] ? b : a)), right = pts.reduce((a, b) => (b[0] > a[0] ? b : a))
  const lineV = (u: number) => left[1] + ((right[1] - left[1]) * (u - left[0])) / ((right[0] - left[0]) || 1)
  const outer = pts.filter(p => p !== left && p !== right && (which === 'upper' ? p[1] < lineV(p[0]) : p[1] > lineV(p[0]))).sort((a, b) => a[0] - b[0])
  const meet = chainOf(pts, which === 'lower')
  const inner = spread(left[0], right[0], 9).slice(1, -1).map(u => [r4(u), r4(meet(u))] as CreatorPoint)
  const l: CreatorPoint = [left[0], left[1], 1], r: CreatorPoint = [right[0], right[1], 1]
  const points = which === 'upper' ? [l, ...outer, r, ...[...inner].reverse()] : [l, ...inner, r, ...[...outer].reverse()]
  const { pins: _p, ...rest } = lip
  return { ...rest, points }
}

export function rigFace(part: CreatorPart, landmarks: Record<string, [number, number]>): CreatorPart {
  if (part.category === 'eyes') return rigEye(part)
  if (part.category === 'brows') return rigBrow(part, landmarks.browIn?.[0] ?? 0.225, landmarks.browOut?.[0] ?? 0.687)
  if (part.category === 'mouth') return rigMouth(part)
  return part
}

// ---- the eight expressions, as landmark moves (across away from the middle, and down, in the head's frame; ".L" or ".R" for one side, as the picture shows it) ----
export function starterExpressions(): CreatorExpression[] {
  const e = (id: string, name: string, moves: Record<string, [number, number]>): CreatorExpression => ({ id, name, moves })
  return [
    e('neutral', 'Neutral', {}),
    e('happy', 'Happy', { mouthCorner: [0.035, -0.04], lipUp: [0, -0.006], lipLo: [0, 0.012], lidLoShut: [0, -0.012], browIn: [0, -0.008], browOut: [0, -0.006] }),
    e('sad', 'Sad', { browIn: [0, -0.035], browOut: [0, 0.01], lidShut: [0, 0.008], mouthCorner: [-0.01, 0.03], lipLo: [0, 0.004] }),
    e('angry', 'Angry', { browIn: [-0.015, 0.035], browOut: [0, -0.008], lidShut: [0, 0.01], lidLoShut: [0, -0.008], mouthCorner: [-0.03, 0.012], lipUp: [0, 0.004], lipLo: [0, -0.004] }),
    e('surprised', 'Surprised', { browIn: [0, -0.05], browOut: [0, -0.045], lidUp: [0, -0.014], lidLo: [0, 0.008], lipUp: [0, -0.012], lipLo: [0, 0.06], mouthCorner: [-0.05, 0.012] }),
    e('afraid', 'Afraid', { browIn: [0.005, -0.045], browOut: [0, -0.005], lidUp: [0, -0.016], lidLo: [0, 0.006], mouthCorner: [0.03, 0.02], lipUp: [0, -0.008], lipLo: [0, 0.035] }),
    e('disgusted', 'Disgusted', { browIn: [-0.012, 0.028], browOut: [0, 0.006], lidShut: [0, 0.008], lidLoShut: [0, -0.016], lipUp: [0, -0.014], mouthCorner: [-0.02, 0.025], 'mouthCorner.L': [-0.01, 0.002], lipLo: [0, 0.01] }),
    e('thinking', 'Thinking', { 'browIn.R': [0, -0.02], 'browOut.R': [0, -0.03], 'browIn.L': [0, 0.008], lidShut: [0, 0.008], 'mouthCorner.R': [-0.02, -0.01], 'mouthCorner.L': [0, 0.008] }),
  ]
}
