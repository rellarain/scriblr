import { CanvasForm } from './CanvasForm'
import { GARMENT_GROUPS, GARMENT_KINDS, type GarmentKind } from './engine/garmentKinds'

// The Garment menu (slice 9f-5), from the tool bar's Garment button: the garment templates in four groups (Tops and bottoms, Dresses and skirts, Outerwear, Shoes and
// accessories), each with its picture. A garment picked is drafted on the test character's body at the Regular fit, as an object of the Clothes group in its layer.

// A garment's picture: its template's outline in a 24 by 24 box.
export function GarmentIcon({ kind, size = 18 }: { kind: Pick<GarmentKind, 'icon'>; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={kind.icon} />
    </svg>
  )
}

export function GarmentMenu({ at, onPick, onClose }: { at: { left: number; top: number }; onPick: (kindId: string) => void; onClose: () => void }) {
  return (
    <CanvasForm at={at} label="Garments" className="cmGarmentMenu" onClose={onClose}>
      <span className="cmNewModelLabel">Garments · drafted on the body</span>
      {GARMENT_GROUPS.map(g => (
        <div key={g.id} className="cmGarmentGroup" role="group" aria-label={g.name}>
          <span className="cmBodyHead">{g.name}</span>
          <div className="cmGarmentGrid">
            {GARMENT_KINDS.filter(k => k.group === g.id).map(k => (
              <button key={k.id} type="button" className="cmGarmentItem" title={`${k.name}: ${k.hint}`} onClick={() => onPick(k.id)}>
                <GarmentIcon kind={k} />
                <span>{k.name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className="cmInsText">Drafted from the test character's measurements at the Regular fit, in the garment's layer, drawn at the front, the side and the back. Fitted parts follow the body; loose parts hang.</p>
    </CanvasForm>
  )
}
