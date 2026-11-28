import { readFileSync, writeFileSync } from 'node:fs'
import type { BodyPart, ModelContent } from '../../src/api/types'
import { NO_COLOURING } from '../../src/assets/Interfaces/admin/characters/engine/colour'
import { OUTLINE_INK, drawable, paintShapes } from '../../src/assets/Interfaces/admin/characters/engine/paint'
import { solve, type View } from '../../src/assets/Interfaces/admin/characters/engine/rig'
import { addBodyPart } from '../../src/assets/Interfaces/admin/characters/BodyPartMenu'
import { normalizeContent } from '../../src/assets/Interfaces/admin/characters/modelContent'

// A page of the starter forms (slice 9f-3): the face of each body template in every form of its axes, at the front and the side, and the hairstyles on the average man.
//   npx vite-node scripts/body-templates/formsPreview.ts <body_templates.json> <out.html>

const [, , from, out] = process.argv
const seed = JSON.parse(readFileSync(from, 'utf-8')) as { templates: Array<{ id: string; content: ModelContent }>; parts: BodyPart[] }
let n = 0
function picture(c: ModelContent, forms: Record<string, string>, view: View = 'front', box = '74 2 52 70', amounts?: Record<string, number>): string {
  const s = solve(c, {}, view, { forms, amounts })
  const items = drawable(paintShapes(c, s, { ...NO_COLOURING, forms }))
  const body = items.map(i => (i.opacity > 0 ? `<path d="${i.d}" fill="${i.fill}"/>` : '') + (i.line ? `<path d="${i.lineD ?? i.d}" fill="none" stroke="${OUTLINE_INK}" stroke-width="${i.line.w}" stroke-linejoin="round"/>` : '')).join('')
  n++
  const [, , w, h] = box.split(' ').map(Number)
  return `<svg viewBox="${box}" width="220" height="${Math.round(220 * h / w)}">${body}</svg>`
}
const cell = (label: string, svg: string) => `<figure>${svg}<figcaption>${label}</figcaption></figure>`
let html = '<!doctype html><html><head><meta charset="utf-8"></head><title>Starter forms</title><style>body{font:12px system-ui;background:#eee}figure{display:inline-block;margin:4px;background:#fff;padding:4px}h2{margin:12px 4px 2px}</style>'
for (const t of seed.templates.filter(x => (process.env.ONLY ?? 'man').split(',').includes(x.id))) {
  const c = normalizeContent(t.content)
  html += `<h2>${t.id}</h2>`
  for (const o of c.objects) for (const a of o.axes ?? []) for (const f of a.options) {
    const forms = { [`${o.id}.${a.id}`]: f.id }
    const close = o.id === 'o_eyes' ? '94 26 24 18' : o.id === 'o_brows' ? '94 24 24 18' : o.id === 'o_nose' ? '88 30 24 20' : '88 44 24 16'
    html += cell(`${o.name} · ${f.name}`, picture(c, forms, 'front', close))
    if (o.id === 'o_nose' || o.id === 'o_eyes') html += cell(`${o.name} · ${f.name} · side`, picture(c, forms, 90, o.id === 'o_nose' ? '106 28 26 22' : '108 26 24 18'))
  }
  html += cell('Eyes · Hooded 40 %', picture(c, { 'o_eyes.shape': 'hooded' }, 'front', '94 26 24 18', { 'o_eyes.shape': 40 }))
  html += cell('Whole face · Round, Heavy, Button, Full', picture(c, { 'o_eyes.shape': 'round', 'o_brows.weight': 'heavy', 'o_nose.shape': 'button', 'o_mouth.shape': 'full' }))
}
const man = normalizeContent(seed.templates.find(t => t.id === 'man')!.content)
const part = seed.parts.find(p => p.id === 'hairstyles')!
let k = 0
const added = addBodyPart(man, part, p => `${p}_h${++k}`)
if ('content' in added) {
  const c = added.content, o = c.objects.find(x => x.layer === 'hair')!
  html += '<h2>hairstyles</h2>'
  for (const f of o.axes![0].options) {
    const forms = { [`${o.id}.${o.axes![0].id}`]: f.id }
    html += cell(f.name, picture(c, forms, 'front', '60 0 80 110')) + cell(`${f.name} · side`, picture(c, forms, 90, '60 0 80 110')) + cell(`${f.name} · back`, picture(c, forms, 'back', '60 0 80 110'))
  }
}
writeFileSync(out, html)
console.log(`wrote ${out}: ${n} pictures`)
