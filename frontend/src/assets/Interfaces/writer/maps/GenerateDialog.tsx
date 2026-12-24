import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import type { MapDoc, MapLevel, MapShape, MapUnits } from '../../../../api/types'
import { DiceIcon, SparkleIcon } from '../../../icons'
import { CommitNumber, Field } from './MapFields'
import { resolveBiome, type BiomeIndex } from './mapBiomes'
import {
  GEN_BIOMES, GEN_LEVELS, GEN_SIZES, LAND_RANGE, MAX_RIVERS, SEED_MAX, defaultSettings, describeGenerated, generateMap, generatedCreate, rollSeed,
  type GenBiome, type GenerateSettings, type LandMasses,
} from './mapGenerate'
import { allRings } from './mapOutline'
import { contoursFromHeights } from './mapConvertHeights'
import type { Maps } from './useMaps'

const MASSES: Array<{ id: LandMasses; name: string }> = [{ id: 1, name: '1' }, { id: 2, name: '2' }, { id: 3, name: '3' }, { id: 'many', name: 'Many' }]
const PREVIEW_LAYER = 'terrain'

// The shapes of a generated map put on a new map's biomes layer (the Environment). ST8: its hills and mountains made contours and spot heights (with
// `biomes`; without them, as the generator made them).
export function withGenerated(doc: MapDoc, shapes: MapShape[], biomes?: BiomeIndex): MapDoc {
  const layer = doc.layers.find(l => l.kind === 'terrain')
  if (!layer) return doc
  const next = { ...doc, shapes: [...doc.shapes, ...shapes.map(sh => ({ ...sh, layerId: layer.id }))] }
  if (!biomes) return next
  const taken = new Set(next.shapes.map(s => s.id))
  let n = 0
  const makeId = (prefix: string) => { let id = `${prefix}_g${n += 1}`; while (taken.has(id)) id = `${prefix}_g${n += 1}`; taken.add(id); return id }
  const out = contoursFromHeights(next, biomes, makeId)
  return out ? { ...next, shapes: out.shapes } : next
}

// Generate a map (M6): a dialog over the Maps console. The settings on the left (the level and size, how much is land, how many land masses, a smooth or
// rough coast, the biomes to use, how many rivers and the seed, with a button that rolls a new one), a preview on the right that follows them, and Make
// the map, which makes a new map with those shapes on its Environment layer and opens it. Offline: the same seed always makes the same map.
export function GenerateDialog({ m, level, units, biomes, onClose }: { m: Maps; level?: MapLevel; units: MapUnits; biomes: BiomeIndex; onClose: () => void }) {
  const [s, setS] = useState<GenerateSettings>(() => defaultSettings(level, rollSeed()))
  const set = (patch: Partial<GenerateSettings>) => setS(old => ({ ...old, ...patch }))
  // The preview follows the settings a moment behind (a slider moves freely).
  const shown = useDeferredValue(s)
  const map = useMemo(() => generateMap(shown, PREVIEW_LAYER, units), [shown, units])
  const size = GEN_SIZES.find(z => z.id === shown.size) ?? GEN_SIZES[1]
  const [busy, setBusy] = useState(false)
  const first = useRef<HTMLSelectElement | null>(null)
  useEffect(() => { first.current?.focus() }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const toggle = (id: GenBiome) => set({ biomes: s.biomes.includes(id) ? s.biomes.filter(b => b !== id) : GEN_BIOMES.map(b => b.id).filter(b => b === id || s.biomes.includes(b)) })
  const seedOk = s.seed.trim() !== ''

  async function make() {
    if (!seedOk) return
    setBusy(true)
    const made = generateMap(s, PREVIEW_LAYER, units)
    const id = await m.create(generatedCreate(s, units), true, doc => withGenerated(doc, made.shapes, biomes))
    setBusy(false)
    if (id) onClose()
  }

  const colour = (id: string) => resolveBiome(biomes, id).color
  const pathOf = (sh: MapShape) => allRings(sh).map(r => `M${r.map(p => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join('L')}Z`).join('')
  return (
    <div className="mapGenScrim" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <form className="mapGen" role="dialog" aria-modal="true" aria-label="Generate a map" noValidate onSubmit={e => { e.preventDefault(); void make() }}>
        <div className="mapGenFields">
          <h3 className="mapGenTitle">Generate a map</h3>
          <p className="mapHint">A starting map made of ordinary shapes on the Environment layer, for you to change. Nothing goes on Built.</p>
          <div className="mapGenPair">
            <Field label="Level">
              <select ref={first} className="mapSelect" aria-label="Level" value={s.level} onChange={e => set({ level: e.target.value as MapLevel })}>
                {GEN_LEVELS.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </Field>
            <Field label="Size">
              <select className="mapSelect" aria-label="Size" value={s.size} onChange={e => set({ size: e.target.value as GenerateSettings['size'] })}>
                {GEN_SIZES.map(z => <option key={z.id} value={z.id}>{`${z.name} · ${z.width} × ${z.height}`}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Land and water">
            <div className="mapGenRange">
              <input
                type="range" className="mapRange" aria-label="Land and water" aria-valuetext={`${s.land}% land`} min={LAND_RANGE.min} max={LAND_RANGE.max} step={LAND_RANGE.step}
                value={s.land} onChange={e => set({ land: Number(e.target.value) })}
              />
              <span className="mapHint">{s.land}% land</span>
            </div>
          </Field>
          <div className="mapGenPair">
            <Field label="Land masses">
              <div className="mapSizes" role="group" aria-label="Land masses">
                {MASSES.map(o => <button key={o.id} type="button" className="mapChip" aria-pressed={s.masses === o.id} onClick={() => set({ masses: o.id })}>{o.name}</button>)}
              </div>
            </Field>
            <Field label="Coast">
              <div className="mapSizes" role="group" aria-label="Coast">
                {(['smooth', 'rough'] as const).map(c => <button key={c} type="button" className="mapChip" aria-pressed={s.coast === c} onClick={() => set({ coast: c })}>{c === 'smooth' ? 'Smooth' : 'Rough'}</button>)}
              </div>
            </Field>
          </div>
          <Field label="Biomes to use">
            <div className="mapChecks" role="group" aria-label="Biomes to use">
              {GEN_BIOMES.map(b => (
                <label key={b.id} className="mapCheck" title={b.drawn}>
                  <input type="checkbox" checked={s.biomes.includes(b.id)} onChange={() => toggle(b.id)} />{b.name}
                </label>
              ))}
            </div>
          </Field>
          <div className="mapGenPair">
            <Field label="Rivers"><CommitNumber label="Rivers" value={s.rivers} min={0} max={MAX_RIVERS} onCommit={rivers => set({ rivers })} live /></Field>
            <Field label="Seed">
              <div className="mapRow mapGenSeed">
                <input type="text" className="mapInput" aria-label="Seed" title="The same seed always makes the same map" value={s.seed} maxLength={SEED_MAX} onChange={e => set({ seed: e.target.value })} />
                <button type="button" className="mapIconBtn" aria-label="Roll a new seed" title="Roll a new seed" onClick={() => set({ seed: rollSeed() })}><DiceIcon size={16} /></button>
              </div>
            </Field>
          </div>
          <div className="mapGenActions">
            <button type="button" className="mapIconBtn" onClick={onClose}>Cancel</button>
            <button type="submit" className="mapIconBtn mapPrimary" disabled={busy || !seedOk}><SparkleIcon size={16} />Make the map</button>
          </div>
        </div>
        <div className="mapGenPreview">
          <span className="mapLabel" aria-hidden="true">Preview</span>
          <svg className="mapGenSvg" viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`Preview of the generated map: ${describeGenerated(map)}`}>
            <rect width={size.width} height={size.height} fill={colour('saltwater')} />
            {map.shapes.map(sh => (
              sh.biome
                ? <path key={sh.id} d={pathOf(sh)} fill={colour(sh.biome)} fillRule="evenodd" />
                : <path key={sh.id} className="mapGenHills" d={pathOf(sh)} fillRule="evenodd" />
            ))}
          </svg>
          <p className="mapHint">Change any setting to see it again. The same seed always makes the same map.</p>
        </div>
      </form>
    </div>
  )
}
