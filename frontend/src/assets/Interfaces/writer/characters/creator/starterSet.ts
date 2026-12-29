import type { CharacterLibrary, CreatorBody, CreatorItemPicture, CreatorPalette, CreatorPart, CreatorPin, CreatorPoint, CreatorPose, CreatorPoseHand, CreatorShape } from '../../../../../api/types'
import { BASE_RIG } from './baseRig'
import { figureOf, torsoWidth, trunkOf } from './figure'
import { lerp, type Pt } from './geometry'
import { starterHands } from './hand'
import { chainShadow, clipU, limbOutline, pt, round, shape, torsoGeo, torsoShadow } from './starterGeo'
import faceJson from './starterFace.json?raw'
import itemsJson from './starterItems.json?raw'
import { clothesParts } from './starterClothes'
import { standOn } from './stance'
import { emotionMarks, starterBodies, starterEmotionList, starterFaces } from './starterEmotions'
import { rigFace, starterExpressions } from './starterRig'

// The starter set of the character creator's library, as Claude draws it (C2): the base body measured from the portrait builder's average adult and the C1 prototype's
// proportions, and the parts drawn in their areas' frames. `npm run creator-seed` writes it to backend/app/seed/character_library.json, what a new install starts from.
// C2a: the base body and the bare body's parts. C2b: the face and hair, taken from the portrait builder's drawings (starterFace.json: written by a converter of the
// portrait builder's own code, both removed in C3c, so it is data now), and the six poses. C5b: the face rigged to the landmarks and the eight expressions. C2c: the clothes and accessories (starterClothes.ts). C2d: the item pictures (starterItems.json, written by
// `npm run creator-items` from scripts/creator-seed/itemArt.ts).

// (10: R2, the emotions: their faces and bodies, the passing marks, eyes that look aside and teeth an open mouth can cover.)
export const SEED_VERSION = 10

type P = CreatorPoint

// ---- the base body ----
export function baseBody(): CreatorBody {
  const g = BASE_RIG
  const H = g.chin - g.top
  const heads = 7.5
  const below = g.H * heads - H
  const at = (f: number) => g.chin + below * f
  const f = (y: number) => round((y - g.chin) / below)
  const S = g.S
  const chestW = S * 0.74, waistW = S * 0.6, hipW = S * 0.79, thighW = S * 0.4, kneeW = S * 0.225, calfW = S * 0.27, ankleW = S * 0.145
  const armW = S * 0.225, elbowW = S * 0.165, foreW = S * 0.19, wristW = S * 0.125
  const sy = g.shoulderY, armpit = at(0.134), bust = at(0.168), under = at(0.205), waist = at(0.29), hipY = at(0.41), crotch = at(0.448)
  const knee = at(0.672), ankle = at(0.95)
  const shJx = S - armW * 0.95, shJy = sy + armW * 0.8
  const hipJx = hipW * 0.5, hipJy = crotch - thighW * 0.45
  const land = (x: number, y: number): [number, number] => [round((x - 100) / g.W), round((y - g.top) / H)]
  const two = (id: string, v: number, half: number, outer: number, inner: number) => ({ id, v, half: round(half), ...(outer !== 1 || inner !== 1 ? { outer: round(half * outer), inner: round(half * inner) } : {}) })
  const eyeY = g.eyeY, eyeX = 100 + g.eyeCX, eyeHW = g.eyeHW
  return {
    head: { top: round(g.top), chin: round(g.chin), half: round(g.W) },
    below: round(below),
    neck: { f: f(g.neckBase), half: round(g.neck) },
    torso: [
      { id: 'shoulders', f: f(sy + 10), half: round(S - 6) },
      { id: 'chest', f: f(armpit), half: round(chestW + 3) },
      { id: 'bust', f: f(bust), half: round(chestW) },
      { id: 'ribs', f: f(under + 8), half: round(lerp(chestW, waistW, 0.45)) },
      { id: 'waist', f: f(waist), half: round(waistW) },
      { id: 'belly', f: f(lerp(waist, hipY, 0.55)), half: round(lerp(waistW, hipW, 0.75)) },
      { id: 'hips', f: f(hipY), half: round(hipW) },
      { id: 'crotch', f: f(crotch), half: round(hipW - 6) },
    ],
    shoulder: { u: round(shJx / (S - 6)), f: f(shJy) },
    hip: { u: round(hipJx / hipW), f: f(hipJy) },
    limbs: {
      // (FG1) A limb's two sides have their own widths, because a limb is masses, not a tube: the high point of one side is never level with the other's. The
      // upper arm: the shoulder's muscle full on the outside near the top and running out halfway down, the biceps fuller on the inside lower down. The forearm:
      // its ridge high on the outside, the inner mass lower. `two` gives a station its outer and inner half widths as shares of its own.
      upperArm: { length: round(at(0.293) - shJy), widths: [two('arm', 0, armW * 0.86, 1.04, 0.92), two('arm', 0.14, armW, 1.07, 0.9), two('arm', 0.3, armW * 0.95, 1.07, 0.93), two('arm', 0.5, armW * 0.88, 0.93, 1.05), two('arm', 0.7, armW * 0.83, 0.94, 1.04), two('elbow', 1, elbowW, 1, 1.04)] },
      foreArm: { length: round(below * 0.153), widths: [two('elbow', 0, elbowW * 1.02, 1.03, 1), two('fore', 0.17, foreW * 0.99, 1.09, 0.9), two('fore', 0.34, foreW * 0.98, 0.96, 1.07), two('wrist', 0.72, wristW * 1.15, 0.96, 1.05), two('wrist', 1, wristW, 1, 1)] },
      hand: { length: round(below * 0.121), widths: [{ id: 'hand', v: 0, half: round(wristW) }, { id: 'hand', v: 1, half: round(wristW) }] },
      // The thigh: its outer mass high, its inner mass coming down full to just over the knee. The shin: the calf's outer head high and its inner head lower and
      // fuller; the inner ankle bone higher than the outer. The knee and the ankle stay narrow and bony between them.
      thigh: { length: round(knee - hipJy), widths: [two('thigh', 0, thighW, 1, 1), two('thigh', 0.4, thighW * 0.9, 1.05, 0.94), two('thigh', 0.7, thighW * 0.69, 0.94, 1.07), two('knee', 0.85, kneeW * 1.08, 0.97, 1.05), two('knee', 1, kneeW, 1, 1)] },
      shin: { length: round(ankle - knee), widths: [two('knee', 0, kneeW, 1, 1), two('calf', 0.2, calfW * 0.99, 1.06, 0.92), two('calf', 0.33, calfW * 0.96, 0.95, 1.07), two('calf', 0.55, calfW * 0.78, 0.97, 1.03), two('ankle', 0.9, ankleW * 1.02, 0.95, 1.1), two('ankle', 0.97, ankleW * 1.01, 1.08, 0.97), two('ankle', 1, ankleW, 1, 1)] },
      foot: { length: 31, widths: [{ id: 'foot', v: 0, half: round(ankleW) }, { id: 'foot', v: 1, half: round(ankleW) }] },
    },
    landmarks: {
      eye: land(eyeX, eyeY),
      lidUp: land(eyeX, eyeY - eyeHW * 0.45), lidLo: land(eyeX, eyeY + eyeHW * 0.45),
      // C5b: the lids closing over the iris (they open by lidUp and lidLo).
      lidShut: land(eyeX, eyeY - eyeHW * 0.45), lidLoShut: land(eyeX, eyeY + eyeHW * 0.45),
      browIn: land(100 + g.eyeCX - eyeHW * 0.95, g.browY), browOut: land(100 + g.eyeCX + eyeHW * 1.3, g.browY + 1),
      noseTip: land(100, g.noseY),
      mouthCorner: land(100 + g.W * 0.3, g.mouthY), lipUp: land(100, g.mouthY - 3), lipLo: land(100, g.mouthY + 4),
      // (R2) Where the eyes look (the middle of the eye) and the lower edge of the teeth: an expression moves them, nothing is drawn at them.
      gaze: land(eyeX, eyeY), teeth: land(100, g.mouthY + 1),
    },
  }
}

// ---- the bare body ----
const FOOT: Array<[number, number, number?]> = [[-0.95, -0.1], [0.95, -0.1], [1.15, 0.42], [1.5, 0.74], [1.45, 0.97, 1], [-1.05, 1, 1], [-1.22, 0.74], [-1.1, 0.34]]

export function bareBody(body: CreatorBody): CreatorPart[] {
  const T = torsoGeo(body)
  const { nb, crotch, tv, nv, halfAt, tp, S, N, sy, armpit, bust, ribs, waist, belly, hipY, hipJx } = T
  // The right half of the torso, from the neck down; its neck point follows the neck (so the shoulders slider never moves it).
  const right: P[] = [tp(N, nb - 2), tp(N + (S - N) * 0.35, nb + 2), tp(S - 13, sy - 2), tp(S - 6, sy + 10), tp(halfAt(armpit), armpit), tp(halfAt(bust), bust), tp(halfAt(ribs), ribs), tp(halfAt(waist), waist), tp(halfAt(belly), belly), tp(halfAt(hipY), hipY), tp(halfAt(crotch) - 0.5, crotch - 4), tp(hipJx * 0.9, crotch + 4)]
  const torsoPts: P[] = [...right, pt(0, tv(crotch + 2)), ...right.slice().reverse().map(([u, v, c]) => (c ? [-u, v, 1] : [-u, v]) as P)]
  const neckPin: CreatorPin = { area: 'neck', u: 1, v: 0.96 }
  const torsoPins: Record<string, CreatorPin> = { 0: neckPin, [String(torsoPts.length - 1)]: { area: 'neck', u: -1, v: 0.96 } }
  const navelV = tv(waist + 18), navelU = 1.4 / halfAt(waist + 18), navelH = 2 / (crotch - nb)
  // The neck: from inside the head to a little under its base (the torso lies over its foot); the head's shadow on it, and its far side in shadow.
  const chinV = nv(body.head.chin)
  const bare = () => 0

  const foot = FOOT.map(([u, v, c]) => pt(u, v, c === 1))

  const part = (id: string, name: string, area: CreatorPart['area'], z: number, shapes: CreatorShape[], paired = false): CreatorPart => ({ id, name, category: 'body', area, paired, z, slot: 'skin', shapes })
  return [
    // (FG1) A limb bends in one piece, so one shadow runs down it through its joint; and where one mass passes in front of another a short line marks it: under
    // the kneecap, and where the shoulder's muscle runs into the outside of the arm.
    part('body.thigh', 'Thigh', 'thigh', 2, [
      shape(limbOutline(body, 'thigh', bare)),
      ...chainShadow(body, { limb: 'thigh', ease: bare, from: 0.2 }, { limb: 'shin', ease: bare, to: 1 }, 2.5),
      shape([pt(-0.62, 0.972), pt(-0.2, 1.004), pt(0.25, 1.004), pt(0.62, 0.972), pt(0.25, 1.013), pt(-0.2, 1.013)], 'shadow', { z: 2.6, name: 'Under the kneecap' }),
    ], true),
    part('body.shin', 'Shin', 'shin', 2, [shape(limbOutline(body, 'shin', bare))], true),
    part('body.foot', 'Foot', 'foot', 3, [shape(foot), shape(clipU(foot, 0.45, 1), 'shadow', { side: 'R' }), shape(clipU(foot, -0.45, -1), 'shadow', { side: 'L' })], true),
    part('body.neck', 'Neck', 'neck', 9, [
      shape([pt(-1, 0, true), pt(1, 0, true), pt(1.02, 1.12), pt(-1.02, 1.12)]),
      shape([pt(-1.05, 0), pt(1.05, 0), pt(1.05, chinV + 0.05), pt(0.4, chinV + 0.2), pt(0, chinV + 0.24), pt(-0.4, chinV + 0.2), pt(-1.05, chinV + 0.05)], 'shadow'),
      shape([pt(0.75, chinV), pt(1.02, chinV - 0.04), pt(1.02, 0.92), pt(1.2, 1.02), pt(0.86, 0.92), pt(0.78, chinV + 0.3)], 'shadow'),
    ]),
    part('body.torso', 'Torso', 'torso', 10, [
      shape(torsoPts, 'base', { pins: torsoPins }),
      shape(torsoShadow(T, armpit - 18, crotch - 4), 'shadow'),
      shape([pt(-navelU, navelV), pt(navelU, navelV), pt(navelU * 0.9, navelV + navelH), pt(-navelU * 0.9, navelV + navelH)], 'shadow'),
    ]),
    part('body.upperArm', 'Upper arm', 'upperArm', 12, [
      shape(limbOutline(body, 'upperArm', bare)),
      ...chainShadow(body, { limb: 'upperArm', ease: bare, from: 0 }, { limb: 'foreArm', ease: bare, to: 1 }, 12.5),
      shape([pt(1, 0.5), pt(0.7, 0.385), pt(0.42, 0.3), pt(0.72, 0.415)], 'shadow', { z: 12.6, name: 'The shoulder\'s end' }),
    ], true),
    part('body.foreArm', 'Forearm', 'foreArm', 12, [shape(limbOutline(body, 'foreArm', bare))], true),
    // (FG3) The hand has no shapes of its own: the renderer makes it, a palm and five fingers, from the hand shape its pose names (hand.ts).
    { ...part('body.hand', 'Hand', 'hand', 14, [], true), made: 'hand' },
  ]
}

// ---- the face and hair ----
// From the portrait builder (C2b): head shapes, ears, eyes, brows, noses, mouths, facial hair, marks and hairstyles, each a part in the head's frame.
// The face rigged to the landmarks (C5b: starterRig.ts), so the expressions move it.
export function faceParts(landmarks: Record<string, [number, number]> = baseBody().landmarks): CreatorPart[] {
  return (JSON.parse(faceJson) as CreatorPart[]).map(p => rigFace(p, landmarks))
}

// ---- the item pictures ----
// Drawn in the creator's flat look (C2d): the Items mockup's pictures and common things of any story, each on its square, in the item's colour.
export function starterItems(): CreatorItemPicture[] {
  return JSON.parse(itemsJson) as CreatorItemPicture[]
}

// ---- the poses ----
// The six poses of the C1 prototype, as the angle of each segment (from hanging straight down, away from the middle) and its reach (shorter where it comes toward the
// viewer), on the average adult. A segment is aimed at a point where the prototype put a hand or a knee; standing is the renderer's own.
export function starterPoses(body: CreatorBody): CreatorPose[] {
  const F = figureOf(body)
  const L = F.limbs
  const r = (n: number) => Math.round(n * 100) / 100 || 0
  const go = (a: Pt, len: number, deg: number, k: number): Pt => [a[0] + k * Math.sin((deg * Math.PI) / 180) * len, a[1] + Math.cos((deg * Math.PI) / 180) * len]
  const aim = (a: Pt, b: Pt, len: number, k: number) => { const dx = (b[0] - a[0]) * k, dy = b[1] - a[1]; return { angle: r((Math.atan2(dx, dy) * 180) / Math.PI), reach: r(Math.hypot(dx, dy) / len) } }
  const sh = (k: number): Pt => [100 + k * (F.shoulder[0] - 100), F.shoulder[1]]
  const hp = (k: number): Pt => [100 + k * (F.hip[0] - 100), F.hip[1]]
  const S = (k: number) => (k === 1 ? 'R' : 'L')
  type Angles = NonNullable<CreatorPose['angles']>
  const pose = (id: string, name: string, angles: Record<string, number>, reach: Record<string, number> = {}, front?: CreatorPose['front'], hands?: CreatorPose['hands'], torso?: CreatorPose['torso']): CreatorPose =>
    ({ id, name, angles: angles as Angles, ...(Object.keys(reach).length > 0 ? { reach: reach as Angles } : {}), ...(torso ? { torso } : {}), ...(front ? { front } : {}), ...(hands ? { hands } : {}) })
  // (FG5) A pose moves the trunk too. Where it tilts the hips the weight is on one leg, so the legs are aimed again from where the hips are (stance.ts).
  const stood = (p: CreatorPose, on: 'R' | 'L'): CreatorPose => { const s = standOn(p, F, on); return { ...p, angles: s.angles, ...(Object.keys(s.reach ?? {}).length > 0 ? { reach: s.reach } : {}) } }
  // (FG3) A pose carries its hands: a hand shape for each, and how it is turned to the viewer. A hand it leaves out is at rest.
  const hand = (shape: string, turn?: number, tip?: number, under?: boolean): CreatorPoseHand => ({ shape, ...(turn !== undefined ? { turn } : {}), ...(tip ? { tip } : {}), ...(under ? { under } : {}) })
  // (FG1) An arm is drawn beside the body unless its pose brings it in front: where the arms cross the body, they are.
  const arms = { armR: true, armL: true }

  // Sitting, seen from the front: the thighs come toward the viewer, so they are short, and apart, so the knees lie over the bottom of the torso and out past
  // the hips (FG5: the legs are in front of the body); the shins come back in to the feet; the hands rest near the knees.
  const SIT = 0.25, SIT_OUT = 40, SIT_SHIN = -8
  const sit: Record<string, number> = {}, sitReach: Record<string, number> = {}
  for (const k of [1, -1]) {
    const knee = go(hp(k), L.thigh.length * SIT, SIT_OUT, k)
    const elbow = go(sh(k), L.upperArm.length * 0.88, 4, k)
    const wrist: Pt = [lerp(elbow[0], knee[0], 0.55), Math.min(elbow[1] + L.foreArm.length * 0.62, knee[1] - L.hand.length * 0.55)]
    const fore = aim(elbow, wrist, L.foreArm.length, k), to = aim(wrist, [knee[0] + k * 2, knee[1] + 20], 1, k)
    Object.assign(sit, { [`hip${S(k)}`]: SIT_OUT, [`knee${S(k)}`]: SIT_SHIN, [`shoulder${S(k)}`]: 4, [`elbow${S(k)}`]: fore.angle, [`wrist${S(k)}`]: to.angle })
    Object.assign(sitReach, { [`hip${S(k)}`]: SIT, [`shoulder${S(k)}`]: 0.88, [`elbow${S(k)}`]: fore.reach })
  }
  // Arms crossed: each forearm across the body to the other arm's elbow, the hands half hidden.
  const crossed: Record<string, number> = {}, crossedReach: Record<string, number> = {}
  for (const k of [1, -1]) {
    const elbow = go(sh(k), L.upperArm.length * 0.8, k === 1 ? 5 : 4, k)
    const wrist: Pt = [elbow[0] - k * L.foreArm.length * 0.98, elbow[1] - (k === 1 ? 10 : 22)]
    const fore = aim(elbow, wrist, L.foreArm.length, k)
    // (FG3) The hand on top droops over the other arm; the one underneath is tucked behind it.
    Object.assign(crossed, { [`shoulder${S(k)}`]: k === 1 ? 5 : 4, [`elbow${S(k)}`]: fore.angle, [`wrist${S(k)}`]: k === 1 ? fore.angle : r(fore.angle + 16) })
    Object.assign(crossedReach, { [`shoulder${S(k)}`]: 0.8, [`elbow${S(k)}`]: fore.reach })
  }
  // Hands on hips: the elbows out, each hand on the side of the waist. (FG5) The weight is on one leg and that hip pushed out, so the arms are aimed at the
  // waist where the trunk has it.
  const hips: Record<string, number> = {}, hipsReach: Record<string, number> = {}
  const hipsTrunk = { hips: -6.5, shoulders: 4, shift: 6, lean: -2.5 }
  const HT = trunkOf(F, { id: '', name: '', angles: { shoulderR: 31, shoulderL: 31 }, torso: hipsTrunk })
  const waist = F.torso.find(t => t.id === 'waist')?.y ?? F.crotch - 60
  for (const k of [1, -1]) {
    const elbow = go(HT.at(k * (F.shoulder[0] - 100), F.shoulder[1]), L.upperArm.length * 0.96, 31, k)
    const wrist = HT.at(k * (torsoWidth(F, waist + 18) + 4), waist + 22)
    const fore = aim(elbow, wrist, L.foreArm.length, k), to = aim(wrist, [wrist[0] - k * 20, wrist[1] + 24], 1, k)
    Object.assign(hips, { [`shoulder${S(k)}`]: 31, [`elbow${S(k)}`]: fore.angle, [`wrist${S(k)}`]: to.angle })
    Object.assign(hipsReach, { [`shoulder${S(k)}`]: 0.96, [`elbow${S(k)}`]: fore.reach })
  }
  return [
    pose('standing', 'Standing', {}),
    pose('sitting', 'Sitting', sit, sitReach, { ...arms, legR: true, legL: true }, { R: hand('curled', 8, 20), L: hand('curled', 8, 20) }),
    // Walking: the hips drop on the side of the leg that swings forward (the picture's right), and the shoulders go the other way.
    pose('walking', 'Walking',
      { shoulderL: 2, elbowL: -14, wristL: -10, shoulderR: 13, elbowR: 12, wristR: 10, hipL: -1.5, kneeL: -0.5, hipR: 1, kneeR: -7 },
      { shoulderL: 0.94, elbowL: 0.8, shoulderR: 0.97, elbowR: 0.9, kneeL: 1.04, hipR: 0.97, kneeR: 0.86, ankleR: 0.75 }, undefined, undefined, { hips: 3.5, shoulders: -2.5 }),
    // Arms crossed: the weight on the picture's left leg, that hip up and its shoulder down, the other knee loose.
    stood(pose('crossed', 'Arms crossed', crossed, crossedReach, arms, { R: hand('fist', 10, -30, true), L: hand('curled', 6) }, { hips: 5, shoulders: -3, shift: -5, lean: 2 }), 'L'),
    stood(pose('hips', 'Hands on hips', hips, hipsReach, undefined, { R: hand('flat', -28, 32), L: hand('flat', -28, 32) }, hipsTrunk), 'R'),
    // Pointing: the trunk leans after the arm, and the head with it.
    pose('pointing', 'Pointing', { shoulderR: 86, elbowR: 84, wristR: 84, hipR: -4.5, kneeR: -1.5 }, {}, undefined, { R: hand('pointing', 24) }, { lean: 3.5, shoulders: -2, shift: -2 }),
  ]
}

const swatches = (list: Array<[string, string]>) => list.map(([name, color], i) => ({ id: `s${i + 1}`, name, color }))
export function starterPalettes(): CreatorPalette[] {
  return [
    { slot: 'skin', swatches: swatches([['Porcelain', '#f6ddc9'], ['Ivory', '#efcfb3'], ['Sand', '#e3b896'], ['Honey', '#d9a07a'], ['Golden', '#c68e6a'], ['Olive', '#b07f57'], ['Caramel', '#9a6a46'], ['Bronze', '#7d5236'], ['Umber', '#5e3c28'], ['Ebony', '#43291c']]) },
    { slot: 'hair', swatches: swatches([['Black', '#1f1a1a'], ['Dark brown', '#3a2a20'], ['Brown', '#5a3d2b'], ['Chestnut', '#7a4a2a'], ['Auburn', '#8f3c25'], ['Copper', '#b45a2c'], ['Blond', '#c9a46a'], ['Ash blond', '#b9a98c'], ['Grey', '#9a958f'], ['White', '#e6e2da']]) },
    { slot: 'eyes', swatches: swatches([['Dark brown', '#3b2a1e'], ['Brown', '#5a4632'], ['Hazel', '#7a6a3a'], ['Green', '#4f6b3d'], ['Grey', '#6f7a80'], ['Blue', '#3f6b9a'], ['Amber', '#a26a24'], ['Violet', '#6a4f8a']]) },
    { slot: 'lips', swatches: swatches([['Rose', '#c27a72'], ['Berry', '#a5525a'], ['Coral', '#d17a5e'], ['Brown', '#8a5546'], ['Natural', '#b5675e']]) },
    { slot: 'cloth1', swatches: swatches([['Navy', '#2f4a5a'], ['Slate', '#3d4652'], ['Moss', '#7b8440'], ['Rust', '#a5492f'], ['Ochre', '#e3b23c'], ['Brick', '#c4553a'], ['Cream', '#e9dfc8'], ['Charcoal', '#2f2c2b'], ['Plum', '#6a3b55'], ['Teal', '#2f6f6a'], ['Sky', '#7fa7c9'], ['Rose', '#d39a7c']]) },
    { slot: 'cloth2', swatches: swatches([['Cream', '#e9dfc8'], ['Sand', '#c9b38c'], ['Brown', '#8d5a3b'], ['Charcoal', '#2f2c2b'], ['Navy', '#2f4a5a'], ['Moss', '#7b8440']]) },
    { slot: 'cloth3', swatches: swatches([['Plum', '#7a4a5a'], ['Dark brown', '#4a3121'], ['Slate', '#3d4652'], ['Rust', '#a5492f']]) },
    { slot: 'accent', swatches: swatches([['Gold', '#c9a227'], ['Silver', '#b8bcc2'], ['Red', '#b5322e'], ['Blue', '#2f5f9a'], ['Green', '#3f7a4a'], ['Black', '#1f1a1a']]) },
    { slot: 'metal', swatches: swatches([['Steel', '#a8a8b0'], ['Brass', '#c9a54a'], ['Iron', '#5f5a55']]) },
    { slot: 'white', swatches: swatches([['White', '#f4f1ea']]) },
    { slot: 'dark', swatches: swatches([['Dark', '#2a2326']]) },
  ]
}

export function starterLibrary(): CharacterLibrary {
  const body = baseBody(), stances = starterPoses(body)
  return {
    schemaVersion: 1,
    seedVersion: SEED_VERSION,
    body,
    parts: [...bareBody(body), ...faceParts(body.landmarks), ...emotionMarks(), ...clothesParts(body)],
    palettes: starterPalettes(),
    // (R2) The six stances, then the emotions' bodies; the plain face, then the emotions' faces.
    poses: [...stances, ...starterBodies(body, stances)],
    hands: starterHands(),
    expressions: [...starterExpressions(), ...starterFaces()],
    emotions: starterEmotionList(),
    items: starterItems(),
  }
}
