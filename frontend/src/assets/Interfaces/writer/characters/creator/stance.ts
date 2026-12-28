import type { CreatorPose } from '../../../../../api/types'
import { skeletonOf, trunkOf, type Figure } from './figure'
import type { Pt } from './geometry'

// Standing on the ground (FG5). A pose that tilts the hips lifts one hip and drops the other, and one that shifts the body carries both: left as they were,
// the legs would take a foot off the ground or push one through it. So the legs are aimed again from where the trunk puts the hips: both to where the feet
// stand, or the weight on one leg (that leg straight, its foot under the pit of the neck; the other loose, its knee a little forward and its foot out to the
// side). Worked out on the body the pose is made on (the average one), as every pose's angles are.

const r1 = (n: number) => Math.round(n * 10) / 10 || 0
// (A reach to the thousandth: a hundredth of a leg is three units, which would take a foot off the ground.)
const r3 = (n: number) => Math.round(n * 1000) / 1000 || 0
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const go = (a: Pt, len: number, deg: number, k: number): Pt => [a[0] + k * Math.sin((deg * Math.PI) / 180) * len, a[1] + Math.cos((deg * Math.PI) / 180) * len]
// The angle (from hanging straight down, away from the middle) and the reach of a bone of `len` from `a` to `b`.
const aim = (a: Pt, b: Pt, len: number, k: number) => { const dx = (b[0] - a[0]) * k, dy = b[1] - a[1]; return { angle: r1((Math.atan2(dx, dy) * 180) / Math.PI), reach: r3(clamp(Math.hypot(dx, dy) / len, 0.2, 1.2)) } }

// How far from the plumb line (down from the pit of the neck) the foot that bears the weight stands, how far out the other one, how far it is off the ground, how
// much shorter its thigh looks (the knee comes forward) and how far the knee is pushed out of the straight line to its foot (degrees).
const WEIGHT_FOOT = 12, FREE_FOOT = 32, FREE_LIFT = 1.5, FREE_THIGH = 0.965, FREE_KNEE = 4.5

export type Stand = 'R' | 'L' | 'both'
// The pose with its legs aimed again so the feet are on the ground: on both feet, or with the weight on one leg (`R`: the picture's right).
export function standOn(pose: CreatorPose, F: Figure, how: Stand): CreatorPose {
  const T = trunkOf(F, pose), stand = skeletonOf(F), L = F.limbs
  const ground = stand.R.ankle[1], legLen = L.thigh.length + L.shin.length
  const angles = { ...pose.angles } as Record<string, number>, reach = { ...(pose.reach ?? {}) } as Record<string, number>
  const hipOf = (k: 1 | -1) => T.at(k * (F.hip[0] - 100), F.hip[1])
  const put = (key: string, r: number) => { if (Math.abs(r - 1) > 0.0005) reach[key] = r; else delete reach[key] }
  // A leg straight from its hip to a foot.
  const straight = (k: 1 | -1, foot: Pt) => {
    const S = k === 1 ? 'R' : 'L', a = aim(hipOf(k), foot, legLen, k)
    angles[`hip${S}`] = a.angle; angles[`knee${S}`] = a.angle
    put(`hip${S}`, a.reach); put(`knee${S}`, a.reach)
  }
  if (how === 'both') {
    straight(1, [stand.R.ankle[0], ground]); straight(-1, [stand.L.ankle[0], ground])
  } else {
    const w: 1 | -1 = how === 'R' ? 1 : -1, k = -w as 1 | -1, S = k === 1 ? 'R' : 'L'
    const plumb = T.at(0, F.neck.base)[0]
    straight(w, [plumb + w * WEIGHT_FOOT, ground])
    const hip = hipOf(k), foot: Pt = [plumb + k * FREE_FOOT, ground - FREE_LIFT]
    const thigh = r1(aim(hip, foot, legLen, k).angle + FREE_KNEE), knee = go(hip, L.thigh.length * FREE_THIGH, thigh, k), shin = aim(knee, foot, L.shin.length, k)
    angles[`hip${S}`] = thigh; angles[`knee${S}`] = shin.angle
    put(`hip${S}`, FREE_THIGH); put(`knee${S}`, shin.reach)
  }
  return { ...pose, angles: angles as CreatorPose['angles'], reach: reach as CreatorPose['reach'] }
}
