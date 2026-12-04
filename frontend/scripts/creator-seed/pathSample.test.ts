import { describe, expect, it } from 'vitest'
import { corners, rdp, samplePath, toOutline, type Pt } from './pathSample'

const ell = (cx: number, cy: number, rx: number, ry: number) => `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`

describe('turning a path into points', () => {
  it('reads lines, curves and arcs, one outline for each subpath', () => {
    const [square, tri] = samplePath('M0 0L10 0H10V10L0 10Z M20 0L30 0L25 8Z')
    expect(square).toEqual([[0, 0], [10, 0], [10, 10], [0, 10]])
    expect(tri).toHaveLength(3)
    const [circle] = samplePath(ell(50, 50, 10, 10), 1)
    expect(circle.length).toBeGreaterThan(55)
    for (const [x, y] of circle) expect(Math.abs(Math.hypot(x - 50, y - 50) - 10)).toBeLessThan(1e-9)
    const [curve] = samplePath('M0 0C0 10 10 10 10 0Q5 -6 0 0Z', 0.5)
    expect(curve[0]).toEqual([0, 0])
    expect(curve.some(([x, y]) => Math.abs(x - 5) < 0.2 && Math.abs(y - 7.5) < 0.1)).toBe(true)
    expect(Math.min(...curve.map(p => p[1]))).toBeCloseTo(-3, 0)
  })

  it('reads relative commands and smooth curves, and keeps a stroke open', () => {
    expect(samplePath('m2 2h10v10h-10z')).toEqual([[[2, 2], [12, 2], [12, 12], [2, 12]]])
    // A smooth curve mirrors the control point before it: this one is symmetric about x = 10.
    const [s] = samplePath('M0 0C0 10 5 10 10 10S20 10 20 0z', 0.5)
    const top = Math.max(...s.map(p => p[1]))
    expect(s.filter(p => Math.abs(p[1] - top) < 1e-6).some(p => Math.abs(p[0] - 10) < 0.5)).toBe(true)
    expect(Math.max(...s.map(p => p[0]))).toBeCloseTo(20)
    expect(samplePath('M0 0L10 0', 1, true)).toEqual([[[0, 0], [10, 0]]])
    expect(samplePath('M0 0L10 0')).toEqual([])
  })

  it('leaves out an outline of fewer than three points', () => {
    expect(samplePath('M0 0L5 5Z M1 1L2 1L2 2Z')).toHaveLength(1)
  })

  it('keeps the points that matter, the ends of a run always', () => {
    const line: Pt[] = Array.from({ length: 11 }, (_, i) => [i, i % 2 ? 0.05 : 0])
    expect(rdp(line, 0.1)).toEqual([[0, 0], [10, 0]])
    expect(rdp([[0, 0], [5, 3], [10, 0]], 0.1)).toHaveLength(3)
  })

  it('finds the sharp turns and keeps them as corners', () => {
    const [square] = samplePath('M0 0L10 0L10 10L0 10Z')
    const dense: Pt[] = square.flatMap((p, i) => { const q = square[(i + 1) % 4]; return Array.from({ length: 10 }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / 10, p[1] + ((q[1] - p[1]) * k) / 10] as Pt) })
    expect(corners(dense)).toEqual([0, 10, 20, 30])
    expect(toOutline(dense, 0.1)).toEqual([[0, 0, 1], [10, 0, 1], [10, 10, 1], [0, 10, 1]])
  })

  it('simplifies a smooth outline with no corners, every point still on it', () => {
    const [circle] = samplePath(ell(0, 0, 20, 12), 0.5)
    const kept = toOutline(circle, 0.15)
    expect(corners(circle)).toEqual([])
    expect(kept.length).toBeLessThan(circle.length / 3)
    expect(kept.every(p => p.length === 2)).toBe(true)
    for (const [x, y] of kept) expect(Math.abs((x / 20) ** 2 + (y / 12) ** 2 - 1)).toBeLessThan(1e-9)
  })
})
