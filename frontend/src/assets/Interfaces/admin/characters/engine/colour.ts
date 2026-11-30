import type { ModelBlend, ModelColour, ModelContent, ModelGenre, ModelGradDir, ModelHsl, ModelObject, ModelRamp, ModelRampStep, ModelShape, ModelSlot, ModelSwatch, ModelTintKind } from '../../../../../api/types'
import { fromHsl, mix, shade, toHsl } from '../../../writer/characters/portrait/colour'
import { NAME_MAX, SWATCH_NAME_MAX, shapeById, type MakeId, randomId } from '../modelContent'
import { freshFormId } from './formEdit'
import { axesOf, chosenForm, type Choices } from './forms'
import { LIMITS } from './limits'
import { CAST_FILL, type CastKind } from './kinds'
import { isPaintProp, PROPS, type PropKey } from './props'
import { done, fail, type Edit } from './rigEdit'
import { amount, valueOf, type Values } from './rig'
import { FANTASY, REALISTIC, SCIFI, STANDARD_RAMP, standardGenres, standardSlots, starterPalette } from './standardColours'

// Colour. A shape is painted from a colour SLOT (Skin, Hair, Eye...), or has a fixed gray, or neither (the neutral gray every uncoloured model is drawn in). A slot
// holds the admin's default colours and how bright and how opaque a colour in it may be. What a character wears is a choice per slot: a default colour, or a swatch
// of its palette (hue and saturation from the swatch, brightness inside the slot's range). The designer works on a test character whose choices are never saved;
// no choice at all is gray, so a model as saved is a plain grayscale figure. Everything here is pure.

// The choice made for one slot: a default colour of the slot (`colour`) or a swatch of the palette (`swatch`), and optionally the brightness (`l`) and opacity (`a`),
// 0..100, it is set to inside the slot's range. Slice 9f-4: the undertone (`under`; none: neutral) of a slot that has one, and a dye (`dye`, a dye colour of the slot) drawn
// over the natural colour `id`, which stays underneath (for the eyebrows, and Roll back).
export type Undertone = 'cool' | 'warm'
export interface SlotChoice { src: 'colour' | 'swatch'; id: string; l?: number; a?: number; under?: Undertone; dye?: string }
export type SlotChoices = Record<string, SlotChoice>
// The palette in use and what is chosen from it: what colours a shape is drawn with. `forms` are the forms chosen on the test character: a form may change the
// paint of a shape (its slot, its tone), so they belong to the colouring.
// The parts of a slot's colour that objects hold (phase D3a): object id to slot id to the lock. A locked hue, saturation or lightness keeps its value whatever colour is
// chosen for the slot; a free part comes from the colour chosen.
export type HslLocks = Record<string, Record<string, ModelHsl>>
// `values` are the slider values: an authored field (phase D3c) may shift the colour of a shape or the second colour of its gradient, or change how far the gradient reaches.
export interface Colouring { palette: ModelSwatch[]; choices: SlotChoices; forms?: Choices; locks?: HslLocks; values?: Values }
export interface ResolvedColour { h: number; s: number; l: number; a: number; css: string }
export interface Paint { fill: string; opacity: number }
// Everything a shape is painted with (phase 4b): the fill (the colour with its tone and any derived tone), a gradient to another colour, how it blends with what is
// under it, the shapes it is kept inside (`clip`) and that cut a hole in it (`cuts`), whether it is a shading shape (kept inside the base shapes of its object) and
// whether it is a helper (never drawn). `clip` and `cuts` name shapes of this shape's own side: a twin's refer to the twins of what its original's refer to.
export interface PaintLayer extends Paint {
  gradient: { dir: ModelGradDir; end: string; reach?: number; angle?: number } | null
  blend: ModelBlend | null
  clip: string | null
  cuts: string[]
  shading: boolean
  helper: boolean
  // the width of its outline in the model's units (shape editor S3), or null: none (a helper and a shading shape never have one)
  line: number | null
  // a shadow or a light (shape types T1): black or white at the shape's own opacity, drawn above every other shape and kept inside them; null for any other shape
  cast: CastKind | null
}

export const NEUTRAL_GRAY = 50
export const NO_COLOURING: Colouring = { palette: [], choices: {} }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const round2 = (v: number) => Math.round(v * 100) / 100

export const slotsOf = (c: ModelContent): ModelSlot[] => c.slots ?? []
export const genresOf = (c: ModelContent): ModelGenre[] => c.genres ?? []
export const paletteOf = (c: ModelContent): ModelSwatch[] => c.palette ?? []
export const slotById = (c: ModelContent, id: string | null | undefined): ModelSlot | undefined => (id ? slotsOf(c).find(s => s.id === id) : undefined)
export const colourById = (slot: ModelSlot, id: string): ModelColour | undefined => slot.colours.find(k => k.id === id)

// A colour as hue (0..360), saturation and lightness (0..100).
export function hexHsl(hex: string): [number, number, number] {
  const [h, s, l] = toHsl(hex)
  return [Math.round(h * 3600) / 10, Math.round(s * 1000) / 10, Math.round(l * 1000) / 10]
}
export const hslHex = (h: number, s: number, l: number): string => fromHsl(((h % 360) + 360) % 360 / 360, clamp(s, 0, 100) / 100, clamp(l, 0, 100) / 100)
export const grayHex = (l: number): string => hslHex(0, 0, l)
export const isHex = (v: string): boolean => /^#[0-9a-fA-F]{6}$/.test(v)
// A colour drawn from a swatch at a brightness: for the pickers (which show a swatch at an even 50).
export const swatchHex = (sw: ModelSwatch, l = 50): string => hslHex(sw.h, sw.s, l)
// Whether a colour fits a genre (none chosen: every colour fits; a colour with no genres fits every genre).
export const fitsGenre = (k: ModelColour, genre: string | null): boolean => genre === null || k.genres.length === 0 || k.genres.includes(genre)

// What a choice comes to for a slot: hue, saturation, lightness, opacity and the colour as #rrggbb. A default colour keeps its own lightness unless the
// brightness is set; a swatch is at the slot's resting brightness unless it is. Brightness and opacity are held to the slot's ranges. No choice, or a choice
// whose colour or swatch is gone, is a gray at the slot's resting brightness. A dye that is there is drawn in place of the natural colour, and the undertone turns the hue.
export function resolveColour(slot: ModelSlot, choice: SlotChoice | undefined, palette: ModelSwatch[]): ResolvedColour {
  const a = clamp(choice?.a ?? slot.aRest, slot.aMin, slot.aMax) / 100
  const gray = (): ResolvedColour => ({ h: 0, s: 0, l: slot.lRest, a, css: grayHex(slot.lRest) })
  if (!choice) return gray()
  const turn = (h: number) => undertoneHue(h, slot, choice.under)
  if (choice.src === 'colour') {
    const dye = choice.dye ? colourById(slot, choice.dye) : undefined
    const k = colourById(slot, choice.id) ? (dye ?? colourById(slot, choice.id)) : undefined
    if (!k) return gray()
    const [h0, s, own] = hexHsl(k.hex), h = turn(h0)
    if (choice.l === undefined) return { h, s, l: own, a, css: h === h0 ? k.hex.toLowerCase() : hslHex(h, s, own) }
    const l = clamp(choice.l, slot.lMin, slot.lMax)
    return { h, s, l, a, css: hslHex(h, s, l) }
  }
  const sw = palette.find(p => p.id === choice.id)
  if (!sw) return gray()
  const l = clamp(choice.l ?? slot.lRest, slot.lMin, slot.lMax), h = turn(sw.h)
  return { h, s: sw.s, l, a, css: hslHex(h, sw.s, l) }
}

// ---- the undertone and the ramp (slice 9f-4) ----

// The hues a colour turns toward: rose for a cool undertone, gold for a warm one and for a light, red for a shadow.
export const ROSE = 350, GOLD = 45, RED = 0
// A hue turned toward another, by at most `deg` degrees (never past it), the short way round.
export function turnToward(h: number, target: number, deg: number): number {
  if (!deg) return h
  const d = ((((target - h) % 360) + 540) % 360) - 180
  const step = Math.sign(d) * Math.min(Math.abs(d), Math.abs(deg))
  return Math.round((((h + step) % 360) + 360) % 360 * 10) / 10
}
// The hue of a colour with a slot's undertone: Cool toward rose, Warm toward gold, by the slot's degrees (a slot with none, or a neutral choice, leaves it).
export function undertoneHue(h: number, slot: Pick<ModelSlot, 'undertone'>, under: Undertone | undefined): number {
  const deg = slot.undertone ?? 0
  return !deg || !under ? h : turnToward(h, under === 'cool' ? ROSE : GOLD, deg)
}
export const UNDERTONES: Array<{ id: Undertone | null; name: string }> = [{ id: 'cool', name: 'Cool' }, { id: null, name: 'Neutral' }, { id: 'warm', name: 'Warm' }]

// The ramp a slot's colours are lit and shaded by: its own, else the standard one.
export const rampOf = (slot: Pick<ModelSlot, 'ramp'> | null | undefined): ModelRamp => slot?.ramp ?? STANDARD_RAMP
// A colour moved by one step of a ramp, `k` times as far (a shading shape's amount): lighter, more saturated and its hue turned toward the step's hue. A gray (no saturation)
// only gets lighter or darker. The lightness is held to 2..98.
export function rampStep(hex: string, step: ModelRampStep, target: number, k = 1): string {
  const [h, s, l] = hexHsl(hex)
  if (s < 1) return hslHex(h, s, clamp(l + step.l * k, 2, 98))
  return hslHex(turnToward(h, target, step.h * k), clamp(s + step.s * k, 0, 100), clamp(l + step.l * k, 2, 98))
}
export const rampLight = (hex: string, ramp: ModelRamp, k = 1): string => rampStep(hex, ramp.light, GOLD, k)
export const rampShadow = (hex: string, ramp: ModelRamp, k = 1): string => rampStep(hex, ramp.shadow, RED, k)
// The three steps of a colour's ramp, for the pickers and the ramp previews.
export const rampSteps = (hex: string, ramp: ModelRamp): { light: string; base: string; shadow: string } => ({ light: rampLight(hex, ramp), base: hex, shadow: rampShadow(hex, ramp) })
// A colour some steps lighter (+) or darker (-) along a ramp: a shape's Lighter and Darker tones.
export function rampShift(hex: string, ramp: ModelRamp, steps: number): string {
  let out = hex
  for (let i = 0; i < Math.abs(steps); i++) out = steps > 0 ? rampLight(out, ramp) : rampShadow(out, ramp)
  return out
}
// The amounts of a shading shape (or a derived tone) that come to one step of the ramp: a shadow 0.12, a highlight 0.1 (the amounts a new one starts with); a mid tone is half a
// shadow. Any other amount is that much of a step.
export const TINT_DEFAULT = { shadow: 0.12, mid: 0.12, highlight: 0.1 } as const
export function rampTone(hex: string, ramp: ModelRamp, kind: ModelTintKind, t: number): string {
  const k = t / TINT_DEFAULT[kind]
  return kind === 'highlight' ? rampLight(hex, ramp, k) : rampShadow(hex, ramp, kind === 'mid' ? k * 0.5 : k)
}
// The step of a ramp (light, the colour, or shadow) whose lightness is nearest a lightness: how an accent is matched to its main colour.
export function nearestStep(hex: string, ramp: ModelRamp, l: number): { step: 'light' | 'base' | 'shadow'; css: string } {
  const steps = rampSteps(hex, ramp)
  let best: { step: 'light' | 'base' | 'shadow'; css: string } = { step: 'base', css: hex }, far = Math.abs(hexHsl(hex)[2] - l)
  for (const step of ['light', 'shadow'] as const) {
    const d = Math.abs(hexHsl(steps[step])[2] - l)
    if (d < far - 1e-9) { far = d; best = { step, css: steps[step] } }
  }
  return best
}

// Whether a choice names a colour (or a swatch) that is there.
const choiceValid = (slot: ModelSlot, choice: SlotChoice | undefined, palette: ModelSwatch[]): boolean =>
  !!choice && (choice.src === 'colour' ? !!colourById(slot, choice.id) : palette.some(p => p.id === choice.id))

// The same with the parts an object holds: each locked part replaces the part of the chosen colour (the lightness inside the slot's range). A slot with no colour chosen
// stays gray, whatever is locked: the model as saved is a gray figure, and colour comes from a choice.
export function resolveLocked(slot: ModelSlot, choice: SlotChoice | undefined, palette: ModelSwatch[], lock: ModelHsl | undefined): ResolvedColour {
  const r = resolveColour(slot, choice, palette)
  if (!lock || (lock.h === null && lock.s === null && lock.l === null) || !choiceValid(slot, choice, palette)) return r
  const h = lock.h ?? r.h, sat = lock.s ?? r.s, l = clamp(lock.l ?? r.l, slot.lMin, slot.lMax)
  return { h, s: sat, l, a: r.a, css: hslHex(h, sat, l) }
}

// A slot's colour as the figure is drawn in it (slice 9f-4), with whether a colour is chosen (a gray is drawn with the old steps, not the ramp). A slot that follows another
// (eyebrows: hair) and has no colour of its own takes that slot's colour: its natural colour, or the dye too when it takes the dye. An accent is drawn at the step of its ramp
// nearest its main colour's lightness, once both have a colour.
export interface SlotPaint extends ResolvedColour { chosen: boolean }
export function slotColour(c: ModelContent, colouring: Pick<Colouring, 'choices' | 'palette'>, slot: ModelSlot, lock?: ModelHsl): SlotPaint {
  const { choices, palette } = colouring, choice = choices[slot.id]
  if (!choiceValid(slot, choice, palette) && slot.follows) {
    const from = slotById(c, slot.follows), theirs = from ? choices[from.id] : undefined
    if (from && from.id !== slot.id && choiceValid(from, theirs, palette)) {
      const natural = slot.followsDye || !theirs?.dye ? theirs : { ...theirs, dye: undefined }
      return { ...resolveLocked(from, natural, palette, lock), chosen: true }
    }
  }
  const r = resolveLocked(slot, choice, palette, lock), chosen = choiceValid(slot, choice, palette)
  if (chosen && slot.accentOf && slot.accentOf !== slot.id) {
    const main = slotById(c, slot.accentOf), theirs = main ? choices[main.id] : undefined
    if (main && choiceValid(main, theirs, palette)) {
      const step = nearestStep(r.css, rampOf(slot), resolveColour(main, theirs, palette).l)
      if (step.step !== 'base') { const [h, s, l] = hexHsl(step.css); return { ...r, h, s, l, css: step.css, chosen } }
    }
  }
  return { ...r, chosen }
}

// A tone of a colour along the ramp when a colour is chosen, else with the old steps (the gray figure as saved looks as it always has).
const toneOf = (hex: string, steps: number, ramp: ModelRamp | null) => (ramp ? rampShift(hex, ramp, steps) : toneShift(hex, steps))
const tintOf = (hex: string, kind: ModelTintKind, t: number, ramp: ModelRamp | null) => (ramp ? rampTone(hex, ramp, kind, t) : toneHex(hex, kind, t))

// ---- tones: a shadow, a mid tone, a highlight, and a step lighter or darker (the old portrait engine's arithmetic) ----

// A tone of a colour: a shadow is the portrait's shade, a mid tone half of it, a highlight a mix with white.
export const toneHex = (hex: string, kind: ModelTintKind, t: number): string => (kind === 'shadow' ? shade(hex, t) : kind === 'mid' ? shade(hex, t * 0.5) : mix(hex, '#ffffff', t))
// A step lighter (+) or darker (-) than a colour: lightness + 9 or - 12 per step, held to 2..98.
export function toneShift(hex: string, steps: number): string {
  if (!steps) return hex
  const [h, s, l] = hexHsl(hex)
  return hslHex(h, s, clamp(l + (steps > 0 ? 9 : -12) * Math.abs(steps), 2, 98))
}

// ---- where a shape gets its paint ----

// What the paint walk needs to know about a model, found once per content (content is never changed in place).
interface PaintIndex { shapes: Map<string, ModelShape>; owner: Map<string, ModelObject>; twin: Map<string, string>; copies: Map<string, string>; marks: Map<string, string> }
const indexes = new WeakMap<ModelContent, PaintIndex>()
function paintIndex(c: ModelContent): PaintIndex {
  const found = indexes.get(c)
  if (found) return found
  const shapes = new Map(c.shapes.map(s => [s.id, s])), owner = new Map<string, ModelObject>()
  for (const o of c.objects) for (const id of o.shapes) if (!owner.has(id)) owner.set(id, o)
  // an original's twin, and the shape a member has for each shape of its template
  const twin = new Map<string, string>(), copies = new Map<string, string>()
  for (const s of c.shapes) {
    if (s.mirrorOf && !twin.has(s.mirrorOf)) twin.set(s.mirrorOf, s.id)
    const member = s.copyOf ? owner.get(s.id) : undefined
    if (s.copyOf && member) copies.set(`${s.copyOf}|${member.id}`, s.id)
  }
  // a mark of a pattern (phase D4) is kept inside the pattern's base: shape id to base id
  const marks = new Map<string, string>()
  for (const p of c.patterns ?? []) for (const m of p.marks) if (!marks.has(m)) marks.set(m, p.base)
  const made = { shapes, owner, twin, copies, marks }
  indexes.set(c, made)
  return made
}

// One step from a shape to the shape whose paint it takes: a twin follows its original, a shape of a class member the template's shape (under the member's choice).
interface Hop { kind: 'twin' | 'copy'; member?: string }
export interface PaintOrigin { shape: ModelShape; hops: Hop[] }

// The shape whose paint fields a shape uses: itself when it has a slot or a fixed gray of its own (or nothing to follow), else the shape it copies, and so on.
export function paintOrigin(c: ModelContent, shape: ModelShape): PaintOrigin {
  const ix = paintIndex(c), hops: Hop[] = []
  let cur = shape
  while (hops.length < 4 && !cur.slot && (cur.gray === null || cur.gray === undefined)) {
    // a clone (Z4) is painted as its original
    const from = cur.mirrorOf ?? cur.copyOf ?? cur.cloneOf, next = from ? ix.shapes.get(from) : undefined
    if (!next) break
    const home = ix.owner.get(cur.id)
    hops.push(cur.mirrorOf ? { kind: 'twin' } : { kind: 'copy', member: home?.classOf ? home.id : undefined })
    cur = next
  }
  return { shape: cur, hops }
}

// A shape named from the origin's side, as it is on the painted shape's side: through a twin, the twin of what it names (or the original, if it names a twin; a
// shape on the middle line, with no twin, stays); through a member, the member's own shape for it.
function mapRef(ix: PaintIndex, hops: Hop[], id: string): string {
  let t = id
  for (let i = hops.length - 1; i >= 0; i--) {
    const h = hops[i]
    if (h.kind === 'twin') t = ix.twin.get(t) ?? ix.shapes.get(t)?.mirrorOf ?? t
    else if (h.member) t = ix.copies.get(`${t}|${h.member}`) ?? t
  }
  return t
}

// The look the chosen forms give a shape's paint: the first axis (in order) of the origin's object whose chosen form has one for it wins. A shape of a class member
// takes the template's forms under the member's own choice.
function lookFor(ix: PaintIndex, origin: PaintOrigin, forms: Choices) {
  const home = ix.owner.get(origin.shape.id)
  if (!home) return undefined
  const via = [...origin.hops].reverse().find(h => h.kind === 'copy')
  for (const axis of axesOf(home)) {
    const look = chosenForm(home, axis, forms, via?.member ?? home.id)?.looks?.find(l => l.shape === origin.shape.id)
    if (look) return look
  }
  return undefined
}

// The paint fields a shape would carry if it stood on its own: used when a twin or a member stops following (the pair is broken, the member detached).
export function bakedPaint(c: ModelContent, shape: ModelShape): Pick<ModelShape, 'slot' | 'gray' | 'tone' | 'derive' | 'shade' | 'grad' | 'blend' | 'clip' | 'cut' | 'helper' | 'round'> {
  const ix = paintIndex(c), origin = paintOrigin(c, shape), o = origin.shape
  const slot = o.slot ?? null
  return {
    slot, gray: slot ? null : o.gray ?? null, tone: o.tone ?? 0, derive: o.derive ?? null, shade: o.shade ?? null, grad: o.grad ?? null, blend: o.blend ?? null,
    // a mark of a pattern is kept inside the pattern's base, which a shape that stops following it keeps being (it is no longer a mark)
    clip: o.clip ? mapRef(ix, origin.hops, o.clip) : ix.marks.has(o.id) ? mapRef(ix, origin.hops, ix.marks.get(o.id)!) : null, cut: (o.cut ?? []).map(t => mapRef(ix, origin.hops, t)), helper: o.helper === true,
    round: roundedLike(ix, shape),
  }
}

// The radius a shape is rounded to, as it would be if it stood on its own: that of the shape it mirrors or follows (the corners are rounded the same whatever its paint).
function roundedLike(ix: PaintIndex, shape: ModelShape): number {
  let cur = shape
  for (let i = 0; i < 4; i++) {
    const next = cur.mirrorOf ? ix.shapes.get(cur.mirrorOf) : cur.copyOf && cur.pts.length < 3 ? ix.shapes.get(cur.copyOf) : undefined
    if (!next) break
    cur = next
  }
  return cur.round ?? 0
}

// Where a shape gets its colour: its own slot, else its own fixed gray, else (a twin, a shape that follows the template's) the shape it copies.
export function paintSource(c: ModelContent, shape: ModelShape, depth = 0): { slot: ModelSlot | null; gray: number | null } {
  if (shape.slot) return { slot: slotById(c, shape.slot) ?? null, gray: null }
  if (shape.gray !== null && shape.gray !== undefined) return { slot: null, gray: shape.gray }
  const from = shape.mirrorOf ?? shape.copyOf
  const next = from && depth < 4 ? shapeById(c, from) : undefined
  return next ? paintSource(c, next, depth + 1) : { slot: null, gray: null }
}

// ---- authored fields that change paint (phase D3c) ----

// What the fields that fade, shift or reshape the paint of a shape come to: the shifts of hue (degrees), saturation and lightness (points) of its colour and of the second colour
// of its gradient, how far the gradient reaches and how much it blends (percent; 100 at rest) and how far a linear gradient is turned (degrees). A field of a whole shape counts
// for that shape (and for a twin or a member shape that follows it), a field of a whole object for every shape of that object.
export interface PaintShift { hue: number; sat: number; light: number; gradHue: number; gradSat: number; gradLight: number; reach: number; blend: number; dir: number; any: boolean }
const NO_SHIFT: PaintShift = { hue: 0, sat: 0, light: 0, gradHue: 0, gradSat: 0, gradLight: 0, reach: 100, blend: 100, dir: 0, any: false }

const paintFields = new WeakMap<ModelContent, boolean>()
const hasPaintFields = (c: ModelContent): boolean => {
  let found = paintFields.get(c)
  if (found === undefined) { found = c.ranges.some(r => r.drives.some(d => d.kind === 'prop' && isPaintProp(d.prop))); paintFields.set(c, found) }
  return found
}

function paintShift(c: ModelContent, values: Values | undefined, ix: PaintIndex, shapeIds: string[]): PaintShift {
  if (!values || !hasPaintFields(c)) return NO_SHIFT
  const shapes = new Set(shapeIds), objects = new Set<string>()
  for (const id of shapeIds) { const o = ix.owner.get(id); if (o) { objects.add(o.id); if (o.mirrorOf) objects.add(o.mirrorOf) } }
  const out = { ...NO_SHIFT }
  for (const r of c.ranges) {
    for (const d of r.drives) {
      if (d.kind !== 'prop' || !isPaintProp(d.prop)) continue
      if (!((d.feature === 'shape' && d.shape && shapes.has(d.shape)) || (d.feature === 'object' && d.id && objects.has(d.id)))) continue
      const spec = PROPS[d.prop as PropKey], a = amount(r, d, valueOf(r, values), spec.rest) - spec.rest
      if (Math.abs(a) < 1e-9) continue
      out.any = true
      if (d.prop === 'fillHue') out.hue += a
      else if (d.prop === 'fillSat') out.sat += a
      else if (d.prop === 'fillLight') out.light += a
      else if (d.prop === 'gradHue') out.gradHue += a
      else if (d.prop === 'gradSat') out.gradSat += a
      else if (d.prop === 'gradLight') out.gradLight += a
      else if (d.prop === 'gradReach') out.reach += a
      else if (d.prop === 'gradBlend') out.blend += a
      else if (d.prop === 'gradDir') out.dir += a
    }
  }
  out.reach = clamp(out.reach, 0, 200); out.blend = clamp(out.blend, 0, 100)
  return out
}

// A colour with its hue turned and its saturation and lightness moved, the lightness held inside a slot's brightness range (a colour already outside it is not pushed further out).
export function shiftColour(hex: string, hue: number, sat: number, light: number, slot?: Pick<ModelSlot, 'lMin' | 'lMax'> | null): string {
  if (!hue && !sat && !light) return hex
  const [h, s, l] = hexHsl(hex), lo = Math.min(slot?.lMin ?? 0, l), hi = Math.max(slot?.lMax ?? 100, l)
  return hslHex(h + hue, clamp(s + sat, 0, 100), clamp(l + light, lo, hi))
}

// Everything a shape is painted with. The paint fields (tone, derived tone, shading, gradient, blend, clip, cut-outs, helper) come from the shape the paint walk ends
// at, whose slot or fixed gray is the one used; the forms the colouring chooses may change that shape's slot, gray and tone.
export function paintLayer(c: ModelContent, colouring: Colouring, shape: ModelShape): PaintLayer {
  // a shadow or a light is black or white, see-through by its own opacity, with no outline, gradient or blend (shape types T1)
  if (shape.kind === 'shadow' || shape.kind === 'light') return { fill: CAST_FILL[shape.kind], opacity: shape.op, gradient: null, blend: null, clip: null, cuts: [], shading: false, helper: false, line: null, cast: shape.kind }
  const ix = paintIndex(c), origin = paintOrigin(c, shape), o = origin.shape
  const forms = colouring.forms ?? {}
  const look = Object.keys(forms).length > 0 ? lookFor(ix, origin, forms) : undefined
  let slot: ModelSlot | null, gray: number | null
  if (look?.slot) { slot = slotById(c, look.slot) ?? null; gray = null }
  else if (look && look.gray !== null && look.gray !== undefined) { slot = null; gray = look.gray }
  else if (o.slot) { slot = slotById(c, o.slot) ?? null; gray = null }
  else { slot = null; gray = o.gray ?? null }
  const tone = look?.tone ?? o.tone ?? 0
  // the parts of the colour the shape's own object holds
  const held = colouring.locks?.[ix.owner.get(shape.id)?.id ?? '']
  let css: string, alpha = 1, ramp: ModelRamp | null = null
  if (slot) {
    const r = slotColour(c, colouring, slot, held?.[slot.id])
    css = r.css; alpha = r.a
    // slice 9f-4: a chosen colour's tones come from the slot's ramp
    if (r.chosen) ramp = rampOf(slot)
  } else css = grayHex(gray ?? NEUTRAL_GRAY)
  // authored fields may shift the colour itself (after the parts an object holds), and shape what the gradient does
  const shift = paintShift(c, colouring.values, ix, shape.id === o.id ? [o.id] : [shape.id, o.id])
  if (shift.any) css = shiftColour(css, shift.hue, shift.sat, shift.light, slot)
  // a shading shape is a tone of its slot's colour; any other shape is the colour a step lighter or darker, and perhaps a tone of that
  const shading = !!o.shade
  let fill = o.shade ? tintOf(css, o.shade.kind, o.shade.t, ramp) : toneOf(css, tone, ramp)
  if (!o.shade && o.derive) fill = tintOf(fill, o.derive.kind, o.derive.t, ramp)
  let gradient: PaintLayer['gradient'] = null
  if (o.grad && !shading) {
    const to = o.grad.to ? slotById(c, o.grad.to) : undefined
    let end = to ? slotColour(c, colouring, to, held?.[to.id]).css : toneOf(fill, -1, ramp)
    end = shiftColour(end, shift.gradHue, shift.gradSat, shift.gradLight, to)
    if (shift.blend < 100) end = mix(fill, end, shift.blend / 100)
    gradient = { dir: o.grad.dir, end, ...(shift.reach !== 100 ? { reach: shift.reach } : {}), ...(shift.dir !== 0 && o.grad.dir !== 'radial' ? { angle: shift.dir } : {}) }
  }
  // a mark of a pattern (phase D4) is kept inside the pattern's base unless it is clipped to something of its own
  const clip = o.clip ? mapRef(ix, origin.hops, o.clip) : ix.marks.has(o.id) ? mapRef(ix, origin.hops, ix.marks.get(o.id)!) : null
  const cuts = [...new Set((o.cut ?? []).map(t => mapRef(ix, origin.hops, t)))].filter(t => t !== shape.id)
  return { fill, opacity: slot ? round2(shape.op * alpha) : shape.op, gradient, blend: o.blend ?? null, clip: clip === shape.id ? null : clip, cuts, shading, helper: o.helper === true, line: shading || o.helper ? null : o.outline ?? null, cast: null }
}

// The fill and opacity a shape is drawn with: its shape's own opacity times the opacity the colour has.
export function paintOf(c: ModelContent, colouring: Colouring, shape: ModelShape): Paint {
  const { fill, opacity } = paintLayer(c, colouring, shape)
  return { fill, opacity }
}

// The slot a shape is painted from, as the Colour tab shows it (own or inherited), and whether it is the shape's own.
export const slotOfShape = (c: ModelContent, shape: ModelShape): ModelSlot | null => paintSource(c, shape).slot

// How many slots have a colour chosen that is not gray: for the toolbar's count of what is off rest.
export const chosenCount = (c: ModelContent, choices: SlotChoices): number => Object.keys(choices).filter(id => slotById(c, id)).length

// ---- the slots, default colours, genres and the starter palette of a model ----

const clean = (name: string, max: number) => name.trim().slice(0, max)
const mapSlot = (c: ModelContent, id: string, change: (s: ModelSlot) => ModelSlot): ModelContent => ({ ...c, slots: slotsOf(c).map(s => (s.id === id ? change(s) : s)) })

export function addSlot(c: ModelContent, name: string, make: MakeId = randomId): Edit & { slotId?: string } {
  if (slotsOf(c).length >= LIMITS.slotsMax) return fail(`A model may have at most ${LIMITS.slotsMax} colour slots.`)
  const id = freshFormId(slotsOf(c).map(s => s.id), 'k', make)
  const slot: ModelSlot = { id, name: clean(name, NAME_MAX) || 'Colour', lMin: 10, lRest: 50, lMax: 90, aMin: 100, aRest: 100, aMax: 100, colours: [] }
  return { ...done({ ...c, slots: [...slotsOf(c), slot] }), slotId: id }
}

export const renameSlot = (c: ModelContent, id: string, name: string): ModelContent => mapSlot(c, id, s => ({ ...s, name }))

export type SlotKey = 'lMin' | 'lRest' | 'lMax' | 'aMin' | 'aRest' | 'aMax'
// One step of a number of a slot's ranges (brightness 2, opacity 5; a big step 10 and 20): the smallest never passes the resting value, the largest never falls
// under it, and they stay inside 0..100.
export function stepSlot(c: ModelContent, id: string, key: SlotKey, dir: 1 | -1, big = false): ModelContent {
  return mapSlot(c, id, s => {
    const bright = key.startsWith('l'), step = (bright ? 2 : 5) * (big ? 5 : 1)
    const lo = key.endsWith('Min') ? 0 : key.endsWith('Rest') ? s[bright ? 'lMin' : 'aMin'] : s[bright ? 'lRest' : 'aRest']
    const hi = key.endsWith('Max') ? 100 : key.endsWith('Rest') ? s[bright ? 'lMax' : 'aMax'] : s[bright ? 'lRest' : 'aRest']
    return { ...s, [key]: clamp(s[key] + dir * step, lo, hi) }
  })
}

// A record without one key (the same record when the key is not there).
const without = <V,>(rec: Record<string, V> | undefined, key: string): Record<string, V> | undefined => {
  if (!rec || !(key in rec)) return rec
  const { [key]: _gone, ...rest } = rec
  return rest
}

// A slot without some of its optional settings.
const withoutKeys = (s: ModelSlot, keys: Array<keyof ModelSlot>): ModelSlot => Object.fromEntries(Object.entries(s).filter(([k]) => !keys.includes(k as keyof ModelSlot))) as unknown as ModelSlot

// A slot goes: the shapes painted from it are left with no slot (gray), and no object, style or variant keeps a lock or a pick for it.
export function removeSlot(c: ModelContent, id: string): Edit {
  if (!slotById(c, id)) return fail('There is no such colour slot.')
  return done({
    // a slot that followed it, or was its accent, no longer does
    ...c, slots: slotsOf(c).filter(s => s.id !== id).map(s => (s.follows === id || s.accentOf === id ? withoutKeys(s, s.follows === id ? ['follows', 'followsDye'] : ['accentOf']) : s)),
    ...(c.presets ? { presets: c.presets.map(p => (p.hsl?.[id] || p.picks?.[id] ? { ...p, hsl: without(p.hsl, id), picks: without(p.picks, id) } : p)) } : {}),
    shapes: c.shapes.map(s => (s.slot === id || s.grad?.to === id ? { ...s, slot: s.slot === id ? null : s.slot, grad: s.grad?.to === id ? { ...s.grad, to: null } : s.grad } : s)),
    objects: c.objects.map(o => {
      const unlocked = o.hsl?.[id] ? { ...o, hsl: without(o.hsl, id) } : o
      return (o.axes ?? []).some(a => a.options.some(f => (f.looks ?? []).some(l => l.slot === id)))
        ? { ...unlocked, axes: (o.axes ?? []).map(a => ({ ...a, options: a.options.map(f => ({ ...f, looks: (f.looks ?? []).flatMap(l => (l.slot !== id ? [l] : l.tone != null ? [{ ...l, slot: null }] : [])) })) })) } : unlocked
    }),
  })
}

export function addColour(c: ModelContent, slotId: string, hex = '#808080', make: MakeId = randomId): Edit & { colourId?: string } {
  const slot = slotById(c, slotId)
  if (!slot) return fail('There is no such colour slot.')
  if (slot.colours.length >= LIMITS.coloursMax) return fail(`A slot may have at most ${LIMITS.coloursMax} default colours.`)
  const id = freshFormId(slot.colours.map(k => k.id), 'c', make)
  return { ...done(mapSlot(c, slotId, s => ({ ...s, colours: [...s.colours, { id, name: '', hex: isHex(hex) ? hex.toLowerCase() : '#808080', genres: [] }] }))), colourId: id }
}

const mapColour = (c: ModelContent, slotId: string, id: string, change: (k: ModelColour) => ModelColour): ModelContent => mapSlot(c, slotId, s => ({ ...s, colours: s.colours.map(k => (k.id === id ? change(k) : k)) }))
export const renameColour = (c: ModelContent, slotId: string, id: string, name: string): ModelContent => mapColour(c, slotId, id, k => ({ ...k, name }))
export const setColourHex = (c: ModelContent, slotId: string, id: string, hex: string): ModelContent => (isHex(hex) ? mapColour(c, slotId, id, k => ({ ...k, hex: hex.toLowerCase() })) : c)
// The genres a colour fits: switched on or off one at a time (all off: it fits every genre).
export const toggleColourGenre = (c: ModelContent, slotId: string, id: string, genreId: string): ModelContent => mapColour(c, slotId, id, k => ({ ...k, genres: k.genres.includes(genreId) ? k.genres.filter(g => g !== genreId) : [...k.genres, genreId] }))
// A default colour goes: a variant that picked it picks nothing for the slot any more.
export const removeColour = (c: ModelContent, slotId: string, id: string): ModelContent => {
  const next = mapSlot(c, slotId, s => ({ ...s, colours: s.colours.filter(k => k.id !== id) }))
  return next.presets?.some(p => p.picks?.[slotId] === id) ? { ...next, presets: next.presets.map(p => (p.picks?.[slotId] === id ? { ...p, picks: without(p.picks, slotId) } : p)) } : next
}

export function addGenre(c: ModelContent, name: string, make: MakeId = randomId): Edit & { genreId?: string } {
  if (genresOf(c).length >= LIMITS.genresMax) return fail(`A model may have at most ${LIMITS.genresMax} genres.`)
  const id = freshFormId(genresOf(c).map(g => g.id), 'g', make)
  return { ...done({ ...c, genres: [...genresOf(c), { id, name: clean(name, SWATCH_NAME_MAX) || 'Genre' }] }), genreId: id }
}
export const renameGenre = (c: ModelContent, id: string, name: string): ModelContent => ({ ...c, genres: genresOf(c).map(g => (g.id === id ? { ...g, name } : g)) })
// A genre goes: colours that fitted it no longer name it (one left with no genre fits every genre), and no slot keeps a chance for it.
export const removeGenre = (c: ModelContent, id: string): ModelContent => ({
  ...c, genres: genresOf(c).filter(g => g.id !== id), slots: slotsOf(c).map(s => withChances({ ...s, colours: s.colours.map(k => (k.genres.includes(id) ? { ...k, genres: k.genres.filter(g => g !== id) } : k)) }, g => (g === id ? null : g))),
  // an axis that was rolled only in that genre is rolled in any (a genre that is gone cannot be matched)
  objects: c.objects.map(o => ((o.axes ?? []).some(a => a.genres?.includes(id)) ? { ...o, axes: o.axes!.map(a => (a.genres?.includes(id) ? { ...a, genres: a.genres.filter(g => g !== id) } : a)) } : o)),
})

// A slot's chances with each genre id renamed, or dropped (null); a chance map left empty goes.
function withChances(s: ModelSlot, rename: (genreId: string) => string | null): ModelSlot {
  const map = (m: Record<string, number> | undefined) => {
    const out: Record<string, number> = {}
    for (const [g, v] of Object.entries(m ?? {})) { const to = rename(g); if (to !== null && !(to in out)) out[to] = v }
    return out
  }
  if (!s.chance && !s.dyeChance) return s
  const chance = map(s.chance), dyeChance = map(s.dyeChance)
  return { ...withoutKeys(s, ['chance', 'dyeChance']), ...(Object.keys(chance).length ? { chance } : {}), ...(Object.keys(dyeChance).length ? { dyeChance } : {}) }
}

// ---- the genres of an older model (slice 9f-4) ----

// The genres before slice 9f-4: Fiction, Fantasy and Non-fiction.
export const OLD_FICTION = 'g_fiction', OLD_NONFICTION = 'g_nonfiction'
export const REALISTIC_GENRE = REALISTIC
export const hasOldGenres = (c: ModelContent): boolean => genresOf(c).some(g => g.id === OLD_FICTION || g.id === OLD_NONFICTION)
// An older model's genres brought up to date: Fiction becomes Realistic (keeping a name of the admin's own), Non-fiction goes (colours and axes that named it then name what else
// they did, or fit every genre) and Sci-fi is added when there is room. A model without the old genres is left as it is.
export function upgradeGenres(c: ModelContent): ModelContent {
  if (!hasOldGenres(c)) return c
  const has = new Set(genresOf(c).map(g => g.id))
  const rename = (g: string): string | null => (g === OLD_NONFICTION ? null : g === OLD_FICTION ? REALISTIC : g)
  const ids = (list: string[]) => [...new Set(list.flatMap(g => { const to = rename(g); return to === null ? [] : [to] }))]
  let genres: ModelGenre[] = genresOf(c).flatMap(g => g.id === OLD_NONFICTION ? [] : g.id === OLD_FICTION ? (has.has(REALISTIC) ? [] : [{ id: REALISTIC, name: g.name.trim() === 'Fiction' ? 'Realistic' : g.name }]) : [g])
  if (!genres.some(g => g.id === SCIFI) && genres.length < LIMITS.genresMax) {
    const at = genres.findIndex(g => g.id === FANTASY)
    const scifi = standardGenres().find(g => g.id === SCIFI)!
    genres = at < 0 ? [...genres, scifi] : [...genres.slice(0, at + 1), scifi, ...genres.slice(at + 1)]
  }
  return {
    ...c, genres,
    slots: slotsOf(c).map(s => withChances({ ...s, colours: s.colours.map(k => (k.genres.some(g => g === OLD_FICTION || g === OLD_NONFICTION) ? { ...k, genres: ids(k.genres) } : k)) }, rename)),
    objects: c.objects.map(o => ((o.axes ?? []).some(a => a.genres?.some(g => g === OLD_FICTION || g === OLD_NONFICTION)) ? { ...o, axes: o.axes!.map(a => (a.genres ? { ...a, genres: ids(a.genres) } : a)) } : o)),
  }
}

// ---- a slot's palette settings (slice 9f-4) ----

const num = (v: number, lo: number, hi: number) => Math.round(clamp(v, lo, hi))
// The degrees Cool and Warm turn the slot's colours: 0 switches the undertone off.
export const setUndertone = (c: ModelContent, id: string, degrees: number): ModelContent =>
  mapSlot(c, id, s => (num(degrees, 0, 30) ? { ...s, undertone: num(degrees, 0, 30) } : withoutKeys(s, ['undertone'])))
// One step of a part of the slot's ramp (lightness and saturation 1 point, the hue 1 degree; a big step 5), starting from the standard ramp when the slot has none of its own.
export function stepRamp(c: ModelContent, id: string, which: 'light' | 'shadow', part: keyof ModelRampStep, dir: 1 | -1, big = false): ModelContent {
  return mapSlot(c, id, s => {
    const r = rampOf(s), step = r[which], by = dir * (big ? 5 : 1)
    const next = { ...step, [part]: part === 'h' ? num(step.h + by, 0, 30) : num(step[part] + by, -40, 40) }
    return { ...s, ramp: { light: { ...r.light }, shadow: { ...r.shadow }, [which]: next } }
  })
}
// The slot's ramp back to the standard one.
export const resetRamp = (c: ModelContent, id: string): ModelContent => mapSlot(c, id, s => withoutKeys(s, ['ramp']))
// How often, in percent, Roll takes a colour made only for a genre (`chance`) or a dye (`dyeChance`) in that genre: one step (1, a big step 10), or none (null: any colour that
// fits, evenly; no dyes).
export function setChance(c: ModelContent, id: string, field: 'chance' | 'dyeChance', genreId: string, value: number | null): ModelContent {
  return mapSlot(c, id, s => {
    const rest = { ...(s[field] ?? {}) }
    if (value === null) delete rest[genreId]
    else rest[genreId] = num(value, 0, 100)
    return Object.keys(rest).length ? { ...s, [field]: rest } : withoutKeys(s, [field])
  })
}
export const stepChance = (c: ModelContent, id: string, field: 'chance' | 'dyeChance', genreId: string, dir: 1 | -1, big = false): ModelContent =>
  setChance(c, id, field, genreId, (slotById(c, id)?.[field]?.[genreId] ?? 0) + dir * (big ? 10 : 1))
// The slot whose colour this one takes while it has none of its own (null: none), and whether it takes that slot's dye too.
export function setFollows(c: ModelContent, id: string, follows: string | null): Edit {
  if (follows !== null && (follows === id || !slotById(c, follows))) return fail('A slot can follow another slot of the model, not itself.')
  if (follows !== null && slotById(c, follows)?.follows === id) return fail('Two slots cannot follow each other.')
  return done(mapSlot(c, id, s => (follows ? { ...s, follows } : withoutKeys(s, ['follows', 'followsDye']))))
}
export const setFollowsDye = (c: ModelContent, id: string, on: boolean): ModelContent => mapSlot(c, id, s => (on ? { ...s, followsDye: true } : withoutKeys(s, ['followsDye'])))
// The slot this one is the accent of (null: none): rolled with it as a colour scheme, drawn at the step of its ramp nearest that slot's lightness.
export function setAccentOf(c: ModelContent, id: string, main: string | null): Edit {
  if (main !== null && (main === id || !slotById(c, main))) return fail('A slot can be the accent of another slot of the model, not of itself.')
  if (main !== null && slotById(c, main)?.accentOf === id) return fail('Two slots cannot be the accent of each other.')
  return done(mapSlot(c, id, s => (main ? { ...s, accentOf: main } : withoutKeys(s, ['accentOf']))))
}
// A default colour is a dye or a natural colour.
export const setColourDye = (c: ModelContent, slotId: string, id: string, on: boolean): ModelContent =>
  mapColour(c, slotId, id, k => { if (on) return { ...k, dye: true }; const { dye: _dye, ...rest } = k; return rest })

// The colours of a slot Roll and the pickers offer in a genre: the natural ones, and the dyes.
export const naturalColours = (slot: ModelSlot, genre: string | null): ModelColour[] => slot.colours.filter(k => !k.dye && fitsGenre(k, genre))
export const dyeColours = (slot: ModelSlot, genre: string | null): ModelColour[] => slot.colours.filter(k => k.dye === true && fitsGenre(k, genre))
// How often, in percent, Roll draws a dye in a genre (no genre: the smallest chance set; none set: never).
export function dyeChanceFor(slot: ModelSlot, genre: string | null): number {
  const set = slot.dyeChance ?? {}
  if (genre !== null) return set[genre] ?? 0
  const all = Object.values(set)
  return all.length ? Math.min(...all) : 0
}

// The standard genres, slots and starter palette, added where the model has none of them (an older model, or one whose slots were deleted): existing ones are kept. An older
// model's genres are brought up to date first.
export function addStandardSlots(model: ModelContent): Edit {
  const c = upgradeGenres(model)
  const genreIds = new Set(genresOf(c).map(g => g.id)), slotIds = new Set(slotsOf(c).map(s => s.id))
  const genres = [...genresOf(c), ...standardGenres().filter(g => !genreIds.has(g.id))]
  const slots = [...slotsOf(c), ...standardSlots().filter(s => !slotIds.has(s.id))]
  if (genres.length > LIMITS.genresMax || slots.length > LIMITS.slotsMax) return fail('The model has too many genres or colour slots to add the standard ones.')
  return done({ ...c, genres, slots, palette: paletteOf(c).length ? paletteOf(c) : starterPalette() })
}

// The test palette becomes the model's starter palette.
export const setStarterPalette = (c: ModelContent, palette: ModelSwatch[]): ModelContent => ({ ...c, palette: palette.map(p => ({ ...p })) })

// ---- a palette (the model's starter palette or the test palette), as a list ----

export function addSwatch(palette: ModelSwatch[], make: MakeId = randomId): { palette: ModelSwatch[]; id?: string; reason?: string } {
  if (palette.length >= LIMITS.paletteMax) return { palette, reason: `A palette may have at most ${LIMITS.paletteMax} swatches.` }
  const id = freshFormId(palette.map(p => p.id), 'k', make)
  const last = palette[palette.length - 1]
  return { palette: [...palette, { id, name: `Swatch ${palette.length + 1}`, h: last ? (last.h + 150) % 360 : 24, s: 50 }], id }
}
export const setSwatch = (palette: ModelSwatch[], id: string, change: Partial<Pick<ModelSwatch, 'h' | 's' | 'name'>>): ModelSwatch[] =>
  palette.map(p => (p.id === id ? { ...p, ...change, h: Math.round(clamp(change.h ?? p.h, 0, 359)), s: Math.round(clamp(change.s ?? p.s, 0, 100)) } : p))
// A swatch goes (the last one stays): every slot that was using it falls back to gray.
export function removeSwatch(palette: ModelSwatch[], choices: SlotChoices, id: string): { palette: ModelSwatch[]; choices: SlotChoices } {
  if (palette.length <= 1) return { palette, choices }
  return { palette: palette.filter(p => p.id !== id), choices: Object.fromEntries(Object.entries(choices).filter(([, ch]) => !(ch.src === 'swatch' && ch.id === id))) }
}

// ---- random colours ----

export type Rng = () => number
const pick = <T,>(list: T[], rng: Rng): T => list[Math.min(list.length - 1, Math.floor(rng() * list.length))]

// A random palette: five swatches, hues a step of 40 to 100 degrees apart, moderate saturation.
export function randomPalette(rng: Rng, count = 5): ModelSwatch[] {
  let h = Math.floor(rng() * 360)
  return Array.from({ length: count }, (_, i) => {
    const sw: ModelSwatch = { id: `k${i + 1}`, name: `Swatch ${i + 1}`, h: h % 360, s: 28 + Math.floor(rng() * 45) }
    h += 40 + Math.floor(rng() * 61)
    return sw
  })
}

// How the clothes' accent is rolled with them (slice 9f-4): a related colour (a near hue), a complementary one (across the wheel), or a neutral with a colour (one of the two
// is a neutral). None: Roll picks one of the three.
export type Scheme = 'related' | 'complementary' | 'neutral'
export const SCHEMES: Array<{ id: Scheme; name: string; note: string }> = [
  { id: 'related', name: 'Related', note: 'a near hue' },
  { id: 'complementary', name: 'Complementary', note: 'across the colour wheel' },
  { id: 'neutral', name: 'Neutral + one', note: 'one of the two is a neutral' },
]

export interface RollOptions {
  genre?: string | null
  // slots whose choice stays as it is
  keep?: ReadonlySet<string>
  // the stress previews: brightness and opacity at the smallest or the largest of each slot's range
  extreme?: 'min' | 'max' | null
  // how an accent is rolled with its main colour (none: any of the three)
  scheme?: Scheme | null
}
// Slots that always take a default colour (a skin or an eye in a colour of the palette would look wrong most of the time).
const NATURAL = /skin|eye/i

// A neutral (a gray, a cream, a near black or white), and how far apart two hues are.
export const isNeutral = (h: { s: number; l: number }): boolean => h.s < 26 || h.l >= 88 || h.l <= 15
const hueGap = (a: number, b: number) => { const d = Math.abs(((a - b) % 360 + 360) % 360); return Math.min(d, 360 - d) }
// Whether a colour goes with a main colour in a scheme.
export function fitsScheme(scheme: Scheme, main: { h: number; s: number; l: number }, other: { h: number; s: number; l: number }): boolean {
  const a = isNeutral(main), b = isNeutral(other)
  if (scheme === 'neutral') return a !== b
  if (a || b) return false
  return scheme === 'related' ? hueGap(main.h, other.h) <= 50 : hueGap(main.h, other.h) >= 130
}

// A random choice for every slot not kept: 70% a default colour that fits the genre (always, for a skin or an eye, or when the palette is empty), else a swatch
// at a brightness from the middle half of the slot's range. A slot with nothing to choose from (no fitting colour, no swatch) is left gray.
// Slice 9f-4: a slot with a chance for the genre takes a colour made only for that genre that often, else one for every genre; a dye is drawn over the natural colour by the
// slot's dye chance (a slot with dyes takes no swatch); an undertone is picked (cool, neutral, warm) for a slot that has one; a slot that follows another and has no colour of its
// own goes on following it; and an accent is rolled after its main colour, to fit the scheme. A slot with none of these is rolled as it always was.
export function rollChoices(c: ModelContent, rng: Rng, palette: ModelSwatch[], current: SlotChoices = {}, options: RollOptions = {}): SlotChoices {
  const out: SlotChoices = {}, genre = options.genre ?? null
  // an accent is rolled once its main colour is known
  const all = slotsOf(c), accent = (s: ModelSlot) => !!s.accentOf && s.accentOf !== s.id && all.some(x => x.id === s.accentOf)
  for (const slot of [...all.filter(s => !accent(s)), ...all.filter(accent)]) {
    if (options.keep?.has(slot.id)) { if (current[slot.id]) out[slot.id] = current[slot.id]; continue }
    // a slot that follows another goes on doing so until it is given a colour of its own
    if (slot.follows && slot.follows !== slot.id && !current[slot.id] && all.some(x => x.id === slot.follows)) continue
    const fits = naturalColours(slot, genre)
    const dyes = dyeColours(slot, genre)
    // the colours made only for this genre, taken by the slot's chance for it (when it has one and both kinds are there)
    const only = genre !== null && slot.chance?.[genre] !== undefined ? fits.filter(k => k.genres.includes(genre)) : []
    const every = only.length ? fits.filter(k => k.genres.length === 0) : []
    const swatches = dyes.length === 0 && !slot.follows
    const useColour = fits.length > 0 && (palette.length === 0 || !swatches || NATURAL.test(slot.name) || (slot.undertone ?? 0) > 0 || rng() < 0.7)
    // an accent's choices are kept to those that fit the scheme with its main colour (all of them, when none do)
    const main = accent(slot) ? slotById(c, slot.accentOf!) : undefined
    const mainChoice = main ? out[main.id] ?? (options.keep?.has(main.id) ? current[main.id] : undefined) : undefined
    const scheme = main && mainChoice && choiceValid(main, mainChoice, palette) ? options.scheme ?? pick(SCHEMES, rng).id : null
    const mainHsl = main && scheme ? resolveColour(main, mainChoice, palette) : null
    const inScheme = <T,>(list: T[], hsl: (x: T) => { h: number; s: number; l: number }): T[] => {
      if (!scheme || !mainHsl) return list
      const kept = list.filter(x => fitsScheme(scheme, mainHsl, hsl(x)))
      return kept.length ? kept : list
    }
    const ofHex = (k: ModelColour) => { const [h, s, l] = hexHsl(k.hex); return { h, s, l } }
    let choice: SlotChoice | null = null
    if (useColour) {
      const pool = only.length && every.length ? (rng() * 100 < slot.chance![genre!] ? only : every) : fits
      choice = { src: 'colour', id: pick(inScheme(pool, ofHex), rng).id }
    } else if (palette.length > 0) {
      const l = (r: number) => Math.round(slot.lMin + (slot.lMax - slot.lMin) * (0.25 + 0.5 * r))
      const sw = pick(inScheme(palette, p => ({ h: p.h, s: p.s, l: slot.lRest })), rng)
      choice = { src: 'swatch', id: sw.id, l: l(rng()) }
    }
    if (!choice) continue
    if ((slot.undertone ?? 0) > 0) { const u = UNDERTONES[Math.min(2, Math.floor(rng() * 3))].id; if (u) choice.under = u }
    if (choice.src === 'colour' && dyes.length > 0) { const chance = dyeChanceFor(slot, genre); if (chance > 0 && rng() * 100 < chance) choice.dye = pick(dyes, rng).id }
    if (options.extreme) {
      choice = { ...choice, l: options.extreme === 'min' ? slot.lMin : slot.lMax }
      if (slot.aMax > slot.aMin) choice.a = options.extreme === 'min' ? slot.aMin : slot.aMax
    }
    out[slot.id] = choice
  }
  return out
}
