import type { CreatorBody, CreatorEmotion, CreatorEmotionArea, CreatorExpression, CreatorPart, CreatorPin, CreatorPoint, CreatorPose, CreatorPoseHand, CreatorShape } from '../../../../../api/types'
import { blendPose, type Moves } from './emotions'
import { figureOf, trunkOf, type Figure } from './figure'
import { standOn, type Stand } from './stance'

// The starter set's emotions (R2): twenty-four, each with its faces (variation A, made at levels 2, 5 and 9) and its bodies (B, C, D: each made at the
// level where its gesture begins and at 9). The picture board is `docs/design-system/mockups/figure-board/emotion-board.html`; what was read first is in
// `docs/requirements/characters-maps-items.md` (R2). They are a starting set: the admin changes any of them in the Designer.
//
// A face is landmark moves ([across away from the middle, down], in the head's frame; ".R" or ".L" for one side of the picture), where the eyes look
// (`gaze`: [to the picture's right, down], the same for both eyes), how far an open mouth covers its teeth (`teeth`, up: under zero), the head's own tilt
// and its nod. A body is a gesture worked out on the average body from where a hand should be.

export const starterEmotionList = (): CreatorEmotion[] => [
  ['happy', 'Happy', 'content', 'happy', 'overjoyed'], ['excited', 'Excited', 'eager', 'excited', 'euphoric'], ['loving', 'Loving', 'fond', 'loving', 'adoring'],
  ['proud', 'Proud', 'confident', 'proud', 'triumphant'], ['amused', 'Amused', 'amused', 'laughing', 'helpless with laughter'], ['relieved', 'Relieved', 'eased', 'relieved', 'weak with relief'],
  ['awed', 'Awed', 'impressed', 'amazed', 'awestruck'], ['curious', 'Curious', 'interested', 'curious', 'fascinated'], ['pensive', 'Pensive', 'thoughtful', 'pensive', 'brooding'],
  ['determined', 'Determined', 'resolved', 'determined', 'relentless'], ['confused', 'Confused', 'puzzled', 'confused', 'bewildered'], ['suspicious', 'Suspicious', 'wary', 'suspicious', 'distrustful'],
  ['smug', 'Smug', 'self-satisfied', 'smug', 'scornful'], ['shocked', 'Shocked', 'surprised', 'shocked', 'stunned'], ['scared', 'Scared', 'apprehensive', 'scared', 'terrified'],
  ['anxious', 'Anxious', 'uneasy', 'anxious', 'filled with dread'], ['shy', 'Shy', 'bashful', 'embarrassed', 'mortified'], ['ashamed', 'Ashamed', 'regretful', 'ashamed', 'sick with shame'],
  ['sad', 'Sad', 'down', 'sad', 'grief-stricken'], ['angry', 'Angry', 'annoyed', 'angry', 'furious'], ['disgusted', 'Disgusted', 'put off', 'disgusted', 'revolted'],
  ['hurt', 'In pain', 'wincing', 'in pain', 'in agony'], ['tired', 'Tired', 'tired', 'drained', 'exhausted'], ['bored', 'Bored', 'restless', 'bored', 'listless'],
].map(([id, name, ...words]) => ({ id, name, words }))

// ---- the passing marks an emotion brings ----
const r3 = (n: number) => Math.round(n * 1000) / 1000 || 0
const oval = (cu: number, cv: number, ru: number, rv: number, n = 12): CreatorPoint[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [r3(cu + Math.cos(a) * ru), r3(cv + Math.sin(a) * rv)] as CreatorPoint })
const TEAR: CreatorPoint[] = [[0.4, 0.545], [0.43, 0.6], [0.455, 0.66], [0.47, 0.705], [0.455, 0.735], [0.425, 0.725], [0.415, 0.69], [0.405, 0.62]]
const DROP: CreatorPoint[] = [[0.78, 0.25, 1], [0.815, 0.3], [0.82, 0.335], [0.79, 0.355], [0.755, 0.34], [0.752, 0.305]]
const WATER = '#d5ecf6'
export const MARK = { blush: 'marks.blush', tears: 'marks.tears', sweat: 'marks.sweat', tired: 'marks.undereye' } as const
export function emotionMarks(): CreatorPart[] {
  const mark = (id: string, name: string, paired: boolean, z: number, shape: CreatorShape): CreatorPart => ({ id, name, category: 'marks', area: 'head', paired, z, slot: 'skin', passing: true, shapes: [shape] })
  const follow = (pts: CreatorPoint[], f: Record<string, number>): Record<string, CreatorPin> => Object.fromEntries(pts.map((_, i) => [String(i), { follow: f }]))
  return [
    mark(MARK.blush, 'Blush', true, 20.5, { points: oval(0.52, 0.66, 0.17, 0.042), tone: 'base', tint: { color: '#d9534f', mix: 0.2 } }),
    mark(MARK.tears, 'Tears', true, 24, { points: TEAR, tone: 'base', pins: follow(TEAR, { lidLo: 0.3 }), tint: { color: WATER } }),
    mark(MARK.sweat, 'A drop of sweat', false, 24, { points: DROP, tone: 'base', tint: { color: WATER } }),
  ]
}

// ---- the faces ----
interface More { tilt?: number; nod?: number; marks?: string[] }
type FaceRow = [number, Moves, More?]
const FACES: Record<string, [FaceRow, FaceRow, FaceRow]> = {
  // The corners up and out, the lower lids up; then the lips part and the teeth show.
  happy: [[2, { mouthCorner: [0.02, -0.02], lidLoShut: [0, -0.005] }], [5, { mouthCorner: [0.035, -0.04], lipUp: [0, -0.006], lipLo: [0, 0.012], lidLoShut: [0, -0.012], browIn: [0, -0.008], browOut: [0, -0.006] }],
    [9, { mouthCorner: [0.062, -0.052], lipUp: [0, -0.012], lipLo: [0, 0.05], lidLoShut: [0, -0.022], lidShut: [0, 0.012], browIn: [0, -0.014], browOut: [0, -0.012] }]],
  // Brows high, eyes wide, an open grin.
  excited: [[2, { browIn: [0, -0.014], browOut: [0, -0.014], mouthCorner: [0.022, -0.02], lipLo: [0, 0.006] }], [5, { browIn: [0, -0.03], browOut: [0, -0.028], lidUp: [0, -0.008], mouthCorner: [0.045, -0.04], lipUp: [0, -0.008], lipLo: [0, 0.03] }],
    [9, { browIn: [0, -0.052], browOut: [0, -0.05], lidUp: [0, -0.018], lidLo: [0, 0.004], mouthCorner: [0.06, -0.046], lipUp: [0, -0.014], lipLo: [0, 0.078] }]],
  // A soft smile, the lids lowered, the inner brows a little up, the head to one side.
  loving: [[2, { mouthCorner: [0.014, -0.014], lidShut: [0, 0.008], browIn: [0, -0.006] }, { tilt: 2 }], [5, { mouthCorner: [0.026, -0.026], lidShut: [0, 0.014], lidLoShut: [0, -0.008], browIn: [0, -0.014], browOut: [0, 0.002] }, { tilt: 5 }],
    [9, { mouthCorner: [0.04, -0.04], lipLo: [0, 0.01], lidShut: [0, 0.024], lidLoShut: [0, -0.014], browIn: [0, -0.026], browOut: [0, 0.004] }, { tilt: 9, marks: [MARK.blush] }]],
  // The chin up, a closed smile, looking down the nose.
  proud: [[2, { mouthCorner: [0.012, -0.012], browOut: [0, -0.006] }, { nod: -0.01 }], [5, { mouthCorner: [0.024, -0.022], lidShut: [0, 0.01], browIn: [0, -0.006], browOut: [0, -0.012] }, { nod: -0.022 }],
    [9, { mouthCorner: [0.048, -0.042], lipLo: [0, 0.022], lipUp: [0, -0.006], lidShut: [0, 0.014], lidLoShut: [0, -0.012], browIn: [0, -0.012], browOut: [0, -0.022] }, { nod: -0.04 }]],
  // A grin that becomes a laugh, the eyes squeezed by the cheeks.
  amused: [[2, { mouthCorner: [0.022, -0.02], 'mouthCorner.R': [0.03, -0.028], lidLoShut: [0, -0.008] }], [5, { mouthCorner: [0.045, -0.04], lipUp: [0, -0.008], lipLo: [0, 0.03], lidLoShut: [0, -0.018], lidShut: [0, 0.012], browIn: [0, -0.012] }],
    [9, { mouthCorner: [0.06, -0.04], lipUp: [0, -0.014], lipLo: [0, 0.085], lidLoShut: [0, -0.022], lidShut: [0, 0.04], browIn: [0, -0.03], browOut: [0, -0.006] }, { nod: -0.03, tilt: 4 }]],
  // The eyes closing, a soft smile, the lips parted on a breath out.
  relieved: [[2, { lidShut: [0, 0.012], mouthCorner: [0.01, -0.008] }], [5, { lidShut: [0, 0.03], browIn: [0, -0.016], mouthCorner: [0.018, -0.014], lipLo: [0, 0.012], teeth: [0, -0.006] }],
    [9, { lidShut: [0, 0.052], lidLoShut: [0, -0.008], browIn: [0, -0.03], browOut: [0, 0.006], mouthCorner: [0.026, -0.02], lipLo: [0, 0.03], teeth: [0, -0.014] }, { nod: -0.02, tilt: 3 }]],
  // The brows up, the eyes wide and up, the mouth open and slack, the head back.
  awed: [[2, { browIn: [0, -0.014], browOut: [0, -0.01], lipLo: [0, 0.008] }], [5, { browIn: [0, -0.034], browOut: [0, -0.024], lidUp: [0, -0.012], lipLo: [0, 0.03], teeth: [0, -0.012], mouthCorner: [-0.012, 0], gaze: [0, -0.006] }, { nod: -0.015 }],
    [9, { browIn: [0, -0.056], browOut: [0, -0.04], lidUp: [0, -0.02], lidLo: [0, 0.006], lipLo: [0, 0.06], lipUp: [0, -0.006], teeth: [0, -0.024], mouthCorner: [-0.03, 0.004], gaze: [0, -0.012] }, { nod: -0.04 }]],
  // The brows up (one more), the eyes open, the lips parted, the head to one side.
  curious: [[2, { browIn: [0, -0.01], browOut: [0, -0.01], 'browOut.R': [0, -0.018] }, { tilt: 3 }], [5, { browIn: [0, -0.022], browOut: [0, -0.02], 'browOut.R': [0, -0.036], lidUp: [0, -0.008], lipLo: [0, 0.01], mouthCorner: [0.008, -0.006] }, { tilt: 7 }],
    [9, { browIn: [0, -0.046], browOut: [0, -0.046], lidUp: [0, -0.018], lidLo: [0, 0.004], lipLo: [0, 0.036], lipUp: [0, -0.006], mouthCorner: [0.006, -0.012], teeth: [0, -0.01] }, { tilt: 10, nod: -0.01 }]],
  // The eyes up and aside, the mouth pressed to one side; then the brows drawn and the eyes down.
  pensive: [[2, { gaze: [0.03, -0.004], 'mouthCorner.R': [-0.008, -0.004] }], [5, { gaze: [0.05, -0.008], 'browIn.L': [0, 0.01], 'browIn.R': [0, -0.012], 'browOut.R': [0, -0.018], 'mouthCorner.R': [-0.016, -0.008], 'mouthCorner.L': [-0.006, 0.004], lidShut: [0, 0.006] }, { tilt: 4 }],
    [9, { gaze: [0.04, 0.012], browIn: [-0.012, 0.024], browOut: [0, 0.004], lidShut: [0, 0.02], mouthCorner: [-0.02, 0.01], lipLo: [0, -0.006] }, { nod: 0.03, tilt: 6 }]],
  // The brows low and level, the eyes fixed, the mouth pressed.
  determined: [[2, { browIn: [-0.004, 0.012], lipLo: [0, -0.003] }], [5, { browIn: [-0.008, 0.022], browOut: [0, 0.004], lidLoShut: [0, -0.008], mouthCorner: [-0.01, 0.004], lipLo: [0, -0.006], lipUp: [0, 0.003] }],
    [9, { browIn: [-0.014, 0.038], browOut: [0, -0.004], lidLoShut: [0, -0.014], lidShut: [0, 0.006], mouthCorner: [-0.006, 0.012], lipLo: [0, -0.008], lipUp: [0, 0.004] }, { nod: 0.02 }]],
  // One brow down and one up, one eye narrowed, the mouth askew.
  confused: [[2, { 'browIn.R': [-0.004, 0.01], 'browIn.L': [0, -0.014], 'browOut.L': [0, -0.01] }, { tilt: -2 }], [5, { 'browIn.R': [-0.008, 0.024], 'browOut.R': [0, 0.004], 'browIn.L': [0, -0.03], 'browOut.L': [0, -0.022], 'lidShut.R': [0, 0.012], 'mouthCorner.L': [-0.012, 0.012], 'mouthCorner.R': [0.012, 0.002] }, { tilt: -6 }],
    [9, { 'browIn.R': [-0.014, 0.036], 'browOut.R': [0, 0.008], 'browIn.L': [0, -0.05], 'browOut.L': [0, -0.04], 'lidShut.R': [0, 0.02], 'lidUp.L': [0, -0.01], 'mouthCorner.L': [-0.02, 0.022], 'mouthCorner.R': [0.016, 0.006], lipLo: [0, 0.022] }, { tilt: -10 }]],
  // The eyes narrowed and aside, the brows low.
  suspicious: [[2, { lidShut: [0, 0.01], lidLoShut: [0, -0.006], gaze: [0.03, 0] }], [5, { browIn: [-0.008, 0.022], 'browOut.L': [0, -0.012], lidShut: [0, 0.022], lidLoShut: [0, -0.014], gaze: [0.055, 0], mouthCorner: [-0.012, 0.006], 'mouthCorner.R': [-0.02, -0.004] }],
    [9, { browIn: [-0.014, 0.038], 'browOut.L': [0, -0.02], lidShut: [0, 0.03], lidLoShut: [0, -0.02], gaze: [0.07, 0], mouthCorner: [-0.02, 0.014], 'mouthCorner.R': [-0.03, 0.002] }, { tilt: 5, nod: 0.015 }]],
  // One corner up, one brow up, the lids low.
  smug: [[2, { 'mouthCorner.R': [0.018, -0.018], lidShut: [0, 0.008] }], [5, { 'mouthCorner.R': [0.036, -0.036], 'mouthCorner.L': [0.004, -0.004], 'browIn.R': [0, -0.018], 'browOut.R': [0, -0.03], lidShut: [0, 0.016], lidLoShut: [0, -0.008] }],
    [9, { 'mouthCorner.R': [0.055, -0.05], 'mouthCorner.L': [0.012, -0.012], lipLo: [0, 0.014], 'browIn.R': [0, -0.03], 'browOut.R': [0, -0.05], 'browIn.L': [0, 0.008], lidShut: [0, 0.024], lidLoShut: [0, -0.012] }, { nod: -0.03, tilt: -6 }]],
  // The brows straight up, the jaw dropped; the lids never as high as fear's.
  shocked: [[2, { browIn: [0, -0.022], browOut: [0, -0.02], lidUp: [0, -0.006], lipLo: [0, 0.01] }], [5, { browIn: [0, -0.05], browOut: [0, -0.045], lidUp: [0, -0.011], lidLo: [0, 0.008], lipUp: [0, -0.012], lipLo: [0, 0.06], mouthCorner: [-0.05, 0.012], teeth: [0, -0.026] }],
    [9, { browIn: [0, -0.068], browOut: [0, -0.062], lidUp: [0, -0.017], lidLo: [0, 0.008], lipUp: [0, -0.016], lipLo: [0, 0.092], mouthCorner: [-0.075, 0.022], teeth: [0, -0.036] }]],
  // The brows up and drawn together, the eyes at their widest, the mouth pulled wide.
  scared: [[2, { browIn: [0.004, -0.02], lidUp: [0, -0.006], mouthCorner: [0.01, 0.008] }], [5, { browIn: [0.005, -0.045], browOut: [0, -0.005], lidUp: [0, -0.019], lidLo: [0, 0.006], mouthCorner: [0.03, 0.02], lipUp: [0, -0.008], lipLo: [0, 0.035] }],
    [9, { browIn: [0.012, -0.062], browOut: [0, -0.012], lidUp: [0, -0.027], lidLo: [0, 0.012], mouthCorner: [0.05, 0.03], lipUp: [0, -0.012], lipLo: [0, 0.066] }]],
  // The brows up in the middle, the eyes aside, the mouth tight and pulled; the eyes not wide and the mouth shut, which tells it from fear.
  anxious: [[2, { browIn: [0.004, -0.014], gaze: [0.02, 0], mouthCorner: [0.006, 0.006] }], [5, { browIn: [0.006, -0.03], browOut: [0, 0.004], lidUp: [0, -0.006], mouthCorner: [0.014, 0.014], lipLo: [0, -0.004], gaze: [0.04, 0.002] }],
    [9, { browIn: [0.01, -0.052], browOut: [0, 0.008], lidUp: [0, -0.008], mouthCorner: [0.03, 0.03], lipLo: [0, 0.004], gaze: [0.055, 0] }, { marks: [MARK.sweat] }]],
  // The eyes down and away, the head down and to one side, a small held smile, a blush.
  shy: [[2, { gaze: [-0.03, 0.006], mouthCorner: [0.01, -0.008] }, { nod: 0.01, tilt: -2 }], [5, { gaze: [-0.048, 0.01], mouthCorner: [0.016, -0.012], lidShut: [0, 0.014], browIn: [0, -0.012] }, { nod: 0.025, tilt: -5, marks: [MARK.blush] }],
    [9, { gaze: [-0.06, 0.012], mouthCorner: [0.016, 0.006], 'mouthCorner.R': [0.03, -0.01], lipLo: [0, -0.006], lidShut: [0, 0.024], browIn: [0.004, -0.032], browOut: [0, 0.008] }, { nod: 0.045, tilt: -9, marks: [MARK.blush] }]],
  // The head and the eyes down, no smile.
  ashamed: [[2, { gaze: [0, 0.008], browIn: [0, -0.008] }, { nod: 0.012 }], [5, { gaze: [0.01, 0.014], lidShut: [0, 0.016], browIn: [0.004, -0.02], browOut: [0, 0.006], mouthCorner: [-0.008, 0.012], lipLo: [0, -0.004] }, { nod: 0.03, tilt: 3 }],
    [9, { gaze: [0.012, 0.018], lidShut: [0, 0.03], browIn: [0.006, -0.036], browOut: [0, 0.012], mouthCorner: [-0.012, 0.024], lipLo: [0, -0.006] }, { nod: 0.055, tilt: 6, marks: [MARK.blush] }]],
  // The inner brows up, the corners down; then the mouth opens and the eyes close on tears.
  sad: [[2, { browIn: [0, -0.016], mouthCorner: [-0.004, 0.012], lidShut: [0, 0.004] }], [5, { browIn: [0, -0.035], browOut: [0, 0.01], lidShut: [0, 0.008], mouthCorner: [-0.01, 0.03], lipLo: [0, 0.004], gaze: [0, 0.006] }, { nod: 0.012 }],
    [9, { browIn: [0.008, -0.056], browOut: [0, 0.02], lidShut: [0, 0.022], lidLoShut: [0, -0.014], mouthCorner: [-0.004, 0.046], lipUp: [0, 0.004], lipLo: [0, 0.034], teeth: [0, -0.012], gaze: [0, 0.01] }, { nod: 0.035, marks: [MARK.tears] }]],
  // The brows down and together, the lids tight; then the teeth bared.
  angry: [[2, { browIn: [-0.006, 0.016], lidLoShut: [0, -0.004], mouthCorner: [-0.012, 0.006] }], [5, { browIn: [-0.015, 0.035], browOut: [0, -0.008], lidShut: [0, 0.01], lidLoShut: [0, -0.008], mouthCorner: [-0.03, 0.012], lipUp: [0, 0.004], lipLo: [0, -0.004] }],
    [9, { browIn: [-0.022, 0.056], browOut: [0, -0.018], lidUp: [0, -0.006], lidShut: [0, 0.008], lidLoShut: [0, -0.014], mouthCorner: [-0.008, 0.022], lipUp: [0, -0.02], lipLo: [0, 0.05] }, { nod: 0.015 }]],
  // The upper lip up, the lower lids up, the brows down; the head pulled back.
  disgusted: [[2, { lipUp: [0, -0.006], lidLoShut: [0, -0.008], browIn: [-0.005, 0.012], 'mouthCorner.L': [-0.006, 0.006] }], [5, { browIn: [-0.012, 0.028], browOut: [0, 0.006], lidShut: [0, 0.008], lidLoShut: [0, -0.016], lipUp: [0, -0.014], mouthCorner: [-0.02, 0.025], 'mouthCorner.L': [-0.01, 0.002], lipLo: [0, 0.01] }],
    [9, { browIn: [-0.018, 0.042], browOut: [0, 0.012], lidShut: [0, 0.016], lidLoShut: [0, -0.024], lipUp: [0, -0.028], mouthCorner: [-0.016, 0.042], 'mouthCorner.L': [-0.012, 0.014], lipLo: [0, 0.034] }, { nod: -0.012, tilt: -4 }]],
  // The brows down, the eyes squeezed, the mouth pulled wide on the teeth.
  hurt: [[2, { browIn: [-0.006, 0.012], lidLoShut: [0, -0.01], 'lidShut.R': [0, 0.012], mouthCorner: [0.008, 0.004] }], [5, { browIn: [-0.012, 0.024], browOut: [0, 0.01], lidShut: [0, 0.02], lidLoShut: [0, -0.018], 'lidShut.R': [0, 0.036], mouthCorner: [0.022, 0.006], lipUp: [0, -0.008], lipLo: [0, 0.012] }],
    [9, { browIn: [-0.02, 0.036], browOut: [0, 0.016], lidShut: [0, 0.05], lidLoShut: [0, -0.02], mouthCorner: [0.046, 0.012], lipUp: [0, -0.016], lipLo: [0, 0.04] }, { tilt: 6 }]],
  // The lids heavy, the brows' ends down, the mouth slack; the head drooping.
  tired: [[2, { lidShut: [0, 0.012], browOut: [0, 0.006] }], [5, { lidShut: [0, 0.026], browIn: [0, -0.008], browOut: [0, 0.012], mouthCorner: [-0.004, 0.01] }, { nod: 0.02 }],
    [9, { lidShut: [0, 0.042], lidLoShut: [0, -0.004], browIn: [0, -0.014], browOut: [0, 0.02], mouthCorner: [-0.008, 0.018], lipLo: [0, 0.018], teeth: [0, -0.008] }, { nod: 0.045, tilt: 6, marks: [MARK.tired] }]],
  // The lids half down, the mouth flat; then the eyes rolled up.
  bored: [[2, { lidShut: [0, 0.012], mouthCorner: [-0.004, 0.004] }], [5, { lidShut: [0, 0.024], gaze: [0.04, -0.004], mouthCorner: [-0.008, 0.008], browOut: [0, 0.006] }],
    [9, { lidShut: [0, 0.02], gaze: [0.03, -0.022], browIn: [0, -0.02], browOut: [0, -0.012], 'mouthCorner.L': [-0.02, 0.012], 'mouthCorner.R': [-0.012, 0.016] }, { tilt: 7 }]],
}
export function starterFaces(): CreatorExpression[] {
  const names = new Map(starterEmotionList().map(e => [e.id, e.name]))
  return Object.entries(FACES).flatMap(([emotion, rows]) => rows.map(([level, moves, more]): CreatorExpression => ({
    id: `${emotion}.${level}A`, name: `${names.get(emotion)} ${level}`, moves,
    ...(more?.tilt ? { tilt: more.tilt } : {}), ...(more?.nod ? { nod: more.nod } : {}), ...(more?.marks ? { marks: more.marks } : {}),
    emotion, level, variation: 'A',
  })))
}

// ---- the bodies ----
type Pt = [number, number]
const r1 = (n: number) => Math.round(n * 10) / 10 || 0
const rad = (d: number) => (d * Math.PI) / 180
const go = (a: Pt, len: number, deg: number, k: number): Pt => [a[0] + k * Math.sin(rad(deg)) * len, a[1] + Math.cos(rad(deg)) * len]
const aim = (a: Pt, b: Pt, len: number, k: number) => { const dx = (b[0] - a[0]) * k, dy = b[1] - a[1]; return { angle: r1((Math.atan2(dx, dy) * 180) / Math.PI), reach: r3(Math.hypot(dx, dy) / len) } }
const hand = (shape: string, turn?: number, tip?: number, under?: boolean): CreatorPoseHand => ({ shape, ...(turn !== undefined ? { turn } : {}), ...(tip ? { tip } : {}), ...(under ? { under } : {}) })

// One arm: its upper arm's direction (degrees out from hanging) and where its wrist should be ([out from the middle line on its own side (under zero: across
// the body), down the page]; the face: eyes 77, mouth 105, chin 123; the neck's base 149, the shoulders 176, the chest 203 to 223, the waist 296, the hips
// 368). The upper arm comes toward the viewer (looks shorter) by as much as lets the forearm reach. `tips`: where the fingertips point.
interface Arm { up: number; upReach?: number; wrist?: Pt; fore?: number; foreReach?: number; tips?: Pt; handDeg?: number; hand?: CreatorPoseHand; front?: boolean }
interface Legs { hip?: Pt; knee?: Pt; hipReach?: Pt; kneeReach?: Pt; ankleReach?: Pt; stand?: Stand }
interface Gesture { R?: Arm; L?: Arm; both?: Arm; torso?: Record<string, number> }
interface Spec extends Gesture { areas: CreatorEmotionArea[]; legs?: Legs; name: string }
const ARMS: Record<string, Gesture> = {
  mouth2: { both: { up: 10, wrist: [30, 172], tips: [5, 104], hand: hand('flat', 0), front: true }, torso: { raise: 0.5 } },
  mouth1: { R: { up: 10, wrist: [26, 170], tips: [-2, 104], hand: hand('flat', 0), front: true } },
  chest1: { R: { up: 16, wrist: [34, 236], tips: [-24, 208], hand: hand('flat', 0), front: true } },
  chest2: { R: { up: 16, wrist: [36, 240], tips: [-20, 206], hand: hand('flat', 0), front: true }, L: { up: 16, wrist: [30, 252], tips: [-30, 224], hand: hand('flat', 0), front: true } },
  up: { both: { up: 152, fore: 166, hand: hand('fist', 0) } },
  upOpen: { both: { up: 140, fore: 160, hand: hand('spread', 180) } },
  pump: { R: { up: 62, fore: 172, hand: hand('fist', 180) } },
  fistsUp: { both: { up: 30, upReach: 0.8, fore: 165, foreReach: 0.9, hand: hand('fist', 180), front: true } },
  // Chin on the hand, the other arm across the body under its elbow.
  chin: { R: { up: 6, wrist: [22, 176], tips: [8, 122], hand: hand('curled', 30), front: true }, L: { up: 8, wrist: [-34, 268], tips: [-70, 262], hand: hand('curled', 0, 0, true), front: true } },
  // A hand behind the head.
  neck: { R: { up: 118, wrist: [30, 70], hand: hand('curled', 0) } },
  // Arms wrapped round oneself, each hand on the other arm.
  hug: { R: { up: 6, wrist: [-52, 238], tips: [-78, 214], hand: hand('gripping', 0), front: true }, L: { up: 6, wrist: [-50, 262], tips: [-80, 244], hand: hand('gripping', 0), front: true }, torso: { raise: 0.7 } },
  wring: { R: { up: 12, wrist: [16, 318], tips: [-14, 300], hand: hand('curled', 0), front: true }, L: { up: 12, wrist: [16, 330], tips: [-12, 310], hand: hand('curled', 0), front: true } },
  face2: { both: { up: 8, wrist: [24, 132], tips: [12, 62], hand: hand('flat', 0), front: true }, torso: { raise: 0.3 } },
  brow: { R: { up: 12, wrist: [34, 112], tips: [0, 52], hand: hand('flat', 0), front: true } },
  shrug: { both: { up: 18, fore: 78, foreReach: 0.85, handDeg: 96, hand: hand('open', 180) }, torso: { raise: 1 } },
  fists: { both: { up: 14, fore: 9, hand: hand('fist') }, torso: { raise: 0.35 } },
  // The hands up, palms out; and where that starts.
  ward: { both: { up: 34, upReach: 0.7, fore: 168, foreReach: 0.8, hand: hand('spread', 180), front: true }, torso: { raise: 0.8 } },
  wardLow: { both: { up: 20, upReach: 0.8, fore: 138, foreReach: 0.72, hand: hand('spread', 180), front: true }, torso: { raise: 0.4 } },
  limp: { both: { up: 5, fore: 2, hand: hand('relaxed') }, torso: { raise: -0.8 } },
  open: { both: { up: 42, fore: 58, hand: hand('open', 180) } },
  openLow: { both: { up: 24, fore: 36, hand: hand('open', 180) } },
  stomach: { R: { up: 8, wrist: [-12, 322], tips: [-58, 318], hand: hand('curled', 0), front: true }, L: { up: 8, wrist: [-16, 340], tips: [-60, 330], hand: hand('curled', 0), front: true }, torso: { raise: 0.3 } },
  raised: { R: { up: 46, upReach: 0.9, fore: 176, foreReach: 0.95, hand: hand('spread', 180) }, L: { up: 38, upReach: 0.9, fore: 168, foreReach: 0.95, hand: hand('spread', 180) }, torso: { raise: 0.3 } },
  raisedLow: { R: { up: 28, upReach: 0.95, fore: 128, foreReach: 0.8, hand: hand('spread', 180) }, L: { up: 24, upReach: 0.95, fore: 120, foreReach: 0.8, hand: hand('spread', 180) } },
  cheek1: { R: { up: 12, wrist: [40, 152], tips: [27, 84], hand: hand('flat', 0), front: true } },
  // The head resting on a fist, the other arm across the body under its elbow.
  rest: { R: { up: 6, wrist: [30, 172], tips: [26, 112], hand: hand('fist', 20), front: true }, L: { up: 8, wrist: [-34, 268], tips: [-70, 262], hand: hand('curled', 0, 0, true), front: true } },
  hips: { both: { up: 31, upReach: 0.96, wrist: [57, 318], tips: [37, 342], hand: hand('flat', -28, 32) } },
  push: { R: { up: 40, upReach: 0.75, fore: 150, foreReach: 0.8, hand: hand('spread', 180), front: true } },
  none: {},
}
const LEGS: Record<string, Legs> = {
  wide: { hip: [7, 7], knee: [5.5, 5.5] },
  close: { hip: [-6.5, -6.5], knee: [-1.5, -1.5] },
  kneesIn: { hip: [-7.5, -7.5], knee: [3.5, 3.5], hipReach: [0.97, 0.97] },
  crouch: { hip: [13, 13], knee: [-9, -9], hipReach: [0.78, 0.78], kneeReach: [0.86, 0.86] },
  jump: { hip: [15, 15], knee: [-16, -16], hipReach: [0.86, 0.86], kneeReach: [0.5, 0.5], ankleReach: [1.6, 1.6] },
  back: { hip: [2, -6], knee: [-1, -3], hipReach: [1, 0.93], kneeReach: [1, 0.9] },
}
// (Two arms posed alike look stiff: the picture's left arm is a little off the right's.)
function untwin(g: Gesture): Gesture {
  const b = g.both
  if (!b) return g
  return { torso: g.torso, R: b, L: { ...b, up: b.up - 3, ...(b.fore !== undefined ? { fore: b.fore + 4 } : {}), ...(b.wrist ? { wrist: [b.wrist[0] + 2, b.wrist[1] + 5] as Pt } : {}) } }
}
type Body = CreatorPose & { emotion: string; level: number; variation: string; areas: CreatorEmotionArea[] }
function bodyOf(F: Figure, spec: Spec): CreatorPose {
  const L = F.limbs, g = untwin(spec), torso = { ...(g.torso ?? {}) }
  const angles: Record<string, number> = {}, reach: Record<string, number> = {}, front: Record<string, boolean> = {}, hands: Partial<Record<'R' | 'L', CreatorPoseHand>> = {}
  // (A raised arm lifts its shoulder, so the trunk is asked with the arms' own angles.)
  const T = trunkOf(F, { id: '', name: '', angles: { ...(g.R ? { shoulderR: g.R.up } : {}), ...(g.L ? { shoulderL: g.L.up } : {}) }, torso })
  for (const S of ['R', 'L'] as const) {
    const a = g[S], k = S === 'R' ? 1 : -1
    if (!a) continue
    const sh = T.at(k * (F.shoulder[0] - 100), F.shoulder[1])
    let upReach = a.upReach ?? 1, fore = { angle: a.fore ?? a.up, reach: a.foreReach ?? 1 }
    if (a.wrist) {
      const W: Pt = [T.at(0, a.wrist[1])[0] + k * a.wrist[0], a.wrist[1]]
      if (a.upReach === undefined) {
        // The reach of the upper arm that lets the forearm end at the wrist: the nearest there is.
        let err = Infinity
        for (let r = 0.3; r <= 1.0001; r += 0.01) { const e = go(sh, L.upperArm.length * r, a.up, k), d = Math.abs(Math.hypot(W[0] - e[0], W[1] - e[1]) - L.foreArm.length * (a.foreReach ?? 0.97)); if (d < err - 1e-6) { err = d; upReach = r3(r) } }
      }
      const elbow = go(sh, L.upperArm.length * upReach, a.up, k)
      fore = aim(elbow, W, L.foreArm.length, k)
      fore.reach = Math.min(1.03, fore.reach)
      if (a.tips) angles[`wrist${S}`] = aim(go(elbow, L.foreArm.length * fore.reach, fore.angle, k), [T.at(0, a.tips[1])[0] + k * a.tips[0], a.tips[1]], L.hand.length, k).angle
    }
    angles[`shoulder${S}`] = r1(a.up); angles[`elbow${S}`] = fore.angle
    if (angles[`wrist${S}`] === undefined) angles[`wrist${S}`] = a.handDeg ?? fore.angle
    if (Math.abs(upReach - 1) > 0.004) reach[`shoulder${S}`] = upReach
    if (Math.abs(fore.reach - 1) > 0.004) reach[`elbow${S}`] = fore.reach
    if (a.hand) hands[S] = a.hand
    if (a.front) front[`arm${S}`] = true
  }
  let pose: CreatorPose = { id: '', name: spec.name, angles: angles as CreatorPose['angles'], reach: reach as CreatorPose['reach'], torso: torso as CreatorPose['torso'], front, hands }
  const lg = spec.legs
  if (lg) {
    if (lg.stand) pose = standOn(pose, F, lg.stand)
    const A = { ...(pose.angles as Record<string, number>) }, R = { ...((pose.reach ?? {}) as Record<string, number>) }
    const set = (o: Record<string, number>, key: string, pair?: Pt) => { if (pair) { o[`${key}R`] = pair[0]; o[`${key}L`] = pair[1] } }
    set(A, 'hip', lg.hip); set(A, 'knee', lg.knee); set(R, 'hip', lg.hipReach); set(R, 'knee', lg.kneeReach); set(R, 'ankle', lg.ankleReach)
    pose = { ...pose, angles: A as CreatorPose['angles'], reach: R as CreatorPose['reach'] }
  }
  return { ...pose, areas: spec.areas }
}

const AH: CreatorEmotionArea[] = ['arms', 'hands'], ALL: CreatorEmotionArea[] = ['arms', 'hands', 'legs']
// The weight on the picture's left leg.
const ONE = { torso: { hips: 5, shift: -5 }, legs: { stand: 'L' as Stand } }
type How = 'hold' | 'rise' | string
// [emotion, variation, the level it begins at, how its first level is made, its name, what it takes in, its arms, its trunk beyond the gesture's, its legs,
// or a stance of the starter set its arms (and legs) are taken from]. `hold`: the gesture is whole from its first level, and only the trunk grows; `rise`:
// at its first level it is half way there; a gesture's name: it starts as that gesture.
type Row = [string, string, number, How, string, CreatorEmotionArea[], string, { torso?: Record<string, number>; legs?: Legs; from?: string }?]
const BODIES: Row[] = [
  ['happy', 'B', 4, 'openLow', 'Arms open', AH, 'open'], ['happy', 'C', 8, 'hold', 'Jumping for joy', ALL, 'upOpen', { legs: LEGS.jump }],
  ['excited', 'B', 4, 'hold', 'Fists up', AH, 'fistsUp'], ['excited', 'C', 7, 'hold', 'Arms in the air', ALL, 'up', { legs: LEGS.jump }],
  ['loving', 'B', 3, 'hold', 'A hand on the heart', AH, 'chest1'], ['loving', 'C', 6, 'hold', 'Both hands on the heart', ALL, 'chest2', ONE],
  ['proud', 'B', 3, 'hold', 'Hands on the hips', AH, 'hips'], ['proud', 'C', 8, 'hold', 'Fists in the air', ALL, 'up', { legs: LEGS.wide }],
  ['amused', 'B', 4, 'hold', 'A hand over the mouth', AH, 'mouth1'], ['amused', 'C', 7, 'hold', 'Holding the sides', AH, 'stomach', { torso: { lean: 5, raise: 0.4 } }],
  ['relieved', 'B', 3, 'hold', 'A hand on the chest', AH, 'chest1', { torso: { raise: -0.5 } }], ['relieved', 'C', 6, 'hold', 'A hand to the forehead', AH, 'brow', { torso: { raise: -0.6 } }],
  ['awed', 'B', 4, 'hold', 'A hand on the chest', AH, 'chest1'], ['awed', 'C', 6, 'openLow', 'Arms falling open', AH, 'open'],
  ['curious', 'B', 3, 'rise', 'Leaning in', ['arms'], 'none', { torso: { lean: 6, shoulders: 4 } }], ['curious', 'C', 5, 'hold', 'A hand to the chin', ALL, 'chin', { torso: { lean: 4, hips: 5, shift: -5 }, legs: { stand: 'L' } }],
  ['pensive', 'B', 3, 'hold', 'Chin on the hand', AH, 'chin'], ['pensive', 'C', 5, 'hold', 'Arms folded, the weight on one leg', ALL, '', { from: 'crossed' }],
  ['determined', 'B', 3, 'hold', 'Fists clenched', AH, 'fists'], ['determined', 'C', 6, 'hold', 'A fist raised', ALL, 'pump', { legs: LEGS.wide }],
  ['confused', 'B', 4, 'hold', 'A hand to the back of the head', AH, 'neck'], ['confused', 'C', 5, 'rise', 'A shrug', AH, 'shrug'],
  ['suspicious', 'B', 3, 'hold', 'Arms crossed', AH, '', { from: 'crossed', torso: { lean: -2 } }], ['suspicious', 'C', 6, 'hold', 'A hand to the chin, leaning away', AH, 'chin', { torso: { lean: -4, shoulders: -3 } }],
  ['smug', 'B', 3, 'hold', 'Arms crossed', AH, '', { from: 'crossed', torso: {} }], ['smug', 'C', 5, 'hold', 'Hands on the hips, the weight on one leg', ALL, '', { from: 'hips' }],
  ['shocked', 'B', 4, 'raisedLow', 'Hands raised', AH, 'raised'], ['shocked', 'C', 7, 'hold', 'Both hands to the mouth', ALL, 'mouth2', { legs: LEGS.back }],
  ['scared', 'B', 4, 'wardLow', 'Hands up', AH, 'ward'], ['scared', 'C', 6, 'hold', 'Drawn in, arms round the body', ALL, 'hug', { torso: { raise: 1 }, legs: LEGS.kneesIn }],
  ['anxious', 'B', 3, 'hold', 'Wringing the hands', AH, 'wring', { torso: { raise: 0.4 } }], ['anxious', 'C', 6, 'hold', 'Arms round the body', ALL, 'hug', { legs: LEGS.kneesIn }],
  ['shy', 'B', 3, 'hold', 'A hand to the face', AH, 'cheek1', { torso: { raise: 0.4 } }], ['shy', 'C', 3, 'hold', 'Hands together, knees in', ALL, 'wring', { torso: { raise: 0.5 }, legs: LEGS.kneesIn }],
  ['ashamed', 'B', 3, 'hold', 'Shoulders dropped', AH, 'limp'], ['ashamed', 'C', 7, 'hold', 'The face in the hands', ALL, 'face2', { legs: LEGS.close }],
  ['sad', 'B', 3, 'hold', 'Shoulders dropped', AH, 'limp'], ['sad', 'C', 6, 'hold', 'Arms round the body', ALL, 'hug', { torso: { raise: -0.3 }, legs: LEGS.close }], ['sad', 'D', 8, 'hold', 'The face in the hands', AH, 'face2'],
  ['angry', 'B', 3, 'hold', 'Fists clenched', AH, 'fists'], ['angry', 'C', 4, 'hold', 'Arms crossed', AH, '', { from: 'crossed', torso: { raise: 0.3 } }], ['angry', 'D', 6, 'hold', 'Pointing', ALL, '', { from: 'pointing' }],
  ['disgusted', 'B', 5, 'hold', 'A hand up, leaning away', AH, 'push', { torso: { lean: -4, shoulders: -3 } }], ['disgusted', 'C', 7, 'hold', 'A hand over the mouth', ALL, 'mouth1', { torso: { lean: -4 }, legs: LEGS.back }],
  ['hurt', 'B', 4, 'hold', 'Arms across the stomach', AH, 'stomach'], ['hurt', 'C', 7, 'hold', 'Doubled over', ALL, 'stomach', { torso: { lean: 6, raise: 0.6 }, legs: LEGS.crouch }],
  ['tired', 'B', 3, 'hold', 'Shoulders dropped', AH, 'limp'], ['tired', 'C', 6, 'hold', 'A hand to the head', ALL, 'brow', { torso: { raise: -0.6, hips: 5, shift: -5 }, legs: { stand: 'L' } }],
  ['bored', 'B', 4, 'hold', 'The head on a fist', AH, 'rest'], ['bored', 'C', 5, 'hold', 'Arms crossed, the weight on one leg', ALL, '', { from: 'crossed' }],
]
// The starter set's bodies: each variation at its first level and at 9. `stances`: the starter set's own poses, some of whose arms and legs are used again.
export function starterBodies(body: CreatorBody, stances: CreatorPose[]): CreatorPose[] {
  const F = figureOf(body)
  return BODIES.flatMap(([emotion, variation, from, how, name, areas, arms, more]): Body[] => {
    const key = { emotion, variation, areas }
    const made = (gesture: string): CreatorPose => bodyOf(F, { ...ARMS[gesture], torso: { ...(ARMS[gesture].torso ?? {}), ...(more?.torso ?? {}) }, legs: more?.legs, areas, name })
    let top: CreatorPose
    if (more?.from) { const p = structuredClone(stances.find(s => s.id === more.from)!); top = { ...p, name, torso: (more.torso ?? p.torso ?? {}) as CreatorPose['torso'] } }
    else top = made(arms)
    let low: CreatorPose
    if (how === 'rise') low = blendPose({ id: '', name, angles: {}, areas }, top, 0.5)
    // (Where the trunk only grows: half of its lean and of its shoulders; the hips and the shift stay, since the legs stand by them.)
    else if (how === 'hold') low = { ...top, torso: Object.fromEntries(Object.entries((top.torso ?? {}) as Record<string, number>).map(([m, n]) => [m, m === 'hips' || m === 'shift' ? n : Math.round(n * 50) / 100]).filter(([, n]) => n !== 0)) as CreatorPose['torso'] }
    else low = made(how)
    const one = (p: CreatorPose, level: number): Body => ({ ...p, id: `${emotion}.${level}${variation}`, name, ...key, level })
    return [one(low, from), one(top, 9)]
  })
}
