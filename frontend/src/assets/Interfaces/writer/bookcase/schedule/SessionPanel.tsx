import { useState } from 'react'
import { FACETS, FACET_LABEL, FACET_UNIT, newTask, type Facet } from '../../../../../lib/facets'
import { isLocked } from '../../../../../lib/planDrop'
import type { EditScope } from '../../../../../lib/shiftEdit'
import { CloseIcon, PlusIcon, TrashIcon } from '../../../../icons'
import { newId } from '../../schedule/ids'
import { RepeatPicker, presetLabel } from '../../schedule/RepeatPicker'
import { TimeRange } from '../../schedule/TimeRange'
import { targetsOf } from './targets'
import type { PlanDesk } from './usePlanDesk'
import type { SessionEditor } from './useSessionEditor'

const SCOPES: Array<[EditScope, string]> = [['this', 'This day'], ['following', 'This and later ones'], ['all', 'All of them']]

// A session as it is made or changed: what it is for, when, how it comes round, an aim, and what to do in it. Each change is kept at once.
export default function SessionPanel({ desk, editor }: { desk: PlanDesk; editor: SessionEditor }) {
  const [added, setAdded] = useState('')
  const [pause, setPause] = useState({ start: '', end: '' })
  const e = editor.editing
  const owner = e && desk.owner(e.ownerId)
  if (!e || !owner) return null
  const s = e.draft
  const repeating = e.orig.recurrence !== null
  const patternFixed = repeating && e.scope === 'this'
  const ticks = desk.ticked(owner.id, e.occurrence)
  const { items } = owner.planner
  const mine = items.filter(i => i.shiftId === e.orig.id)
  const free = items.filter(i => !i.shiftId && !i.doneOn)
  const done = (id: string) => ticks.includes(id) || (!repeating && items.find(i => i.id === id)?.doneOn != null)
  const targets = targetsOf(desk.facts.find(f => f.projectId === owner.projectId))
  const unit = FACET_UNIT[s.facet].many
  const add = () => {
    const label = added.trim()
    if (!label) return
    editor.setItems([...items, newTask(newId('item'), label, desk.today, { facet: s.facet, targetNodeId: s.targetNodeId, targetTree: s.targetTree, shiftId: e.orig.id })])
    setAdded('')
  }
  return (
    <form className="bkCard bkSession" aria-label={e.isNew ? 'New session' : 'Session'} onSubmit={x => x.preventDefault()} onKeyDown={x => { if (x.key === 'Escape') { x.stopPropagation(); editor.close() } }}>
      <div className="bkRow">
        <h3 className="bkGrow">{e.isNew ? 'New session' : 'Session'}</h3>
        <button type="button" className="bkIcon" aria-label={repeating && e.scope === 'this' ? 'Leave out this day' : 'Delete the session'} title={repeating && e.scope === 'this' ? 'Leave out this day' : 'Delete'} onClick={editor.remove}><TrashIcon size={16} /></button>
        <button type="button" className="bkIcon" aria-label="Close the session" title="Close" onClick={editor.close}><CloseIcon size={16} /></button>
      </div>
      {repeating && (
        <div className="bkSeg" role="group" aria-label="Which days to change">
          {SCOPES.map(([v, text]) => <button key={v} type="button" aria-pressed={e.scope === v} onClick={() => editor.setScope(v)}>{text}</button>)}
        </div>
      )}
      <div className="bkFields">
        <label className="bkField bkField--wide"><span>What it is for</span><input value={s.title} maxLength={200} autoFocus={e.isNew} placeholder="Draft the canal scene" onChange={x => editor.change({ title: x.target.value })} /></label>
        {e.isNew && desk.owners.length > 1 && (
          <label className="bkField"><span>Project</span><select value={owner.id} onChange={x => editor.give(x.target.value)}>{desk.owners.map(o => <option key={o.id} value={o.id}>{o.projectId ? o.label : 'None in particular'}</option>)}</select></label>
        )}
        <label className="bkField"><span>Kind of work</span><select value={s.facet} onChange={x => editor.change({ facet: x.target.value as Facet })}>{FACETS.map(f => <option key={f} value={f}>{FACET_LABEL[f]}</option>)}</select></label>
        <label className="bkField"><span>Day</span><input type="date" value={s.date} onChange={x => x.target.value && editor.change({ date: x.target.value })} /></label>
        <div className="bkField bkField--two"><span>Time</span><TimeRange start={s.startSlot} end={s.endSlot} onChange={(startSlot, endSlot) => editor.change({ startSlot, endSlot })} /></div>
        <label className="bkField"><span>Aim ({unit})</span><input type="number" min={0} placeholder="None" value={s.target ?? ''} onChange={x => editor.change({ target: x.target.value === '' ? null : Math.max(0, Number(x.target.value)) })} /></label>
        {targets.length > 0 && (
          <label className="bkField"><span>Working on</span>
            <select value={s.targetNodeId ?? ''} onChange={x => { const t = targets.find(y => y.id === x.target.value); editor.change({ targetNodeId: t?.id ?? null, targetTree: t?.tree ?? null }) }}>
              <option value="">Nothing in particular</option>{targets.map(t => <option key={t.id} value={t.id}>{t.title} ({t.kind})</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="bkField"><span>How it comes round</span>
        {patternFixed ? <p>{presetLabel(s.recurrence)}. Choose the later ones, or all of them, to change it.</p> : <RepeatPicker value={s.recurrence} anchor={s.recurrence?.anchor ?? s.date} allowNone onChange={recurrence => editor.change({ recurrence })} />}
      </div>
      {s.recurrence && !patternFixed && (
        <div className="bkField"><span>Pauses</span>
          {s.pauses.map((q, i) => <div key={`${q.start}${q.end}`} className="bkRow"><span className="bkGrow">{q.start} to {q.end}</span><button type="button" className="bkIcon" aria-label={`Remove the pause from ${q.start}`} title="Remove" onClick={() => editor.change({ pauses: s.pauses.filter((_, j) => j !== i) })}><CloseIcon size={14} /></button></div>)}
          <div className="bkRow">
            <input type="date" aria-label="Pause from" value={pause.start} onChange={x => setPause({ ...pause, start: x.target.value })} /><span>to</span><input type="date" aria-label="Pause to" value={pause.end} onChange={x => setPause({ ...pause, end: x.target.value })} />
            <button type="button" className="bkIcon" aria-label="Add the pause" title="Add" disabled={!pause.start || !pause.end || pause.end < pause.start} onClick={() => { editor.change({ pauses: [...s.pauses, pause] }); setPause({ start: '', end: '' }) }}><PlusIcon size={16} /></button>
          </div>
        </div>
      )}
      <div className="bkField"><span>To do in it</span>
        {mine.map(i => (
          <div key={i.id} className="bkRow">
            <label className="bkCheck bkGrow"><input type="checkbox" checked={done(i.id)} disabled={isLocked(i, mine, x => done(x.id))} onChange={x => desk.tick(owner.id, e.occurrence, i.id, x.target.checked)} /><span>{i.label}</span></label>
            <button type="button" className="bkIcon" aria-label={`Take ${i.label} off the session`} title="Take it off the session" onClick={() => editor.setItems(items.map(x => (x.id === i.id ? { ...x, shiftId: null } : x)))}><CloseIcon size={14} /></button>
          </div>
        ))}
        {free.length > 0 && (
          <select aria-label="Take something from the checklists" value="" onChange={x => x.target.value && editor.setItems(items.map(i => (i.id === x.target.value ? { ...i, shiftId: e.orig.id } : i)))}>
            <option value="">Take something from the checklists</option>{free.map(i => <option key={i.id} value={i.id}>{i.label}</option>)}
          </select>
        )}
        <input aria-label="Add something to do in it" placeholder="Add something, then Enter" value={added} onChange={x => setAdded(x.target.value)} onKeyDown={x => { if (x.key === 'Enter') { x.preventDefault(); add() } }} />
      </div>
    </form>
  )
}
