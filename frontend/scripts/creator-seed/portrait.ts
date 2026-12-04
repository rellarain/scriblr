// Writes the face and hair of the character creator's starter set, taken from the portrait builder (fromPortrait.ts), to
// src/assets/Interfaces/writer/characters/creator/starterFace.json, which creator/starterSet.ts reads. Run with `npm run creator-portrait`, then `npm run creator-seed`.
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { portraitParts } from './fromPortrait'

const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.resolve(here, '../../src/assets/Interfaces/writer/characters/creator/starterFace.json')
const parts = portraitParts()
writeFileSync(out, `[\n${parts.map(p => JSON.stringify(p)).join(',\n')}\n]\n`, 'utf-8')
const byCategory = new Map<string, number>()
for (const p of parts) byCategory.set(p.category, (byCategory.get(p.category) ?? 0) + 1)
const points = parts.reduce((n, p) => n + p.shapes.reduce((m, s) => m + s.points.length, 0), 0)
console.log(`Wrote ${parts.length} parts (${[...byCategory].map(([c, n]) => `${n} ${c}`).join(', ')}), ${points} points, to ${out}`)
if (process.argv.includes('--report')) {
  for (const p of parts) {
    const tally = new Map<string, number>()
    for (const s of p.shapes) { const k = `${s.slot ?? p.slot}/${s.tone}${s.side ? `/${s.side}` : ''}`; tally.set(k, (tally.get(k) ?? 0) + 1) }
    console.log(`${p.id.padEnd(22)} ${String(p.shapes.length).padStart(3)} shapes ${String(p.shapes.reduce((m, s) => m + s.points.length, 0)).padStart(5)} pts  ${[...tally].map(([k, n]) => `${k}:${n}`).join(' ')}`)
  }
}
