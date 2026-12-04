// Writes the starter item pictures (itemArt.ts) to src/assets/Interfaces/writer/characters/creator/starterItems.json, which creator/starterSet.ts reads. Run with
// `npm run creator-items`, then `npm run creator-seed`.
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { itemPictures } from './itemArt'

const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.resolve(here, '../../src/assets/Interfaces/writer/characters/creator/starterItems.json')
const items = itemPictures()
writeFileSync(out, `[\n${items.map(p => JSON.stringify(p)).join(',\n')}\n]\n`, 'utf-8')
const points = items.reduce((n, p) => n + p.shapes.reduce((m, s) => m + s.points.length, 0), 0)
console.log(`Wrote ${items.length} item pictures, ${points} points, to ${out}`)
