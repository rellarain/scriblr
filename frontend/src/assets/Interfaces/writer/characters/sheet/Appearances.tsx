import type { CharacterDoc } from '../../../../../api/types'
import { TrashIcon } from '../../../../icons'
import type { StoryPoint } from '../story'

// Where a character appears: the chapters and scenes they are tagged on (kept on the character, `appearances`). Items read it to know who is in a scene, and the
// inventory opens at the last of them. It stands in the Story area of a form.
export function Appearances({ doc, edit, points }: { doc: CharacterDoc; edit: (change: (d: CharacterDoc) => CharacterDoc, group?: string | null) => void; points: StoryPoint[] }) {
  const pointName = (id: string) => points.find(p => p.id === id)?.label ?? 'A chapter or scene the outline no longer has'
  return (
    <section className="shPoints" aria-label="Where they appear">
      <h5 className="shPointsHead"><span>Where they appear</span></h5>
      {doc.appearances.length === 0 && <p className="charHint">The chapters and scenes {doc.name} is in. Items know from it who is there to hand something to.</p>}
      <ul className="shAppear">
        {doc.appearances.map(id => (
          <li key={id}>
            <span>{pointName(id)}</span>
            <button type="button" className="charIconBtn" aria-label={`Take them out of ${pointName(id)}`} title="Take them out of this" onClick={() => edit(d => ({ ...d, appearances: d.appearances.filter(x => x !== id) }), 'appearances')}><TrashIcon size={16} /></button>
          </li>
        ))}
      </ul>
      {points.length > 0 && (
        <select className="charSelect charSelect--auto" aria-label="Put them in a chapter or scene" value="" onChange={e => { const v = e.target.value; if (v) edit(d => (d.appearances.includes(v) ? d : { ...d, appearances: [...d.appearances, v] }), 'appearances') }}>
          <option value="">Put them in a chapter or scene</option>
          {points.filter(p => !doc.appearances.includes(p.id)).map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      )}
    </section>
  )
}
