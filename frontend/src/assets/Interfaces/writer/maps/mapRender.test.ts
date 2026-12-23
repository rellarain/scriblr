import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MapDoc, MapShape } from '../../../../api/types'
import { addLabel, addLibraryShape } from './mapItems'
import { starterShapes } from './mapShapeSeed'
import { MAX_TINT, NATIONS_LAND, NATIONS_WATER, drawMap, heightTint, starfieldOf, type MakeCanvas } from './mapRender'
import { makeOrbit } from './mapOrbits'
import { LINE_PRESETS, makeBiomeShape } from './mapShapes'
import { STARTER_BIOMES, biomeIndex } from './mapBiomes'
import { draftOf, setOverlay, toggleLayer, type MapDraft } from './mapModel'

// A recording stand-in for a canvas context: every call is kept with its arguments, every property can be set, and text is 6 pixels a letter. Each fill
// keeps the fill colour it was made with (`fills`).
function recorder() {
  const calls: Array<[string, unknown[]]> = []
  const fills: string[] = []
  const props: Record<string, unknown> = {}
  // Every property set, in order (a shadow's colour and blur, say).
  const sets: Array<[string, unknown]> = []
  const ctx = new Proxy({}, {
    get(_t, name: string) {
      if (name === 'measureText') return (text: string) => ({ width: text.length * 6 })
      if (name in props) return props[name]
      return (...args: unknown[]) => {
        calls.push([name, args])
        if (name === 'fill' || name === 'fillRect') fills.push(String(props.fillStyle))
      }
    },
    set(_t, name: string, value) { props[name] = value; sets.push([name, value]); return true },
  }) as unknown as CanvasRenderingContext2D
  return { ctx, calls, fills, sets, texts: () => calls.filter(([n]) => n === 'fillText').map(([, a]) => String(a[0])), count: (n: string) => calls.filter(([c]) => c === n).length }
}

class FakePath { constructor(public d: string) {} }

// A stand-in for the offscreen canvas the shading is drawn into: keeps the pixels put into it and the samples a cell.
function shadeCanvas() {
  const images: Array<{ w: number; h: number; data: Uint8ClampedArray }> = []
  const make: MakeCanvas = (w, h) => ({
    width: w, height: h,
    getContext: () => ({
      createImageData: (iw: number, ih: number) => ({ width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }),
      putImageData: (img: { data: Uint8ClampedArray }) => { images.push({ w, h, data: img.data }) },
    }),
  }) as unknown as HTMLCanvasElement
  // The pixel at a point of the map (in cells) of the last image: [red, alpha].
  const at = (x: number, y: number, cellsAcross = 20) => {
    const img = images[images.length - 1]
    const s = img.w / cellsAcross
    const k = (Math.floor(y * s) * img.w + Math.floor(x * s)) * 4
    return [img.data[k], img.data[k + 3]]
  }
  return { make, images, at }
}
afterEach(() => { vi.unstubAllGlobals() })

const doc = (): MapDoc => ({
  schemaVersion: 2, id: 'map_1', title: 'World', level: 'national', mapFormat: 2, base: { biome: 'plain', height: 0 }, units: 'metric',
  parentId: null, order: 0, width: 20, height: 10, cellSize: 10, unit: 'miles', pace: null,
  layers: [
    { id: 'terrain', name: 'Biomes', kind: 'terrain', visible: true, locked: false },
    { id: 'symbols', name: 'Markers', kind: 'symbols', visible: true, locked: false },
    { id: 'labels', name: 'Labels', kind: 'labels', visible: true, locked: false },
  ],
  labels: [], shapes: [], scaleBar: false, compass: false, legend: false, updatedAt: 'x',
})
const base = (draft: MapDraft, over: Partial<Parameters<typeof drawMap>[1]> = {}): Parameters<typeof drawMap>[1] => ({
  width: 800, height: 520, dpr: 1, view: { zoom: 30, x: 40, y: 40 }, draft, biomes: INDEX, showGrid: false, ink: '#000', selected: null, selectedNode: null, pending: null, measure: null, legend: null, ...over,
})
const INDEX = biomeIndex(STARTER_BIOMES)
const withItems = (): MapDraft => {
  let d = draftOf(doc())
  const castle = starterShapes().find(s => s.id === 'marker:castle')!
  d = addLibraryShape(d, castle, { x0: 4.5, y0: 4.5, x1: 6.5, y1: 6.5 }, 'metric', () => 'a')!.change.draft
  d = addLabel(d, 'Port Veyra', 10, 3, 1, () => 'b')!.change.draft
  return d
}

describe('the land', () => {
  const tri = (id: string, biome: string | null, over: Partial<MapShape> = {}): MapShape => ({ ...makeBiomeShape(id, 'terrain', [[2, 2], [9, 2], [6, 8]], biome, false), ...over })

  it('a height is a lighter or darker tint, at most MAX_TINT, and none without a range', () => {
    expect(heightTint(0, 4000)).toBe(0)
    expect(heightTint(2000, 4000)).toBeCloseTo(MAX_TINT / 2)
    expect(heightTint(-9000, 4000)).toBeCloseTo(-MAX_TINT)
    expect(heightTint(500, 0)).toBe(0)
    expect(heightTint(Number.NaN, 4000)).toBe(0)
  })

  it('fills the map with the base biome, and shades it darker when the base is under sea level', () => {
    const flat = recorder(), fc = shadeCanvas()
    drawMap(flat.ctx, base(draftOf(doc()), { makeCanvas: fc.make }))
    expect(flat.fills[0]).toBe('#a4c34a')
    expect(fc.at(5, 5)[1]).toBe(0)
    const deep = recorder(), dc = shadeCanvas()
    drawMap(deep.ctx, base({ ...draftOf(doc()), base: { biome: 'saltwater', height: -2000 } }, { makeCanvas: dc.make }))
    expect(deep.fills[0]).toBe('#2f62b0')
    expect(deep.count('drawImage')).toBe(1)
    const [red, alpha] = dc.at(5, 5)
    expect(red).toBe(0)
    expect(alpha).toBe(Math.round(0.5 * MAX_TINT * 255))
  })

  it('draws the biome shapes in their order, each in its colour, later over earlier', () => {
    const r = recorder()
    drawMap(r.ctx, base({ ...draftOf(doc()), shapes: [tri('a', 'forest'), tri('b', 'freshwater')] }))
    const forest = r.fills.indexOf('#3f8f3a'), lake = r.fills.indexOf('#6fb8e8')
    expect(forest).toBeGreaterThan(0)
    expect(lake).toBeGreaterThan(forest)
  })

  it('shades raised land lighter in its own colour, and a shape with no biome only changes the shading', () => {
    const r = recorder(), rc = shadeCanvas()
    drawMap(r.ctx, base({ ...draftOf(doc()), shapes: [tri('a', 'rocky', { heightMode: 'raise', height: 3000 })] }, { makeCanvas: rc.make }))
    expect(r.fills).toEqual(['#a4c34a', '#8e8e8e'])
    expect(rc.at(6, 4)).toEqual([255, Math.round(0.75 * MAX_TINT * 255)])
    expect(rc.at(15, 8)[1]).toBe(0)
    const hills = recorder(), hc = shadeCanvas()
    drawMap(hills.ctx, base({ ...draftOf(doc()), shapes: [tri('a', null, { heightMode: 'raise', height: 800 })] }, { makeCanvas: hc.make }))
    expect(hills.fills).toEqual(['#a4c34a'])
    expect(hc.at(6, 4)[0]).toBe(255)
    expect(hc.at(6, 4)[1]).toBeGreaterThan(0)
    const flat = recorder(), lc = shadeCanvas()
    drawMap(flat.ctx, base({ ...draftOf(doc()), shapes: [tri('a', null)] }, { makeCanvas: lc.make }))
    expect(flat.fills).toEqual(['#a4c34a'])
    expect(lc.at(6, 4)[1]).toBe(0)
  })

  it('draws contour lines when they are on, and relief changes the shading of a slope', () => {
    const peak = (over: Partial<MapDraft> = {}) => ({ ...draftOf(doc()), shapes: [tri('a', 'rocky', { heightMode: 'raise', height: 3000, profile: 'peak' })], ...over })
    const off = recorder()
    drawMap(off.ctx, base(peak(), { makeCanvas: shadeCanvas().make }))
    const on = recorder()
    drawMap(on.ctx, base(setOverlay(peak(), 'contours', true)!.draft, { makeCanvas: shadeCanvas().make }))
    expect(on.count('lineTo')).toBeGreaterThan(off.count('lineTo') + 10)
    const plain = shadeCanvas(), lit = shadeCanvas()
    drawMap(recorder().ctx, base(peak(), { makeCanvas: plain.make }))
    drawMap(recorder().ctx, base(setOverlay(peak(), 'relief', true)!.draft, { makeCanvas: lit.make }))
    const a = plain.images[0].data, b = lit.images[0].data
    let differ = 0
    for (let k = 3; k < a.length; k += 4) if (a[k] !== b[k] || a[k - 3] !== b[k - 3]) differ += 1
    expect(differ).toBeGreaterThan(20)
  })

  it('in the Nations view draws the land and the water plain, unshaded, and fills the political areas', () => {
    const nation: MapShape = { id: 'n', layerId: 'shapes', type: 'region', style: 'solid', color: null, width: 0.2, fill: '#d98c6a', opacity: 0.6, pattern: 'solid', political: 'nation', points: [{ x: 1, y: 1, smooth: false, hx: null, hy: null }, { x: 9, y: 1, smooth: false, hx: null, hy: null }, { x: 9, y: 9, smooth: false, hx: null, hy: null }] }
    const d: MapDraft = { ...draftOf(doc()), layers: [...draftOf(doc()).layers, { id: 'shapes', name: 'Shapes', kind: 'shapes', visible: true, locked: false }], shapes: [tri('a', 'freshwater', { heightMode: 'raise', height: 900 }), nation] }
    const biomesView = recorder(), bc = shadeCanvas()
    drawMap(biomesView.ctx, base(d, { makeCanvas: bc.make }))
    expect(biomesView.fills).not.toContain('#d98c6a')
    expect(biomesView.count('drawImage')).toBe(1)
    const nationsView = recorder()
    drawMap(nationsView.ctx, base(d, { nations: true, makeCanvas: shadeCanvas().make }))
    expect(nationsView.fills.slice(0, 2)).toEqual([NATIONS_LAND, NATIONS_WATER])
    expect(nationsView.fills).toContain('#d98c6a')
    expect(nationsView.count('drawImage')).toBe(0)
  })

  it('draws a biome it cannot find in gray, and nothing of a hidden biomes layer but a faint wash', () => {
    const r = recorder()
    drawMap(r.ctx, base({ ...draftOf(doc()), shapes: [tri('a', 'gone')] }))
    expect(r.fills).toContain('#9a9a9a')
    const hidden = recorder()
    const d = toggleLayer({ ...draftOf(doc()), shapes: [tri('a', 'forest')] }, 'terrain', 'visible')!.draft
    drawMap(hidden.ctx, base(d))
    expect(hidden.fills).toEqual(['#000'])
  })

  it('writes the name of a named area inside it when the area is big enough', () => {
    const r = recorder()
    drawMap(r.ctx, base({ ...draftOf(doc()), shapes: [tri('a', 'forest', { name: 'Greenwood' })] }))
    expect(r.texts()).toContain('Greenwood')
    const small = recorder()
    drawMap(small.ctx, base({ ...draftOf(doc()), shapes: [tri('a', 'forest', { name: 'Greenwood' })] }, { view: { zoom: 4, x: 10, y: 10 } }))
    expect(small.texts()).not.toContain('Greenwood')
  })
})

describe('drawing a map', () => {
  it('draws the label text and a marker for each item on a shown layer', () => {
    const r = recorder()
    drawMap(r.ctx, base(withItems()))
    expect(r.texts()).toContain('Port Veyra')
    expect(r.count('fill')).toBe(1) // the castle
    expect(r.count('stroke')).toBe(1) // its halo
    expect(r.count('strokeText')).toBe(1) // the label's halo
  })

  it('leaves out what is on a hidden layer', () => {
    vi.stubGlobal('Path2D', FakePath)
    const r = recorder()
    let d = toggleLayer(withItems(), 'labels', 'visible')!.draft
    d = toggleLayer(d, 'symbols', 'visible')!.draft
    drawMap(r.ctx, base(d))
    expect(r.texts()).not.toContain('Port Veyra')
    expect(r.count('fill')).toBe(0)
  })

  it('draws a very small marker as a dot, and leaves out text too small to read', () => {
    vi.stubGlobal('Path2D', FakePath)
    const r = recorder()
    drawMap(r.ctx, base(withItems(), { view: { zoom: 1.5, x: 10, y: 10 } }))
    expect(r.count('fill')).toBe(0)
    expect(r.count('fillRect')).toBeGreaterThan(0)
    expect(r.texts()).not.toContain('Port Veyra')
  })

  it('draws a marker with its holes cut out (even-odd), traced point by point, with no path support needed', () => {
    const r = recorder()
    const town = starterShapes().find(s => s.id === 'marker:town')!
    drawMap(r.ctx, base(addLibraryShape(draftOf(doc()), town, { x0: 2, y0: 2, x1: 4, y1: 4 }, 'metric', () => 't')!.change.draft))
    const fill = r.calls.find(([n]) => n === 'fill')!
    expect(fill[1]).toEqual(['evenodd'])
    const castle = recorder()
    drawMap(castle.ctx, base(withItems()))
    expect(castle.calls.find(([n]) => n === 'fill')![1]).toEqual(['nonzero'])
    expect(r.count('moveTo')).toBe(2) // the outline and its hole
    expect(r.count('lineTo') + r.count('bezierCurveTo')).toBeGreaterThan(4)
  })

  it('draws the scale bar with a round length, the compass and the legend over the map when they are on', () => {
    vi.stubGlobal('Path2D', FakePath)
    const r = recorder()
    let d = withItems()
    for (const f of ['scaleBar', 'compass', 'legend'] as const) d = setOverlay(d, f, true)!.draft
    drawMap(r.ctx, base(d, { legend: [{ type: 'terrain', name: 'Sea', color: '#3b6ea5' }, { type: 'marker', kind: 'marker:castle', name: 'Castle', shape: d.shapes[0] }] }))
    const texts = r.texts()
    expect(texts).toContain('N')
    expect(texts).toContain('Sea')
    expect(texts).toContain('Castle')
    // 10 miles a cell at 30 px: 110 px is 36 miles, so 20.
    expect(texts).toContain('20 miles')
  })

  it('leaves the overlays out when they are off, or when the map is too small on the canvas to hold them', () => {
    const off = recorder()
    drawMap(off.ctx, base(draftOf(doc())))
    expect(off.texts()).toEqual([])
    const small = recorder()
    let d = draftOf(doc())
    for (const f of ['scaleBar', 'compass', 'legend'] as const) d = setOverlay(d, f, true)!.draft
    drawMap(small.ctx, base(d, { view: { zoom: 2, x: 10, y: 10 }, legend: [{ type: 'terrain', name: 'Sea', color: '#3b6ea5' }] }))
    expect(small.texts()).toEqual([])
  })

  it('outlines the chosen item, and shows the points of a chosen marker', () => {
    const r = recorder()
    const d = withItems()
    drawMap(r.ctx, base(d, { selected: { kind: 'label', id: 'lbl_b' } }))
    // the frame, and the selection twice (halo and ink)
    expect(r.count('strokeRect')).toBe(1 + 2)
    // A marker's points show only once it is big enough on screen: 2 cells at 30 px is too small, at 200 px it is not.
    const small = recorder()
    drawMap(small.ctx, base(d, { selected: { kind: 'shape', id: 'mrk_a' } }))
    expect(small.count('strokeRect')).toBe(1 + 2)
    const m = recorder()
    drawMap(m.ctx, base(d, { selected: { kind: 'shape', id: 'mrk_a' }, view: { zoom: 200, x: 0, y: 0 } }))
    expect(m.count('strokeRect')).toBe(1 + 2 + d.shapes[0].points.length)
  })

  it('draws the grid only when a cell is big enough', () => {
    const big = recorder(), tiny = recorder()
    drawMap(big.ctx, base(draftOf(doc()), { showGrid: true }))
    drawMap(tiny.ctx, base(draftOf(doc()), { showGrid: true, view: { zoom: 3, x: 10, y: 10 } }))
    expect(big.count('lineTo')).toBeGreaterThan(20)
    expect(tiny.count('lineTo')).toBe(0)
  })

  it('draws the layers in their order: a marker on a layer below the labels comes first', () => {
    const r = recorder()
    drawMap(r.ctx, base(withItems()))
    const names = r.calls.map(([n]) => n)
    expect(names.indexOf('fill')).toBeLessThan(names.indexOf('strokeText'))
  })
})

describe('drawing lines and regions', () => {
  const pt = (x: number, y: number, smooth = false) => ({ x, y, smooth, hx: null, hy: null })
  const shape = (over: Partial<MapShape>): MapShape => ({ id: 's1', layerId: 'shapes', type: 'line', points: [pt(2, 2), pt(8, 2), pt(8, 6)], style: 'solid', color: null, width: 0.25, fill: null, opacity: 0.35, pattern: 'solid', ...over })
  const mapWith = (...shapes: MapShape[]): MapDraft => {
    const d = draftOf(doc())
    d.layers = [d.layers[0], { id: 'shapes', name: 'Shapes', kind: 'shapes', visible: true, locked: false }, ...d.layers.slice(1)]
    d.shapes = shapes
    return d
  }
  const strokes = (r: ReturnType<typeof recorder>) => r.count('stroke')

  it('traces straight pieces with lineTo and curves with bezierCurveTo', () => {
    const straight = recorder()
    drawMap(straight.ctx, base(mapWith(shape({}))))
    expect(straight.count('lineTo')).toBe(2)
    expect(straight.count('bezierCurveTo')).toBe(0)
    const curved = recorder()
    drawMap(curved.ctx, base(mapWith(shape({ points: [pt(2, 2, true), pt(8, 2, true), pt(8, 6, true)] }))))
    expect(curved.count('bezierCurveTo')).toBe(2)
  })

  it('closes a region and fills it, then outlines it', () => {
    const r = recorder()
    drawMap(r.ctx, base(mapWith(shape({ type: 'region', fill: '#88aa44' }))))
    expect(r.count('closePath')).toBeGreaterThanOrEqual(2)
    expect(r.count('fill')).toBe(1)
    expect(strokes(r)).toBe(1)
  })

  it('draws a pattern over a region inside its outline, with lines for hatching and dots for dots', () => {
    const hatch = recorder()
    drawMap(hatch.ctx, base(mapWith(shape({ type: 'region', pattern: 'hatch' }))))
    expect(hatch.count('clip')).toBe(2) // the map's, and the region's
    expect(hatch.count('arc')).toBe(0)
    const cross = recorder(), plain = recorder()
    drawMap(cross.ctx, base(mapWith(shape({ type: 'region', pattern: 'cross' }))))
    drawMap(plain.ctx, base(mapWith(shape({ type: 'region', pattern: 'hatch' }))))
    expect(cross.count('moveTo')).toBeGreaterThan(plain.count('moveTo'))
    const dots = recorder()
    drawMap(dots.ctx, base(mapWith(shape({ type: 'region', pattern: 'dots' }))))
    expect(dots.count('arc')).toBeGreaterThan(5)
    const solid = recorder()
    drawMap(solid.ctx, base(mapWith(shape({ type: 'region', pattern: 'solid' }))))
    expect(solid.count('clip')).toBe(1) // only the clip of the map itself
  })

  it('strokes each style of line its own way', () => {
    const count = (style: MapShape['style']) => { const r = recorder(); drawMap(r.ctx, base(mapWith(shape({ style })))); return strokes(r) }
    expect(count('solid')).toBe(1)
    expect(count('dashed')).toBe(1)
    expect(count('dotted')).toBe(1)
    expect(count('road')).toBe(2) // two edges, and the road between them
    expect(count('wall')).toBe(2) // the wall, and its crenels
    expect(count('fence')).toBe(2) // the rail, and the posts
    const dashes = recorder()
    drawMap(dashes.ctx, base(mapWith(shape({ style: 'dashed' }))))
    expect(dashes.calls.some(([n, a]) => n === 'setLineDash' && (a[0] as number[]).length === 2)).toBe(true)
  })

  it('draws what is on a hidden shapes layer not at all, and the shapes in the order of the layers', () => {
    const r = recorder()
    const d = mapWith(shape({}))
    d.layers = d.layers.map(l => (l.id === 'shapes' ? { ...l, visible: false } : l))
    drawMap(r.ctx, base(d))
    expect(r.count('lineTo')).toBe(0)
  })

  it('draws the points and handles of the chosen shape, and the line that is being drawn', () => {
    const r = recorder()
    const d = mapWith(shape({ points: [pt(2, 2, true), pt(8, 2), pt(8, 6)] }))
    drawMap(r.ctx, base(d, { selected: { kind: 'shape', id: 's1' }, selectedNode: 1 }))
    // a square for each of the three points (fill and stroke), and the smooth one's two handle dots
    expect(r.count('fillRect')).toBe(1 + 3) // the base, then the points
    expect(r.count('arc')).toBe(2)
    const pend = recorder()
    drawMap(pend.ctx, base(mapWith(), { pending: { type: 'line', points: [[2, 2], [4, 3]], cursor: [6, 3], pen: LINE_PRESETS[0].pen } }))
    expect(pend.count('arc')).toBe(2) // a dot for each clicked point
    expect(pend.count('lineTo') + pend.count('bezierCurveTo')).toBeGreaterThan(0)
  })

  it('does not draw a shape with too few points', () => {
    const r = recorder()
    drawMap(r.ctx, base(mapWith(shape({ points: [pt(2, 2)] }))))
    expect(r.count('lineTo')).toBe(0)
  })
})

describe('drawing space', () => {
  const pt = (x: number, y: number) => ({ x, y, smooth: true, hx: null, hy: null })
  const round = (cx: number, cy: number, r: number) => [0, 1, 2, 3, 4, 5].map(k => pt(cx + r * Math.cos((k / 6) * Math.PI * 2), cy + r * Math.sin((k / 6) * Math.PI * 2)))
  const body = (id: string, biome: string, cx: number, cy: number, r = 1): MapShape => ({
    id, layerId: 'terrain', type: 'biome', points: round(cx, cy, r), style: 'solid', color: null, width: 0.05, fill: null, opacity: 1, pattern: 'solid', biome, name: '', mapIds: [],
  })
  const space = (...shapes: MapShape[]): MapDraft => {
    const d = draftOf({ ...doc(), level: 'galactic', base: { biome: 'space', height: 0 } })
    d.layers = [d.layers[0], { id: 'shapes', name: 'Regions and lines', kind: 'shapes', visible: true, locked: false }, ...d.layers.slice(1)]
    d.shapes = shapes
    return d
  }

  it('draws a backdrop of faint stars on a map of space, the same for a map each time, and none on land', () => {
    const r = recorder()
    drawMap(r.ctx, base(space()))
    expect(r.count('fillRect')).toBeGreaterThan(50)
    expect(starfieldOf('map_1', 20, 10)).toBe(starfieldOf('map_1', 20, 10))
    expect(Array.from(starfieldOf('map_1', 20, 10))).not.toEqual(Array.from(starfieldOf('map_2', 20, 10)))
    const land = recorder()
    drawMap(land.ctx, base(draftOf(doc())))
    expect(land.count('fillRect')).toBeLessThan(5)
  })

  it('draws a star with a glow in its own colour, a black hole with a warm one, and a planet in the colour of its kind without one', () => {
    const r = recorder()
    drawMap(r.ctx, base(space(body('bio_sun', 'star_yellow', 10, 5, 1.5), body('bio_hole', 'star_black_hole', 4, 4), body('bio_giant', 'planet_gas_giant', 15, 5))))
    expect(r.fills).toEqual(expect.arrayContaining(['#ffd54a', '#0b0b10', '#d9a066']))
    const glows = r.sets.filter(([n]) => n === 'shadowColor').map(([, v]) => v)
    expect(glows).toEqual(['#ffd54a', '#ffb15c'])
    expect(r.sets.some(([n, v]) => n === 'shadowBlur' && Number(v) > 0)).toBe(true)
  })

  it('draws an orbit as a dashed path round its centre, never filled', () => {
    const r = recorder()
    drawMap(r.ctx, base(space(makeOrbit('orb_a', 'shapes', 10, 5, 3))))
    expect(r.count('fill')).toBe(0)
    expect(r.count('stroke')).toBeGreaterThanOrEqual(1)
    expect(r.count('lineTo')).toBeGreaterThanOrEqual(96)
    expect(r.calls.some(([n, a]) => n === 'setLineDash' && (a[0] as number[]).length > 0)).toBe(true)
  })

  it('draws a glowing region with its edge blurred inside its outline', () => {
    const r = recorder()
    const nebula: MapShape = { id: 'shp_n', layerId: 'shapes', type: 'region', points: round(6, 5, 3), style: 'dotted', color: '#b48ce0', width: 0.06, fill: '#9a5fd0', opacity: 0.4, pattern: 'glow' }
    drawMap(r.ctx, base(space(nebula)))
    expect(r.count('clip')).toBeGreaterThanOrEqual(1)
    expect(r.sets).toEqual(expect.arrayContaining([['shadowColor', '#9a5fd0']]))
  })
})

describe('drawing a building', () => {
  const corner = (x: number, y: number) => ({ x, y, smooth: false, hx: null, hy: null })
  const wall = (openings: MapShape['openings'] = []): MapShape => ({
    id: 'shp_w', layerId: 'shapes', type: 'line', points: [corner(2, 2), corner(14, 2)], style: 'wall', color: null, width: 0.22, fill: null, opacity: 0.35, pattern: 'solid', openings,
  })
  const building = (...shapes: MapShape[]): MapDraft => {
    const d = draftOf({ ...doc(), level: 'architectural', base: { biome: 'outside', height: 0 } })
    d.layers = [d.layers[0], { id: 'shapes', name: 'Regions and lines', kind: 'shapes', visible: true, locked: false }, ...d.layers.slice(1)]
    d.shapes = shapes
    return d
  }

  it('draws a wall in one run, and with a gap for each opening', () => {
    const plain = recorder()
    drawMap(plain.ctx, base(building(wall())))
    const gapped = recorder()
    drawMap(gapped.ctx, base(building(wall([{ id: 'o1', seg: 0, t: 0.25, width: 1, kind: 'window', flip: false }, { id: 'o2', seg: 0, t: 0.75, width: 1, kind: 'arch', flip: false }]))))
    // Three runs of wall between and round the two gaps (the wall style traces its path more than once).
    expect(gapped.count('moveTo')).toBeGreaterThan(plain.count('moveTo'))
    expect(plain.count('arc')).toBe(0)
  })

  it('draws a wall of a building as one plain bar with square corners, without the crenels of a town wall', () => {
    const inside = recorder()
    drawMap(inside.ctx, base(building(wall())))
    const town = recorder()
    drawMap(town.ctx, base({ ...building(wall()), level: 'local' }))
    // ST6: an edge in the ink, then the bar inside it (a town wall: its bar and its crenels).
    expect(inside.count('stroke')).toBe(2)
    expect(town.count('stroke')).toBe(2)
    expect(inside.sets).toEqual(expect.arrayContaining([['lineJoin', 'miter']]))
    expect(inside.calls.some(([n, a]) => n === 'setLineDash' && (a[0] as number[]).length === 2)).toBe(false)
  })

  it('draws a door as its leaf and the arc it swings through, on the side it opens to', () => {
    const r = recorder()
    drawMap(r.ctx, base(building(wall([{ id: 'o1', seg: 0, t: 0.5, width: 1.2, kind: 'door', flip: false }]))))
    const arcs = r.calls.filter(([n]) => n === 'arc')
    expect(arcs).toHaveLength(1)
    const flipped = recorder()
    drawMap(flipped.ctx, base(building(wall([{ id: 'o1', seg: 0, t: 0.5, width: 1.2, kind: 'door', flip: true }]))))
    const other = flipped.calls.filter(([n]) => n === 'arc')
    expect(other[0][1][5]).not.toBe(arcs[0][1][5]) // swings the other way
  })

  // ST6: rooms whose edges are walls, in their material; door states; thick wall shapes.
  const room = (id: string, x0: number, x1: number, openings: MapShape['openings'] = []): MapShape => ({
    id, layerId: 'terrain', type: 'biome', biome: 'wood', points: [corner(x0, 2), corner(x1, 2), corner(x1, 8), corner(x0, 8)],
    style: 'solid', color: null, width: 0.25, fill: null, opacity: 1, pattern: 'solid', wall: { material: 'brick', height: 3, thickness: 0.3 }, openings,
  })
  const strokes = (r: ReturnType<typeof recorder>) => r.sets.filter(([n]) => n === 'strokeStyle').map(([, v]) => v)

  it('draws a room\u2019s edges as walls in its material, each wall edged in the ink, and two rooms sharing a wall as one', () => {
    const r = recorder()
    drawMap(r.ctx, base(building(room('bio_a', 2, 8), room('bio_b', 8, 14))))
    expect(strokes(r)).toEqual(expect.arrayContaining(['#9a4b35']))
    // A closed wall without a gap is one ring: two rooms, two edges and two fills.
    expect(r.count('closePath')).toBeGreaterThanOrEqual(4)
    expect(r.count('stroke')).toBe(4)
  })

  it('draws a door by its state: closed or open with its arc, locked with a lock, bricked up as more wall, hatched', () => {
    const at = (state: 'closed' | 'open' | 'locked' | 'bricked') => {
      const r = recorder()
      drawMap(r.ctx, base(building(room('bio_a', 2, 8, [{ id: 'o1', seg: 1, t: 0.5, width: 1, kind: 'door', flip: false, state }]))))
      return r
    }
    expect(at('closed').count('arc')).toBe(1)
    expect(at('open').count('arc')).toBe(1)
    expect(at('locked').count('fillRect')).toBeGreaterThan(at('closed').count('fillRect'))
    const bricked = at('bricked')
    expect(bricked.count('arc')).toBe(0)
    expect(bricked.count('closePath')).toBeGreaterThanOrEqual(1) // the wall goes on round, unbroken
    // Shown at a point of the story, a door takes its state there.
    const later = recorder()
    drawMap(later.ctx, base(building(room('bio_a', 2, 8, [{ id: 'o1', seg: 1, t: 0.5, width: 1, kind: 'door', flip: false }])), { openingState: () => 'bricked' }))
    expect(later.count('arc')).toBe(0)
  })

  it('draws a gate as two leaves, and a thick wall shape filled with its material', () => {
    const r = recorder()
    drawMap(r.ctx, base(building(room('bio_a', 2, 8, [{ id: 'o1', seg: 1, t: 0.5, width: 2, kind: 'gate', flip: false }]))))
    expect(r.count('arc')).toBe(2)
    const keep = recorder()
    const thick: MapShape = { id: 'shp_k', layerId: 'shapes', type: 'region', points: [corner(2, 2), corner(6, 2), corner(6, 4)], style: 'wall', color: null, width: 0.1, fill: null, opacity: 1, pattern: 'solid', wall: { material: 'iron', height: 5, thickness: 0.25 } }
    drawMap(keep.ctx, base(building(thick)))
    expect(keep.fills).toContain('#4f555c')
  })
})

describe('what lies below the surface (ST6)', () => {
  const corner = (x: number, y: number) => ({ x, y, smooth: false, hx: null, hy: null })
  const road = (over: Partial<MapShape> = {}): MapShape => ({
    id: 'shp_r', layerId: 'shapes', type: 'line', points: [corner(2, 2), corner(14, 2)], style: 'road', color: '#6b4a2b', width: 0.3, fill: null, opacity: 1, pattern: 'solid', ...over,
  })
  const land = (...shapes: MapShape[]): MapDraft => {
    const d = draftOf(doc())
    d.layers = [d.layers[0], { id: 'shapes', name: 'Regions and lines', kind: 'shapes', visible: true, locked: false }, ...d.layers.slice(1)]
    d.shapes = shapes
    return d
  }
  const dashes = (r: ReturnType<typeof recorder>) => r.calls.filter(([n, a]) => n === 'setLineDash' && (a[0] as number[]).length > 0).length

  it('draws a road under the land dashed and faint, and on the map below as it is', () => {
    const on = recorder()
    drawMap(on.ctx, base(land(road())))
    const under = recorder()
    drawMap(under.ctx, base(land(road({ depth: 40 }))))
    expect(dashes(under)).toBeGreaterThan(dashes(on))
    expect(under.sets).toEqual(expect.arrayContaining([['globalAlpha', 0.55]]))
    const below = recorder()
    drawMap(below.ctx, base({ ...land(road({ depth: 40 })), floor: { order: -1, name: '' } }))
    expect(dashes(below)).toBe(dashes(on))
  })

  it('draws the tunnels of the map below on a map of land, and the map above faintly on the map below', () => {
    const tunnel = road({ id: 'shp_t', style: 'solid', color: '#5a5048' })
    const entrance: MapShape = { ...road({ id: 'shp_e' }), type: 'region', style: 'solid', points: [corner(4, 4), corner(6, 4), corner(6, 6), corner(4, 6)], fill: '#2b2622', kind: 'way:entrance', mapIds: ['map_under'] }
    const plain = recorder()
    drawMap(plain.ctx, base(land()))
    const r = recorder()
    drawMap(r.ctx, base(land(), { below: [tunnel, entrance] }))
    expect(dashes(r)).toBeGreaterThan(dashes(plain))
    expect(r.fills).toContain('#2b2622')
    const g = recorder()
    drawMap(g.ctx, base({ ...land(), floor: { order: -1, name: '' } }, { ghost: [road()] }))
    expect(g.sets).toEqual(expect.arrayContaining([['globalAlpha', 0.3]]))
  })

  it('draws stairs with treads and an arrow, a hatch with a cross', () => {
    const way = (kind: string): MapShape => ({ ...road({ id: 'shp_w' }), type: 'region', style: 'solid', points: [corner(2, 2), corner(4, 2), corner(4, 5), corner(2, 5)], fill: '#b9ad98', kind })
    const plainBox = recorder()
    drawMap(plainBox.ctx, base(land(way('land:island'))))
    const stairs = recorder()
    drawMap(stairs.ctx, base(land(way('way:stairs'))))
    expect(stairs.count('lineTo')).toBeGreaterThan(plainBox.count('lineTo') + 6)
    const hatch = recorder()
    drawMap(hatch.ctx, base(land(way('way:hatch'))))
    expect(hatch.count('lineTo')).toBe(plainBox.count('lineTo') + 2)
  })
})

describe('the items kept at places', () => {
  it('draw a badge with the number on each place that has some, at its top right corner, and none on a hidden layer', () => {
    const d = withItems()
    const r = recorder()
    drawMap(r.ctx, base(d, { itemCounts: new Map([['mrk_a', 3], ['nowhere', 2]]) }))
    expect(r.texts()).toContain('3')
    expect(r.texts()).not.toContain('2')
    const many = recorder()
    drawMap(many.ctx, base(d, { itemCounts: new Map([['mrk_a', 140]]) }))
    expect(many.texts()).toContain('99+')
    const hidden = recorder()
    drawMap(hidden.ctx, base(toggleLayer(d, 'symbols', 'visible')!.draft, { itemCounts: new Map([['mrk_a', 3]]) }))
    expect(hidden.texts()).not.toContain('3')
  })
})

describe('water and roads (ST7)', () => {
  const corner = (x: number, y: number, extra: object = {}) => ({ x, y, smooth: false, hx: null, hy: null, ...extra })
  const land = (...shapes: MapShape[]): MapDraft => {
    const d = draftOf(doc())
    d.layers = [d.layers[0], { id: 'shapes', name: 'Regions and lines', kind: 'shapes', visible: true, locked: false }, ...d.layers.slice(1)]
    d.shapes = shapes
    return d
  }
  const river = (over: Partial<MapShape> = {}): MapShape => ({
    id: 'shp_rv', layerId: 'shapes', type: 'line', points: [corner(1, 5), corner(19, 5)], style: 'solid', color: '#3b6ea5', width: 0.6, fill: null, opacity: 1, pattern: 'solid',
    river: { source: 0.1, mouth: 0.6 }, ...over,
  })
  const road = (over: Partial<MapShape> = {}): MapShape => ({
    id: 'shp_rd', layerId: 'shapes', type: 'line', points: [corner(10, 1), corner(10, 9)], style: 'road', color: '#6b4a2b', width: 0.3, fill: null, opacity: 1, pattern: 'solid', ...over,
  })
  const widths = (r: ReturnType<typeof recorder>, colour: string) => {
    // Every lineWidth set while the stroke was the river's colour, in order.
    const out: number[] = []
    let current = ''
    for (const [name, value] of r.sets) {
      if (name === 'strokeStyle') current = String(value)
      if (name === 'lineWidth' && current === colour) out.push(value as number)
    }
    return out
  }

  it('draws a river widening from its source to its mouth, with banks when it is a ribbon', () => {
    const r = recorder()
    drawMap(r.ctx, base(land(river())))
    const w = widths(r, '#3b6ea5')
    expect(w.length).toBeGreaterThan(3)
    expect(w[0]).toBeLessThan(w[w.length - 1])
    // 0.1 cells at its source and 0.6 at its mouth, 30 pixels a cell.
    expect(w[0]).toBeLessThan(5)
    expect(w[w.length - 1]).toBeGreaterThan(15)
    const ribbon = recorder()
    drawMap(ribbon.ctx, base(land(river({ river: { source: 0.1, mouth: 0.6, ribbon: true } }))))
    expect(ribbon.count('stroke')).toBeGreaterThan(r.count('stroke'))
  })

  it('draws arrows the way it flows only in the Water view, and its rapids and falls always', () => {
    const quiet = recorder()
    drawMap(quiet.ctx, base(land(river())))
    const water = recorder()
    drawMap(water.ctx, base(land(river()), { water: true }))
    expect(water.count('stroke')).toBeGreaterThan(quiet.count('stroke'))
    const marked = recorder()
    drawMap(marked.ctx, base(land(river({ river: { source: 0.4, mouth: 0.6, stretches: [{ id: 'a', start: 0.2, end: 0.5, pace: 'rapids' }, { id: 'b', start: 0.8, end: 0.8, pace: 'falls' }] } }))))
    expect(marked.count('quadraticCurveTo')).toBeGreaterThan(3)
    expect(marked.sets).toEqual(expect.arrayContaining([['strokeStyle', '#ffffff']]))
  })

  it('draws a bridge where a road crosses a river, and the water over it at a ford or where there is nothing', () => {
    const plain = recorder()
    drawMap(plain.ctx, base(land(river(), road({ points: [corner(1, 1), corner(1, 3)] }))))
    expect(plain.fills).not.toContain('#b9b0a2')
    const bridge = recorder()
    drawMap(bridge.ctx, base(land(river(), road())))
    expect(bridge.fills).toContain('#b9b0a2')
    const ford = recorder()
    drawMap(ford.ctx, base(land(river(), road({ road: { surface: 'dirt', crossings: [{ river: 'shp_rv', n: 0, kind: 'ford' }] } }))))
    expect(ford.fills).not.toContain('#b9b0a2')
    expect(ford.fills).toContain('#3b6ea5')
    const none = recorder()
    drawMap(none.ctx, base(land(river(), road({ road: { surface: 'paved', crossings: [{ river: 'shp_rv', n: 0, kind: 'none' }] } }))))
    expect(none.fills).toContain('#3b6ea5')
  })

  it('lays a road with its surface between its edges', () => {
    const paved = recorder()
    drawMap(paved.ctx, base(land(road())))
    const dirt = recorder()
    drawMap(dirt.ctx, base(land(road({ road: { surface: 'dirt' } }))))
    expect(dirt.sets).toEqual(expect.arrayContaining([['strokeStyle', '#c49a62']]))
    expect(paved.sets).not.toEqual(expect.arrayContaining([['strokeStyle', '#c49a62']]))
  })

  it('writes a line\u2019s name along it, letter by letter', () => {
    const r = recorder()
    drawMap(r.ctx, base(land(river({ name: 'Tarrow' }))))
    expect(r.texts().join('')).toContain('Tarrow')
    expect(r.count('rotate')).toBeGreaterThanOrEqual(6)
  })

  it('names a lake with its level in the Water view, and shades its water by depth', () => {
    const lake: MapShape = { ...makeBiomeShape('bio_l', 'terrain', [[4, 2], [16, 2], [16, 8], [4, 8]], 'freshwater', false), name: 'The Mere', lake: { level: 92, x: 10, y: 5 } }
    const d = { ...land(lake), heightRange: 1000 }
    const quiet = recorder()
    const shade = shadeCanvas()
    drawMap(quiet.ctx, base(d, { makeCanvas: shade.make }))
    expect(quiet.texts()).toContain('The Mere')
    const water = recorder()
    drawMap(water.ctx, base(d, { water: true, makeCanvas: shade.make }))
    expect(water.texts()).toContain('The Mere · water at 92 m')
    // The water is flat and darker (black, about a third strong at this depth): no relief on it.
    const [red, alpha] = shade.at(10, 5)
    expect(red).toBe(0)
    expect(alpha).toBeGreaterThan(100)
  })
})
