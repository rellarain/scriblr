import { useMemo, useState } from 'react'
import { FACETS, FACET_LABEL, PHASE_STATUSES, PHASE_STATUS_LABEL, newPhase, type Facet, type Phase, type Planner, type Routine } from '../../../../../lib/facets'
import { removePhase } from '../../../../../lib/planEdit'
import { planRows, rowKey } from '../../../../../lib/planRows'
import { routineWindow } from '../../../../../lib/recurrence'
import { CheckIcon, PlusIcon, TrashIcon } from '../../../../icons'
import { newId } from '../../schedule/ids'
import { RepeatPicker } from '../../schedule/RepeatPicker'
import type { PlanDesk, PlanOwner } from '../schedule/usePlanDesk'
import { Section } from './parts'
import { cadence, phaseLines } from './phaseLines'

// The project's plan in Project settings: its phases on one chart, each opening to be changed, and its routines.

// A button that deletes when it is pressed again.
export function SureDelete({ label, sure: sureText, onDelete }: { label: string; sure: string; onDelete: () => void }) {
  const [sure, setSure] = useState(false)
  return <button type="button" className="bkBtn" aria-label={sure ? undefined : label} onBlur={() => setSure(false)} onClick={() => (sure ? onDelete() : setSure(true))}><TrashIcon size={14} /> {sure ? sureText : 'Delete'}</button>
}

export function Phases({ owner, desk }: { owner: PlanOwner; desk: PlanDesk }) {
  const plan = owner.planner, set = (next: Planner) => owner.setPlanner(next)
  const { lines, now } = useMemo(() => phaseLines(plan, desk.today), [plan, desk.today])
  const outline = desk.facts.find(f => f.projectId === owner.projectId)?.outline
  const rows = useMemo(() => planRows(outline ?? [], owner.label), [outline, owner.label])
  const [open, setOpen] = useState<string | null>(null)
  const change = (id: string, patch: Partial<Phase>) => set({ ...plan, phases: plan.phases.map(p => (p.id === id ? { ...p, ...patch } : p)) })
  const add = () => {
    const last = plan.phases.map(p => p.end).filter((d): d is string => !!d).sort().pop() ?? null
    const phase = newPhase(newId('phase'), '', { order: plan.phases.reduce((n, p) => Math.max(n, p.order + 1), 0), start: last, status: plan.phases.length ? 'planned' : 'active' })
    set({ ...plan, phases: [...plan.phases, phase] })
    setOpen(phase.id)
  }
  return (
    <Section name="Plan" tools={<button type="button" className="bkBtn" onClick={add}><PlusIcon size={14} /> Phase</button>}>
      {lines.length === 0 && <p className="bkSoft">No phases yet. A phase is a stretch of the work, such as plotting, drafting or revising, with its own dates and checklists.</p>}
      <div className="bkPhases">
        {lines.map(({ phase: p, ...line }) => {
          const name = p.title.trim() || 'Untitled phase', of = rows.find(r => r.key === rowKey(p.level, p.nodeId)), whose = p.level === 'project' ? '' : of ? `, ${of.title}` : ', on a part that is gone'
          const isOpen = open === p.id
          return (
            <div key={p.id} className="bkPhaseBox">
              <button type="button" className={`bkPhase bkPhase--${p.status}`} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.id)}>
                <span className="bkPhaseTrack" aria-hidden="true">{line.dated && <i style={{ left: `${line.left}%`, width: `${line.width}%` }}>{line.all > 0 && <i style={{ width: `${(line.done / line.all) * 100}%` }} />}</i>}{now !== null && <u style={{ left: `${now}%` }} />}</span>
                <span className="bkPhaseSay">{p.status === 'done' && <CheckIcon size={14} />}<b>{name}</b>{whose}<span className={line.late ? 'bkWhen bkWhen--late' : 'bkWhen'}>{line.say}</span></span>
              </button>
              {isOpen && (
                <div className="bkDetails" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(null) } }}>
                  <div className="bkFields">
                    <label className="bkField"><span>Name</span><input value={p.title} maxLength={200} autoFocus={!p.title} placeholder="Drafting" onChange={e => change(p.id, { title: e.target.value })} /></label>
                    <label className="bkField"><span>For</span>
                      <select value={rowKey(p.level, p.nodeId)} onChange={e => { const row = rows.find(r => r.key === e.target.value); if (row) change(p.id, { level: row.level, nodeId: row.nodeId }) }}>
                        {rows.map(r => <option key={r.key} value={r.key}>{r.level === 'project' ? 'The whole project' : r.title}</option>)}{!of && <option value={rowKey(p.level, p.nodeId)}>A part that is gone</option>}
                      </select>
                    </label>
                    <label className="bkField"><span>Starts</span><input type="date" value={p.start ?? ''} onChange={e => change(p.id, { start: e.target.value || null, ...(e.target.value && p.end && p.end < e.target.value ? { end: e.target.value } : {}) })} /></label>
                    <label className="bkField"><span>Ends</span><input type="date" min={p.start ?? undefined} value={p.end ?? ''} onChange={e => change(p.id, { end: e.target.value || null })} /></label>
                  </div>
                  <label className="bkField"><span>What is there when it is done</span><textarea rows={2} maxLength={1000} value={p.result} placeholder="A draft of every chapter" onChange={e => change(p.id, { result: e.target.value })} /></label>
                  <div className="bkRow bkRow--wrap">
                    <div className="bkSeg" role="group" aria-label={`How far ${name} is`}>{PHASE_STATUSES.map(s => <button key={s} type="button" aria-pressed={p.status === s} onClick={() => change(p.id, { status: s })}>{PHASE_STATUS_LABEL[s]}</button>)}</div>
                    <span className="bkGrow" />
                    <SureDelete label={`Delete the phase ${name}`} sure="Delete it, keep its items" onDelete={() => { setOpen(null); set(removePhase(plan, p.id)) }} />
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="bkFields">
        <label className="bkField"><span>The project starts</span><input type="date" value={plan.timelineStart ?? ''} onChange={e => set({ ...plan, timelineStart: e.target.value || null })} /></label>
        <label className="bkField"><span>It is to be finished by</span><input type="date" min={plan.timelineStart ?? undefined} value={plan.timelineEnd ?? ''} onChange={e => set({ ...plan, timelineEnd: e.target.value || null })} /></label>
      </div>
    </Section>
  )
}

const STATE = { due: 'Due today', inRange: 'Can be done now', overdue: 'Overdue', paused: 'Paused', resting: 'A day off today', upcoming: '' } as const
export function Routines({ owner, desk }: { owner: PlanOwner; desk: PlanDesk }) {
  const plan = owner.planner, set = (routines: Routine[]) => owner.setPlanner({ ...plan, routines })
  const [open, setOpen] = useState<string | null>(null)
  const change = (id: string, patch: Partial<Routine>) => set(plan.routines.map(r => (r.id === id ? { ...r, ...patch } : r)))
  const exercises = plan.items.filter(i => i.exercise)
  const ticked = desk.ticked(owner.id, desk.today)
  const add = () => {
    const made: Routine = { id: newId('routine'), label: '', facet: null, targetNodeId: null, targetTree: null, shiftId: null, recurrence: { kind: 'daily', every: 1, unit: 'day', days: [], rangeMax: null, anchor: desk.today, until: null }, pauses: [], lastDone: null }
    set([...plan.routines, made])
    setOpen(made.id)
  }
  return (
    <Section name="Routines" tools={<button type="button" className="bkBtn" onClick={add}><PlusIcon size={14} /> Routine</button>}>
      {plan.routines.length === 0 && <p className="bkSoft">Nothing that comes round yet, such as writing 500 words every day or a backup each Sunday.</p>}
      {plan.routines.map(r => {
        const name = r.label.trim() || 'Untitled routine', isOpen = open === r.id
        const state = r.recurrence.kind !== 'interval' && ticked.includes(r.id) ? 'Done today' : STATE[routineWindow(r, desk.today, plan.restDays).state]
        return (
          <div key={r.id}>
            <button type="button" className="bkRow bkOpener" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)}><span className="bkGrow"><b>{name}</b><span className="bkSoft">{cadence(r.recurrence)}</span></span>{state && <span className="bkWhen">{state}</span>}</button>
            {isOpen && (
              <div className="bkDetails" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(null) } }}>
                <div className="bkFields">
                  <label className="bkField bkField--two"><span>What to do</span><input value={r.label} maxLength={300} autoFocus={!r.label} placeholder="Write 500 words" onChange={e => change(r.id, { label: e.target.value })} /></label>
                  <label className="bkField"><span>Kind of work</span><select value={r.facet ?? ''} onChange={e => change(r.id, { facet: (e.target.value || null) as Facet | null })}><option value="">Any</option>{FACETS.map(f => <option key={f} value={f}>{FACET_LABEL[f]}</option>)}</select></label>
                  {exercises.length > 0 && <label className="bkField"><span>Writing exercise</span><select value={r.exerciseId ?? ''} onChange={e => change(r.id, { exerciseId: e.target.value || null })}><option value="">None</option>{exercises.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>}
                </div>
                <div className="bkField"><span>How it comes round</span><RepeatPicker value={r.recurrence} anchor={r.recurrence.anchor} allowInterval onChange={rec => { if (rec) change(r.id, { recurrence: rec }) }} /></div>
                <div className="bkRow"><span className="bkGrow" /><SureDelete label={`Delete the routine ${name}`} sure="Delete it" onDelete={() => { setOpen(null); set(plan.routines.filter(x => x.id !== r.id)) }} /></div>
              </div>
            )}
          </div>
        )
      })}
    </Section>
  )
}
