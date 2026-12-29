import { describe, expect, it } from 'vitest'
import type { CreatorPart, CreatorPin } from '../../../../../api/types'
import { defaultLook } from './look'
import { layoutOf } from './render'
import { starterLibrary } from './starterSet'

const lib = starterLibrary()
const parts = (cat: string) => lib.parts.filter(p => p.category === cat)
// The area of a shape of a part on the right side, as the expression places it (the shoelace formula).
function area(part: CreatorPart, index: number, expression: string): number {
  const L = layoutOf(lib, { ...defaultLook(), expression })
  const s = part.shapes[index]
  const pts = s.points.map((p, i) => L.place(p, s.pins?.[String(i)], s.area ?? part.area, 1))
  return Math.abs(pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1] }, 0)) / 2
}
const followed = (pin: CreatorPin | undefined) => (pin && 'follow' in pin ? pin.follow : {})

describe("the starter set's face rig (C5b)", () => {
  it('has one plain face (the emotions have the others: R2) and the closing lids among the landmarks', () => {
    expect(lib.expressions.filter(e => !e.emotion).map(e => e.name)).toEqual(['Neutral'])
    expect(lib.body.landmarks.lidShut).toEqual(lib.body.landmarks.lidUp)
    expect(lib.body.landmarks.lidLoShut).toEqual(lib.body.landmarks.lidLo)
  })

  it('pins every brow between its two ends, every eye to its lids with two lid covers, and every mouth to its lips with an opening and teeth', () => {
    for (const b of parts('brows')) {
      for (const s of b.shapes) s.points.forEach((_, i) => { const f = followed(s.pins?.[String(i)]); expect((f.browIn ?? 0) + (f.browOut ?? 0)).toBeCloseTo(1, 3) })
    }
    for (const e of parts('eyes')) {
      expect(e.shapes.filter(s => s.name === 'Upper lid, closing' || s.name === 'Lower lid, closing')).toHaveLength(2)
      const white = e.shapes.find(s => s.slot === 'white' && s.points.length >= 10)
      expect(Object.values(white?.pins ?? {}).every(p => 'follow' in p && ('lidUp' in p.follow || 'lidLo' in p.follow))).toBe(true)
    }
    for (const m of parts('mouth')) {
      expect(m.shapes.map(s => s.name).filter(Boolean)).toEqual(['Opening', 'Teeth'])
      expect(Object.keys(m.shapes[3].pins ?? {}).length).toBe(m.shapes[3].points.length)
    }
  })

  it('hides the covers, the opening and the teeth in a neutral face; the expressions open the mouth and close the lids', () => {
    const mouth = lib.parts.find(p => p.id === 'mouth.medium') as CreatorPart
    const eye = lib.parts.find(p => p.id === 'eyes.almond') as CreatorPart
    const opening = mouth.shapes.findIndex(s => s.name === 'Opening'), teeth = mouth.shapes.findIndex(s => s.name === 'Teeth')
    const upCover = eye.shapes.findIndex(s => s.name === 'Upper lid, closing'), loCover = eye.shapes.findIndex(s => s.name === 'Lower lid, closing')
    for (const i of [opening, teeth]) expect(area(mouth, i, 'neutral')).toBeLessThan(0.01)
    for (const i of [upCover, loCover]) expect(area(eye, i, 'neutral')).toBeLessThan(0.01)
    expect(area(mouth, opening, 'surprised')).toBeGreaterThan(20)
    // (R2: a look that names an expression of before is read as the nearest emotion; a shocked mouth covers its teeth, a scared one shows them.)
    expect(area(mouth, teeth, 'afraid')).toBeGreaterThan(5)
    expect(area(mouth, teeth, 'surprised')).toBeLessThan(area(mouth, teeth, 'afraid') / 2)
    expect(area(eye, upCover, 'angry')).toBeGreaterThan(1)
    expect(area(eye, loCover, 'happy')).toBeGreaterThan(1)
    // Surprised widens the eye: its upper cover stays as thin as nothing.
    expect(area(eye, upCover, 'surprised')).toBeLessThan(0.01)
    // Happy lifts the corners of the mouth.
    const L = (ex: string) => layoutOf(lib, { ...defaultLook(), expression: ex })
    const lip = mouth.shapes[3]
    const corner = lip.points.findIndex(p => p[0] === Math.max(...lip.points.map(q => q[0])))
    const y = (ex: string) => L(ex).place(lip.points[corner], lip.pins?.[String(corner)], 'head', 1)[1]
    expect(y('happy')).toBeLessThan(y('neutral') - 2)
    expect(y('sad')).toBeGreaterThan(y('neutral') + 1)
  })
})
