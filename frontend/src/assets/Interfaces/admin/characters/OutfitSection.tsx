import type { GarmentLayer, ModelContent, ModelPreset } from '../../../../api/types'
import { BookmarkIcon, LockIcon, UnlockIcon } from '../../../icons'
import { LAYER_NAMES, garmentKindById } from './engine/garmentKinds'
import { layerLockKey, outfitRows, outfitsOf } from './engine/outfits'
import { GarmentIcon } from './GarmentMenu'

// The Outfit section (slice 9f-5) in the shape editor's Overview: the named outfits to start from, Save as an outfit, and a row per layer (Underwear, Base, Mid, Outer,
// Accessories) with its garments as chips, None, and a lock that keeps the row as it is when the look is rolled. Choosing here changes only what the test character wears.

export interface OutfitActions {
  hidden: string[]
  locks: string[]
  // the named outfit on now (null: none)
  on: string | null
  onStart: (preset: ModelPreset) => void
  onSave: () => void
  onWear: (objectId: string) => void
  onNone: (layer: GarmentLayer) => void
  toggleLock: (key: string) => void
}

const NOTES: Partial<Record<GarmentLayer, string>> = { base: 'a top and a bottom, or a dress', accessory: 'any of them' }

export function OutfitSection({ content, actions }: { content: ModelContent; actions: OutfitActions }) {
  const rows = outfitRows(content, actions.hidden)
  const named = outfitsOf(content)
  return (
    <div className="cmDraw" role="group" aria-label="Outfit">
      <h3 className="cmInsSub">Outfit</h3>
      {named.length > 0 && (
        <div className="cmPalLine">
          <span className="cmBodyLabel">Start from</span>
          <div className="cmChips" role="group" aria-label="Start from an outfit">
            {named.map(p => <button key={p.id} type="button" className={`cmChip cmChip--wide${actions.on === p.id ? ' cmChip--on' : ''}`} aria-pressed={actions.on === p.id} onClick={() => actions.onStart(p)}>{p.name.trim() || 'Untitled outfit'}</button>)}
          </div>
        </div>
      )}
      <div className="cmInline">
        <button type="button" className="cmBtn cmBtn--small" onClick={actions.onSave}><BookmarkIcon size={12} /> Save as an outfit</button>
      </div>
      <p className="cmInsText">An outfit sets a garment (or none) for every layer; change one in its row. A garment in a row takes the place of the one for the same part.</p>
      {rows.map(row => {
        const key = layerLockKey(row.layer), locked = actions.locks.includes(key), title = LAYER_NAMES[row.layer]
        return (
          <div key={row.layer} className="cmPalRow" role="group" aria-label={title}>
            <div className="cmFormRowHead">
              <span className="cmBodyHead">{title}{NOTES[row.layer] && <small> · {NOTES[row.layer]}</small>}</span>
              <button type="button" className={`cmIconBtn cmIconBtn--small${locked ? ' cmIconBtn--on' : ''}`} aria-pressed={locked} aria-label={`${locked ? 'Unlock' : 'Lock'} ${title}`}
                title={locked ? 'Locked: Roll leaves it' : 'Lock it: Roll leaves it'} onClick={() => actions.toggleLock(key)}>{locked ? <LockIcon size={12} /> : <UnlockIcon size={12} />}</button>
            </div>
            {row.garments.length === 0
              ? <span className="cmInsText">None made yet: add one from the Garment menu.</span>
              : (
                <div className="cmChips" role="group" aria-label={`${title} worn`}>
                  <button type="button" className={`cmChip cmChip--wide${row.worn.length === 0 ? ' cmChip--on' : ''}`} aria-pressed={row.worn.length === 0} onClick={() => actions.onNone(row.layer)}>None</button>
                  {row.garments.map(o => {
                    const on = row.worn.includes(o.id), kind = garmentKindById(o.garment!.kind)
                    return (
                      <button key={o.id} type="button" className={`cmChip cmChip--wide cmChip--garment${on ? ' cmChip--on' : ''}`} aria-pressed={on} onClick={() => actions.onWear(o.id)}>
                        {kind && <GarmentIcon kind={kind} size={14} />}{o.name.trim() || 'Untitled garment'}
                      </button>
                    )
                  })}
                </div>
              )}
          </div>
        )
      })}
    </div>
  )
}
