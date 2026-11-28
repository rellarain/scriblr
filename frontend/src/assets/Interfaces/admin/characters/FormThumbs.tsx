import type { ModelAxis, ModelContent, ModelObject } from '../../../../api/types'
import { NO_COLOURING } from './engine/colour'
import { formKey, type Choices } from './engine/forms'
import { drawable, paintDefs, paintShapes, type PaintItem } from './engine/paint'
import { solve } from './engine/rig'
import { PaintDefs, PaintedPath, useSvgPrefix } from './PaintedPath'

// Slice 9f-3: a small picture of each form of an axis, for the Forms tab's cards and the Overview's choices: the object's shapes in that form (its other axes as chosen
// now), all the axis's forms at one scale, in the neutral gray of an uncoloured model. Kept per model and per what the object's own axes show, so choosing a form of
// another object draws nothing again.

export interface Thumbs { viewBox: string; paths: PaintItem[][] }
const cache = new WeakMap<ModelContent, Map<string, Thumbs>>()

export function formThumbs(c: ModelContent, object: ModelObject, axis: ModelAxis, choices: Choices): Thumbs {
  const prefix = `${object.id}.`
  const own: Choices = Object.fromEntries(Object.entries(choices).filter(([k]) => k.startsWith(prefix)))
  const sig = `${object.id}|${axis.id}|${Object.keys(own).sort().map(k => `${k}=${own[k]}`).join(',')}`
  let hit = cache.get(c)
  const known = hit?.get(sig)
  if (known) return known
  const shapes = new Set(object.shapes)
  const solves = axis.options.map(f => solve(c, {}, 'front', { forms: { ...own, [formKey(object.id, axis.id)]: f.id } }))
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  const drawn = solves.map(s => s.order.filter(id => shapes.has(id)))
  solves.forEach((s, i) => { for (const id of drawn[i]) { const b = s.shapes[id].box; x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h) } })
  const any = x1 >= x0
  const w = Math.max(any ? x1 - x0 : 0, 4), h = Math.max(any ? y1 - y0 : 0, 4), pad = Math.max(w, h) * 0.08
  const made: Thumbs = {
    viewBox: `${(any ? x0 : 0) - pad} ${(any ? y0 : 0) - pad} ${w + 2 * pad} ${h + 2 * pad}`,
    paths: solves.map((s, i) => drawable(paintShapes(c, s, { ...NO_COLOURING, forms: { ...own, [formKey(object.id, axis.id)]: axis.options[i].id } }, drawn[i]))),
  }
  if (!hit) { hit = new Map(); cache.set(c, hit) }
  if (hit.size > 40) hit.delete(hit.keys().next().value!)
  hit.set(sig, made)
  return made
}

export function FormThumb({ thumbs, index, className = 'cmFormThumb' }: { thumbs: Thumbs; index: number; className?: string }) {
  const prefix = `${useSvgPrefix()}-${index}`
  const items = thumbs.paths[index] ?? []
  return (
    <svg className={className} viewBox={thumbs.viewBox} aria-hidden="true" focusable="false">
      <PaintDefs defs={paintDefs(items, prefix)} />
      {items.map(p => <PaintedPath key={p.id} item={p} prefix={prefix} className="cmFormShape" />)}
    </svg>
  )
}
