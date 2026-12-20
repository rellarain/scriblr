import { useMemo, useState } from 'react'
import type { OutlineNode } from '../../../../../api/types'
import { nodeLabel } from '../../plotTree'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { placeLines } from '../outline/settingsUp'
import { placeName, useAssigning } from '../plot/assignTool'
import { Section } from './parts'

// The places typed on scenes before a scene's place was one of Setting's plotlines, and that are the name of none: each once, with the scenes it is on.
export function placesToSort(nodes: OutlineNode[]): Array<{ name: string; scenes: OutlineNode[] }> {
  const out = new Map<string, { name: string; scenes: OutlineNode[] }>()
  for (const n of nodes) {
    const name = (n.location ?? '').trim()
    if (n.kind !== 'scene' || !name || (n.placeIds ?? []).length) continue
    const key = name.toLowerCase(), had = out.get(key)
    if (had) had.scenes.push(n); else out.set(key, { name, scenes: [n] })
  }
  return [...out.values()]
}

export default function PlacesToSort({ w }: { w: WriterWorkspace }) {
  const ix = useAssigning()!.index
  const waiting = useMemo(() => placesToSort(w.outlineNodes), [w.outlineNodes])
  const lines = useMemo(() => placeLines(w.plotNodes, w.plotNodeById), [w.plotNodes, w.plotNodeById])
  const [sure, setSure] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  if (waiting.length === 0) return null
  const settle = (scenes: OutlineNode[], patch: Partial<OutlineNode>) => { setSure(null); for (const s of scenes) w.updateOutlineNode(s.id, { ...patch, location: '' }) }
  return (
    <Section name="Places to sort">
      <p className="bkSoft">These were typed on scenes and are the name of no place in Setting. They wait here until you say what they are.</p>
      {waiting.map(({ name, scenes }) => (
        <div key={name} className="bkRow bkRow--wrap bkSorted">
          <span className="bkGrow"><b>{name}</b><span className="bkSoft">{placeName(ix, scenes[0])}{scenes.length > 1 ? ` and ${scenes.length - 1} more` : ''}</span></span>
          {lines.length > 0 && <select className="bkShort" aria-label={`Link ${name} to a place`} value="" onChange={e => { if (e.target.value) settle(scenes, { placeIds: [e.target.value] }) }}><option value="">{'Link to a place\u2026'}</option>{lines.map(l => <option key={l.id} value={l.id}>{nodeLabel(l)}</option>)}</select>}
          <button type="button" className="bkBtn" onClick={() => { setFailed(false); w.addPlace(null, name).then(id => { if (id) settle(scenes, { placeIds: [id] }) }, () => setFailed(true)) }}>Make it a place</button>
          <button type="button" className="bkBtn" onClick={() => (sure === name ? settle(scenes, {}) : setSure(name))}>{sure === name ? 'Discard it' : 'Discard'}</button>
        </div>
      ))}
      {failed && <p role="alert">The place could not be made. Nothing was changed.</p>}
    </Section>
  )
}
