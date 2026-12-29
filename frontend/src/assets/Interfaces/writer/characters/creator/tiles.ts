import type { CharacterLibrary, CreatorCategory, CreatorLimbId, CreatorLook, CreatorPart } from '../../../../../api/types'
import { chainOf } from './limbEnds'
import { choose, defaultLook, MULTI } from './look'
import type { Box, CreatorCrop, Drawing } from './render'

// The writers' tiles: what each tile of the creator shows. The writers' creator (CreatorSection) draws a tile of each part on the writer's character; the admin's
// editor shows the tile a part will have, on the starter character.

// The crop of a category's tiles; an accessory's is where it is worn (glasses on the face, a belt at the waist, a bag on the torso).
const CROPS: Record<CreatorCategory, CreatorCrop> = {
  body: 'figure', head: 'head', ears: 'ears', eyes: 'eyes', brows: 'brows', nose: 'nose', mouth: 'mouth', marks: 'face', facialHair: 'face', hair: 'head',
  top: 'torso', bottom: 'legs', dress: 'long', outer: 'long', shoes: 'feet', accessory: 'torso',
}
export function tileCropOf(part: Pick<CreatorPart, 'category' | 'area' | 'id'>): CreatorCrop {
  if (part.category === 'accessory') return part.area === 'head' ? 'face' : part.id.includes('belt') ? 'waist' : 'torso'
  return CROPS[part.category]
}

// The look as a tile draws it: a picture of the head (the crop ends at the neck) leaves out the body below it and every garment, and keeps only what is worn on the
// head (glasses), so a tab of many tiles draws quickly.
export const HEAD_CROPS: CreatorCrop[] = ['head', 'face', 'eyes', 'brows', 'nose', 'mouth', 'ears']
export function tileLook(library: CharacterLibrary, look: CreatorLook, crop: CreatorCrop): CreatorLook {
  if (!HEAD_CROPS.includes(crop)) return look
  const onHead = (look.parts.accessory ?? []).filter(id => library.parts.find(p => p.id === id)?.area === 'head')
  return {
    ...look, pose: 'standing',
    parts: { ...look.parts, body: ['body.neck'], top: [], bottom: [], dress: [], outer: [], shoes: [], accessory: onHead },
  }
}

// A picture of a body on the Body tab (FG6): the character standing in close clothes (a tank top and shorts, in the look's own colours) with nothing over them and
// no shoes, so the body shows whatever they wear; what is worn on the head stays. A library without the two (the admin took one out) keeps the look's own clothes.
export const CLOSE_CLOTHES = { top: 'top.tank', bottom: 'bottom.shorts' } as const
export function bodyTileLook(library: Pick<CharacterLibrary, 'parts'>, look: CreatorLook): CreatorLook {
  const has = (id: string) => library.parts.some(p => p.id === id)
  if (!has(CLOSE_CLOTHES.top) || !has(CLOSE_CLOTHES.bottom)) return { ...look, pose: 'standing' }
  const onHead = (look.parts.accessory ?? []).filter(id => library.parts.find(p => p.id === id)?.area === 'head')
  return { ...look, pose: 'standing', parts: { ...look.parts, top: [CLOSE_CLOTHES.top], bottom: [CLOSE_CLOTHES.bottom], dress: [], outer: [], shoes: [], accessory: onHead } }
}

// (FG7) The box of a picture of one limb, five wide to eight tall as a tall tile is: the whole limb as the figure stands (so every picture of a limb is the
// same box, wherever the limb ends), with the side of the body beside it. And the long sleeve and the trousers a picture of a limb's cloth wears, where the
// library has them (what is done with a sleeve does not show on a tank top).
export function limbBox(drawing: Pick<Drawing, 'skeleton'>, id: CreatorLimbId): Box {
  const s = id.endsWith('R') ? drawing.skeleton.R : drawing.skeleton.L
  const pts = chainOf(id) === 'arm' ? [s.shoulder, s.elbow, s.wrist, s.fingertips] : [s.hip, s.knee, s.ankle, s.toe]
  const ys = pts.map(p => p[1]), top = Math.min(...ys) - 34, h = Math.max(...ys) - top + 30, w = h * (5 / 8)
  // (The limb is toward the picture's outer side of its box, so the body beside it shows.)
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, toward = id.endsWith('R') ? -1 : 1
  return { x: cx + toward * w * 0.14 - w / 2, y: top, w, h }
}
export const LONG_CLOTHES = { arm: ['top', 'top.longsleeve'], leg: ['bottom', 'bottom.trousers'] } as const
export function limbClothLook(library: Pick<CharacterLibrary, 'parts'>, look: CreatorLook, id: CreatorLimbId): CreatorLook {
  const [category, part] = LONG_CLOTHES[chainOf(id)]
  return library.parts.some(p => p.id === part) ? { ...look, parts: { ...look.parts, [category]: [part], dress: [] } } : look
}

// A part's tile on a look (the starter character's when none is given): the look cropped to where the part is, with it chosen (alone in its category, for a
// category of several). Ears are shown with the hair cut short.
export function partTileLook(library: CharacterLibrary, part: CreatorPart, look: CreatorLook = defaultLook()): CreatorLook {
  const base = tileLook(library, look, tileCropOf(part))
  const l = part.category === 'ears' ? { ...base, parts: { ...base.parts, hair: ['hair.buzz'] } } : base
  if (part.category === 'body') return l
  return MULTI.includes(part.category) ? choose({ ...l, parts: { ...l.parts, [part.category]: [] } }, part.category, part.id) : choose(l, part.category, part.id)
}
