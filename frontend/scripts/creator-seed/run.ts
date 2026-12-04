// Writes the character creator's starter set (src/assets/Interfaces/writer/characters/creator/starterSet.ts) to backend/app/seed/character_library.json: the
// library a new install draws characters with until the admin keeps one. Run with `npm run creator-seed` after changing the starter set (raise its SEED_VERSION).
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { starterLibrary } from '../../src/assets/Interfaces/writer/characters/creator/starterSet'

const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.resolve(here, '../../../backend/app/seed/character_library.json')
const lib = starterLibrary()
writeFileSync(out, JSON.stringify(lib) + '\n', 'utf-8')
console.log(`Wrote seed ${lib.seedVersion}: ${lib.parts.length} parts, ${lib.palettes.length} palettes, ${lib.poses.length} poses, ${lib.expressions.length} expressions, ${lib.items.length} item pictures to ${out}`)
