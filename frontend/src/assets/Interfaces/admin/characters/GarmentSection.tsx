import type { FoldCause, GarmentFit, GarmentLayer, ModelContent, ModelGarmentEase, ModelObject } from '../../../../api/types'
import { RestoreIcon } from '../../../icons'
import type { FoldRow } from './engine/folds'
import { CAUSES, CAUSE_NAMES, FABRICS, FITS, FIT_NAMES, GARMENT_LAYER_ORDER, LAYER_NAMES, easeFields, fabricById, garmentKindById } from './engine/garmentKinds'
import { Stepper } from './Stepper'

// The Garment section (slice 9f-5) in the Look tab of a garment's object: the template it was made from (and Refit to the body), its layer, its fit and ease, its fabric, how it is
// painted, its folds (by cause, each kept, moved or deleted, their depth, back to automatic) and the angles it is drawn at. A change refits the garment (and what is worn over it).

export interface GarmentActions {
  onRefit: () => void
  onLayer: (layer: GarmentLayer) => void
  onFit: (fit: Exclude<GarmentFit, 'custom'>) => void
  onEase: (key: keyof ModelGarmentEase, value: number) => void
  onFabric: (fabric: string) => void
  onCloth: (stiffness: number, weight: number) => void
  // what the layer note says it is worn over (null: nothing)
  over: { name: string; layer: string; cm: number; thick: number } | null
  // folds
  folds: FoldRow[]
  selectedFold: string | null
  onSelectFold: (id: string | null) => void
  onFoldsOn: (on: boolean) => void
  onCause: (cause: FoldCause, on: boolean) => void
  onDepth: (dir: -1 | 1, big: boolean) => void
  onKeep: (id: string) => void
  onDelete: (id: string) => void
  onRestore: (id: string) => void
  onAutomatic: () => void
  // turning: the angle the canvas shows now, and turning it (absent while figures are drawn from the front only)
  angle?: number
  onTurn?: (angle: number) => void
}

const STATUS: Record<FoldRow['status'], string> = { auto: 'from the pose', kept: 'kept', moved: 'moved', deleted: 'deleted' }
// A garment's name inside a sentence: "Shirt" as "shirt", a name that is not a plain word ("T-shirt") as it is.
const inSentence = (name: string) => (/^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name)

export function GarmentSection({ object, actions }: { content: ModelContent; object: ModelObject; actions: GarmentActions }) {
  const g = object.garment!
  const kind = garmentKindById(g.kind)
  const fields = easeFields(g.part)
  const fabric = fabricById(g.fabric)
  const easeLabel = (key: keyof ModelGarmentEase) => (key === 'sleeve' ? `${g.ease[key] > 0 ? '+' : ''}${g.ease[key]}` : String(g.ease[key]))
  const step = (key: keyof ModelGarmentEase) => (dir: -1 | 1, big: boolean) => actions.onEase(key, g.ease[key] + dir * (big ? 5 : 1))
  const trims = (kind?.details ?? []).filter(d => ['buttons', 'buckle', 'cuffs', 'hemBand', 'sole', 'straps'].includes(d))
  return (
    <>
      <div className="cmDraw" role="group" aria-label="Garment">
        <h3 className="cmInsSub">Garment</h3>
        <div className="cmInline">
          <span className="cmInsText">Made from the {kind ? kind.name : 'unknown'} template.</span>
          <button type="button" className="cmBtn" onClick={actions.onRefit}>Refit to the body</button>
        </div>
        <span className="cmBodyHead">Layer</span>
        <div className="cmChips" role="group" aria-label="Layer of the garment">
          {GARMENT_LAYER_ORDER.map(l => <button key={l} type="button" className={`cmChip cmChip--wide${g.layer === l ? ' cmChip--on' : ''}`} aria-pressed={g.layer === l} onClick={() => actions.onLayer(l)}>{LAYER_NAMES[l]}</button>)}
        </div>
        <p className="cmInsText">{actions.over ? `Over the ${inSentence(actions.over.name)} (${actions.over.layer}): it clears its cloth, ${actions.over.thick.toFixed(1)} cm thick, ${actions.over.cm.toFixed(1)} cm from the body. ` : 'Nothing is worn under it here. '}A layer above clears every layer under it.</p>
        <span className="cmBodyHead">Fit</span>
        <div className="cmChips" role="group" aria-label="Fit of the garment">
          {FITS.map(f => <button key={f} type="button" className={`cmChip cmChip--wide${g.fit === f ? ' cmChip--on' : ''}`} aria-pressed={g.fit === f} onClick={() => actions.onFit(f)}>{FIT_NAMES[f]}</button>)}
          {g.fit === 'custom' && <span className="cmChip cmChip--wide cmChip--on" aria-label="Fit: custom">Custom</span>}
        </div>
        <span className="cmBodyHead">Ease, cm over the body</span>
        <div className="cmEaseGrid">
          {fields.map(f => <Stepper key={f.key} label={f.name} value={easeLabel(f.key)} onStep={step(f.key)} lowerOff={g.ease[f.key] <= (f.key === 'sleeve' ? -30 : -10)} raiseOff={g.ease[f.key] >= (f.key === 'sleeve' ? 30 : 80)} />)}
        </div>
        <p className="cmInsText">{g.fit === 'custom' ? 'Numbers of its own (Custom).' : `${FIT_NAMES[g.fit]} for ${kind ? `a ${kind.name.toLowerCase()}` : 'it'}.`} Change a number and the chip reads Custom; the ease is kept as the body sliders change.</p>
        <span className="cmBodyHead">Fabric</span>
        <div className="cmChips" role="group" aria-label="Fabric of the garment">
          {FABRICS.map(f => <button key={f.id} type="button" className={`cmChip cmChip--wide${g.fabric === f.id ? ' cmChip--on' : ''}`} aria-pressed={g.fabric === f.id} onClick={() => actions.onFabric(f.id)}>{f.name}</button>)}
        </div>
        <div className="cmEaseGrid">
          <Stepper label="Stiffness" value={String(g.stiffness)} onStep={(d, big) => actions.onCloth(g.stiffness + d * (big ? 10 : 5), g.weight)} lowerOff={g.stiffness <= 0} raiseOff={g.stiffness >= 100} bigBy={10} />
          <Stepper label="Weight" value={`${g.weight} g/m²`} onStep={(d, big) => actions.onCloth(g.stiffness, g.weight + d * (big ? 100 : 10))} lowerOff={g.weight <= 30} raiseOff={g.weight >= 900} bigBy={100} />
        </div>
        <p className="cmInsText">{fabric ? `${fabric.name}.` : 'A fabric of its own.'} Stiff, heavy cloth makes a few large folds and swings slowly; light cloth many small ones, close to the body.</p>
        <span className="cmBodyHead">Paint</span>
        <p className="cmInsText">{g.part === 'feet' ? 'The shoes from Shoes; the soles from the Accent' : g.part === 'waist' ? 'The belt from Shoes; the buckle from the Accent' : `The cloth from Clothes${trims.length ? '; the trims from the Accent' : ''}`}, as the template made them (any shape can change in the Colour tab).</p>
      </div>
      <FoldsSection garment={g} actions={actions} />
      {actions.onTurn && actions.angle !== undefined && <div className="cmDraw" role="group" aria-label="Turning">
        <h3 className="cmInsSub">Turning</h3>
        <div className="cmChips" role="group" aria-label="Drawn at">
          {[{ at: 0, name: 'Front' }, { at: 90, name: 'Side' }, { at: 180, name: 'Back' }].map(v => {
            const on = Math.round(((actions.angle! % 360) + 360) % 360) === v.at
            return <button key={v.at} type="button" className={`cmChip cmChip--wide${on ? ' cmChip--on' : ''}`} aria-pressed={on} onClick={() => actions.onTurn!(v.at)}>{v.name}</button>
          })}
        </div>
        <p className="cmInsText">Drafted at the front, the side and the back; the ¾ views blend between them. Refit to the body draws all three again.</p>
      </div>}
    </>
  )
}

function FoldsSection({ garment: g, actions }: { garment: NonNullable<ModelObject['garment']>; actions: GarmentActions }) {
  const rows = actions.folds
  const sel = rows.find(r => r.id === actions.selectedFold) ?? null
  const kept = rows.filter(r => r.status === 'kept').length, deleted = rows.filter(r => r.status === 'deleted').length
  return (
    <div className="cmDraw" role="group" aria-label="Folds">
      <h3 className="cmInsSub">Folds</h3>
      <div className="cmChips"><button type="button" className={`cmChip cmChip--wide${g.folds ? ' cmChip--on' : ''}`} aria-pressed={g.folds} onClick={() => actions.onFoldsOn(!g.folds)}>Folds from the pose</button></div>
      {g.folds && (
        <>
          <span className="cmBodyHead">Causes</span>
          <div className="cmChips" role="group" aria-label="Causes of folds">
            {CAUSES.map(c => { const on = g.causes.includes(c); return <button key={c} type="button" className={`cmChip cmChip--wide${on ? ' cmChip--on' : ''}`} aria-pressed={on} onClick={() => actions.onCause(c, !on)}>{CAUSE_NAMES[c]}</button> })}
          </div>
          <p className="cmInsText">{rows.length ? `${rows.length - deleted} from the pose${kept ? ` · ${kept} kept` : ''}${deleted ? ` · ${deleted} deleted` : ''}.` : 'None now: pose the figure (a bent elbow or knee), let a hem hang, or wear it tight.'}</p>
          {CAUSES.filter(c => g.causes.includes(c)).map(c => {
            const list = rows.filter(r => r.cause === c)
            if (!list.length) return null
            return (
              <div key={c} className="cmFoldGroup" role="group" aria-label={CAUSE_NAMES[c]}>
                <span className="cmBodyHead">{CAUSE_NAMES[c]} <small>{list[0].where}</small></span>
                <ul className="cmFoldList">
                  {list.map(r => (
                    <li key={r.id} className={`cmFoldRow${actions.selectedFold === r.id ? ' cmFoldRow--on' : ''}`}>
                      <button type="button" className="cmFoldPick" aria-pressed={actions.selectedFold === r.id} disabled={r.status === 'deleted'} onClick={() => actions.onSelectFold(actions.selectedFold === r.id ? null : r.id)}>
                        <span>{r.name}</span><small>{r.where !== list[0].where ? `${r.where} · ` : ''}{STATUS[r.status]}</small>
                      </button>
                      {r.status === 'deleted' && <button type="button" className="cmBtn cmBtn--small" onClick={() => actions.onRestore(r.id)}>Bring back</button>}
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
          {sel && (
            <div className="cmInline" role="group" aria-label={`The selected fold: ${sel.name}`}>
              <button type="button" className="cmBtn" aria-pressed={sel.status === 'kept'} onClick={() => (sel.status === 'kept' ? actions.onRestore(sel.id) : actions.onKeep(sel.id))}>{sel.status === 'kept' ? 'Let it follow' : 'Keep'}</button>
              <button type="button" className="cmBtn" onClick={() => actions.onDelete(sel.id)}>Delete</button>
              {sel.status === 'moved' && <button type="button" className="cmBtn" onClick={() => actions.onRestore(sel.id)}>Put back</button>}
            </div>
          )}
          <Stepper label="Depth" value={`${g.depth} %`} onStep={actions.onDepth} lowerOff={g.depth <= 0} raiseOff={g.depth >= 100} bigBy={25} />
          <p className="cmInsText">The selected fold: drag it on the canvas to move it (it keeps its place on the cloth as the pose changes a little); Keep holds it as drawn; Delete keeps it out.</p>
          <button type="button" className="cmBtn" disabled={!(g.edits ?? []).length} onClick={actions.onAutomatic}><RestoreIcon size={12} /> Back to automatic</button>
        </>
      )}
    </div>
  )
}
