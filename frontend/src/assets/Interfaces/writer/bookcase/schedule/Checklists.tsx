import { useEffect, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { newChecklist, newTask, type Checklist, type Phase, type PlanItem, type Planner } from '../../../../../lib/facets'
import { addDays } from '../../../../../lib/projection'
import { parseQuickAdd } from '../../../../../lib/quickAdd'
import { fillColorCss } from '../../../../../theme/bookColors'
import { CheckIcon, GripIcon, PencilIcon, PlayIcon, PlusIcon, RestoreIcon, TrashIcon } from '../../../../icons'
import { newId } from '../../schedule/ids'
import { useRowDrag } from '../rowDrag'
import { EXERCISES, isOver, lastPlace, listsOf, nudgeItem, placeItem, routinesDue, waits, withoutList, type ListView } from './checklistModel'
import { targetsOf } from './targets'
import type { PlanDesk, PlanOwner } from './usePlanDesk'

const DEFAULT_MINUTES = 10
const dueText = (day: string, today: string) => (day === today ? 'Today' : day === addDays(today, 1) ? 'Tomorrow' : new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' }))

// What an item is, opened under it. Every change is kept at once.
function ItemDetails({ item, owner, desk, lists, onChange, onMove, onDelete }: {
  item: PlanItem; owner: PlanOwner; desk: PlanDesk; lists: ListView[]
  onChange: (patch: Partial<PlanItem>) => void; onMove: (listId: string | null) => void; onDelete: () => void
}) {
  const [sub, setSub] = useState('')
  const targets = targetsOf(desk.facts.find(f => f.projectId === owner.projectId))
  return (
    <div className="bkDetails">
      <label className="bkField"><span>{item.exercise ? 'Exercise' : 'Item'}</span><input value={item.label} maxLength={300} onChange={e => onChange({ label: e.target.value })} /></label>
      <label className="bkField"><span>{item.exercise ? 'Prompt' : 'Notes'}</span><textarea rows={2} maxLength={2000} value={item.notes} placeholder={item.exercise ? 'What to write about (the name is the prompt when this is empty)' : ''} onChange={e => onChange({ notes: e.target.value })} /></label>
      <div className="bkFields">
        <label className="bkField"><span>Due</span><input type="date" value={item.dueDate ?? ''} onChange={e => onChange({ dueDate: e.target.value || null })} /></label>
        <label className="bkField"><span>Minutes</span><input type="number" min={1} max={1440} placeholder={item.exercise ? String(DEFAULT_MINUTES) : 'None'} value={item.estimateMinutes ?? ''} onChange={e => onChange({ estimateMinutes: e.target.value ? Math.min(1440, Math.max(1, Math.floor(Number(e.target.value)) || 1)) : null })} /></label>
        {item.exercise && <label className="bkField"><span>Times a week</span><input type="number" min={1} max={21} placeholder="Once" value={item.perWeek ?? ''} onChange={e => onChange({ perWeek: e.target.value ? Math.min(21, Math.max(1, Math.floor(Number(e.target.value)) || 1)) : null })} /></label>}
        <label className="bkField"><span>List</span><select value={item.listId ?? ''} onChange={e => onMove(e.target.value || null)}><option value="">To do</option>{lists.filter(l => l.list).map(l => <option key={l.id} value={l.id!}>{l.name}</option>)}</select></label>
        {targets.length > 0 && !item.exercise && (
          <label className="bkField"><span>About</span>
            <select value={item.targetNodeId ?? ''} onChange={e => { const t = targets.find(x => x.id === e.target.value); onChange({ targetNodeId: t?.id ?? null, targetTree: t?.tree ?? null }) }}>
              <option value="">Nothing in particular</option>{targets.map(t => <option key={t.id} value={t.id}>{t.title} ({t.kind})</option>)}
            </select>
          </label>
        )}
      </div>
      {!item.exercise && (
        <div className="bkField"><span>Steps</span>
          {item.subtasks.map(s => (
            <div key={s.id} className="bkRow">
              <input type="checkbox" checked={s.done} aria-label={s.label} onChange={e => onChange({ subtasks: item.subtasks.map(x => (x.id === s.id ? { ...x, done: e.target.checked } : x)) })} />
              <input aria-label={`Step ${s.label}`} value={s.label} onChange={e => onChange({ subtasks: item.subtasks.map(x => (x.id === s.id ? { ...x, label: e.target.value } : x)) })} />
              <button type="button" className="bkIcon" aria-label={`Delete the step ${s.label}`} title="Delete" onClick={() => onChange({ subtasks: item.subtasks.filter(x => x.id !== s.id) })}><TrashIcon size={14} /></button>
            </div>
          ))}
          <input aria-label="Add a step" placeholder="Add a step, then Enter" value={sub} onChange={e => setSub(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && sub.trim()) { onChange({ subtasks: [...item.subtasks, { id: newId('sub'), label: sub.trim(), done: false }] }); setSub('') } }} />
        </div>
      )}
      <div className="bkRow">
        {item.exercise && (item.timesDone ?? 0) > 0 && <span>Written {item.timesDone === 1 ? 'once' : `${item.timesDone} times`}{item.lastDone ? `, last on ${dueText(item.lastDone, '')}` : ''}</span>}
        <span className="bkGrow" />
        <button type="button" className="bkBtn" onClick={onDelete}><TrashIcon size={14} /> Delete</button>
      </div>
    </div>
  )
}

function ListDetails({ list, phases, onChange, onDelete, onClose }: { list: Checklist; phases: Phase[]; onChange: (patch: Partial<Checklist>) => void; onDelete: () => void; onClose: () => void }) {
  const [sure, setSure] = useState(false)
  return (
    <div className="bkDetails" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}>
      <label className="bkField"><span>Name</span><input value={list.name} maxLength={200} autoFocus onChange={e => onChange({ name: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') onClose() }} /></label>
      {phases.length > 0 && <label className="bkField"><span>For the phase</span><select value={list.phaseId ?? ''} onChange={e => onChange({ phaseId: e.target.value || null })}><option value="">None in particular</option>{phases.map(p => <option key={p.id} value={p.id}>{p.title.trim() || 'Untitled phase'}</option>)}</select></label>}
      <label className="bkCheck"><input type="checkbox" checked={list.ordered} onChange={e => onChange({ ordered: e.target.checked })} /><span>Done in order</span></label>
      <label className="bkCheck"><input type="checkbox" checked={list.reusable} onChange={e => onChange({ reusable: e.target.checked })} /><span>Used again and again</span></label>
      <div className="bkRow"><button type="button" className="bkBtn" onClick={onClose}><CheckIcon size={14} /> Done</button><span className="bkGrow" />
        <button type="button" className="bkBtn" onClick={() => (sure ? onDelete() : setSure(true))}><TrashIcon size={14} /> {sure ? 'Delete it and its items' : 'Delete'}</button></div>
    </div>
  )
}

// One plan's checklists: its routines for today, then its lists. An item is ticked, opened to be changed, and put in its place (or on another list) by its grip
// or the arrow keys on it. A line typed under a list is added to it; a day at its end ("friday", "tomorrow") is when it is due. A timed exercise has its Start.
// A new list (or the one for writing exercises, which each project has one of), for the plan chosen when there are several.
export function ListAdder({ owners, onAdded }: { owners: PlanOwner[]; onAdded: (listId: string) => void }) {
  const [chosen, setChosen] = useState('')
  const owner = owners.find(o => o.id === chosen) ?? owners.find(o => o.projectId) ?? owners[0]
  if (!owner) return null
  const lists = owner.planner.checklists ?? []
  const add = (id: string, name: string) => {
    owner.setPlanner({ ...owner.planner, checklists: [...lists, newChecklist(id, name, { order: 1 + Math.max(-1, ...lists.map(l => l.order)) })] })
    if (!name) onAdded(id)
  }
  return (
    <div className="bkRow bkRow--wrap">
      {owners.length > 1 && <select className="bkShort" aria-label="Whose list" value={owner.id} onChange={e => setChosen(e.target.value)}>{owners.map(o => <option key={o.id} value={o.id}>{o.projectId ? o.label : 'My own'}</option>)}</select>}
      <button type="button" className="bkBtn" onClick={() => add(newId('list'), '')}><PlusIcon size={14} /> List</button>
      {owner.projectId && !lists.some(l => l.id === EXERCISES) && <button type="button" className="bkBtn" title="Prompts to write about against the clock" onClick={() => add(EXERCISES, 'Writing exercises')}><PlusIcon size={14} /> Exercises</button>}
    </div>
  )
}

export function OwnerLists({ owner, desk, hue, named, made, onStart }: {
  owner: PlanOwner
  desk: PlanDesk
  hue: number | null
  // Say whose they are (several projects' lists are together).
  named: boolean
  // A list just made, opened to be named.
  made?: string | null
  onStart?: (owner: PlanOwner, item: PlanItem) => void
}) {
  const { today } = desk
  const plan = owner.planner
  const set = (next: Planner) => owner.setPlanner(next)
  const patchItem = (id: string, patch: Partial<PlanItem>) => set({ ...plan, items: plan.items.map(i => (i.id === id ? { ...i, ...patch } : i)) })
  const [open, setOpen] = useState<string | null>(null)
  const [openList, setOpenList] = useState<string | null>(null)
  useEffect(() => { if (made) setOpenList(made) }, [made])
  const [shown, setShown] = useState<string[]>([])
  const [text, setText] = useState<Record<string, string>>({})
  const ticked = desk.ticked(owner.id, today)
  // (One on a session that comes round is ticked a day at a time; any other is done once.)
  const done = (i: PlanItem) => i.doneOn !== null || (i.shiftId !== null && ticked.includes(i.id))
  const views = listsOf(plan)
  const routines = routinesDue(plan, today)
  const drag = useRowDrag({
    scope: '[data-checklists]',
    can: (id, at) => plan.items.some(i => i.id === id) && (at.row === null || plan.items.some(i => i.id === at.row)) && (at.place === null || views.some(v => (v.id ?? 'todo') === at.place)),
    onDrop: (id, at) => {
      const view = views.find(v => (at.row ? v.items.some(i => i.id === at.row) : (v.id ?? 'todo') === at.place))
      if (!view) return
      const k = at.row ? view.items.findIndex(i => i.id === at.row) + (at.after ? 1 : 0) : view.items.length
      set(placeItem(plan, id, view.id, view.items[k]?.id ?? null))
    },
  })
  const add = (view: ListView) => {
    const key = view.id ?? 'todo', parsed = parseQuickAdd(text[key] ?? '', today)
    if (!parsed.label.trim()) return
    const exercise = view.id === EXERCISES
    set({ ...plan, items: [...plan.items, newTask(newId('item'), parsed.label.trim(), today, { listId: view.id, order: lastPlace(plan, view.id), dueDate: parsed.dueDate, estimateMinutes: parsed.estimateMinutes ?? (exercise ? DEFAULT_MINUTES : null), exercise })] })
    setText(t => ({ ...t, [key]: '' }))
  }
  const gripKey = (e: KeyboardEvent, id: string) => {
    const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (by) { e.preventDefault(); set(nudgeItem(plan, id, by as -1 | 1)) }
  }
  const chip = named && <span className={hue === null ? 'bkChip' : 'bkChip bkChip--hued'} style={hue === null ? undefined : { '--c': fillColorCss(hue) } as CSSProperties}>{owner.projectId ? owner.label : 'Mine'}</span>

  return (
    <div className="bkStack" data-checklists={owner.id}>
      {routines.length > 0 && (
        <div className="bkList" role="group" aria-label="Routines today">
          <div className="bkRow">{chip}<b className="bkGrow">Routines today</b></div>
          {routines.map(r => {
            const exercise = r.exerciseId ? plan.items.find(i => i.id === r.exerciseId) : undefined, minutes = exercise?.estimateMinutes ?? DEFAULT_MINUTES
            return (
              <div key={r.id} className={`bkItem${ticked.includes(r.id) ? ' bkItem--done' : ''}`}><input type="checkbox" checked={ticked.includes(r.id)} aria-label={r.label} onChange={e => desk.tick(owner.id, today, r.id, e.target.checked)} /><span className="bkGrow">{r.label}</span>
                {exercise && onStart && owner.projectId && <button type="button" className="bkBtn" aria-label={`Start: ${exercise.label}, ${minutes} minutes`} title="Start the exercise" onClick={() => onStart(owner, exercise)}><PlayIcon size={12} /> {minutes} min</button>}</div>
            )
          })}
        </div>
      )}
      {views.map(view => {
        const key = view.id ?? 'todo'
        const over = view.items.filter(i => isOver(i, view, today))
        const items = shown.includes(key) ? view.items : view.items.filter(i => !over.includes(i))
        const allDone = !!view.list?.reusable && view.items.length > 0 && view.items.every(done)
        return (
          <div key={key} className={`bkList${drag.over?.place === key && !drag.over.row ? ' bkList--over' : ''}`} role="group" aria-label={view.name} data-rows={key}>
            <div className="bkRow">
              {chip}<b className="bkGrow bkClip">{view.name}</b>
              {allDone && <button type="button" className="bkBtn" onClick={() => set({ ...plan, items: plan.items.map(i => (i.listId === view.id ? { ...i, doneOn: null } : i)) })}><RestoreIcon size={14} /> Start again</button>}
              {view.list && <button type="button" className="bkIcon" aria-label={`Change the list ${view.name}`} title="Change the list" aria-expanded={openList === view.id} onClick={() => setOpenList(openList === view.id ? null : view.id)}><PencilIcon size={14} /></button>}
            </div>
            {view.list && openList === view.id && (
              <ListDetails list={view.list} phases={plan.phases} onClose={() => setOpenList(null)} onDelete={() => { setOpenList(null); set(withoutList(plan, view.id!)) }} onChange={patch => set({ ...plan, checklists: plan.checklists!.map(l => (l.id === view.id ? { ...l, ...patch } : l)) })} />
            )}
            {items.map(i => {
              const blocked = waits(view, i, done), minutes = i.estimateMinutes ?? DEFAULT_MINUTES
              return (
                <div key={i.id} data-row={i.id} className={`bkItemBox${drag.hint(i.id)}`}>
                  <div className={`bkItem${done(i) ? ' bkItem--done' : ''}${i.exercise ? ' bkItem--timed' : ''}`}>
                    <input type="checkbox" checked={done(i)} disabled={blocked} aria-label={i.label || 'Untitled item'} title={blocked ? 'Do the one before it first' : undefined} onChange={e => desk.tick(owner.id, today, i.id, e.target.checked)} />
                    <button type="button" className="bkItemName" aria-expanded={open === i.id} onClick={() => setOpen(open === i.id ? null : i.id)}>{i.label || 'Untitled item'}</button>
                    {i.dueDate && <span className={`bkWhen${i.dueDate < today && !done(i) ? ' bkWhen--late' : ''}`}>{dueText(i.dueDate, today)}</span>}
                    {i.exercise && onStart && owner.projectId && <button type="button" className="bkBtn" aria-label={`Start: ${i.label}, ${minutes} minutes`} title="Start the exercise" onClick={() => onStart(owner, i)}><PlayIcon size={12} /> {minutes} min</button>}
                    <button type="button" className="bkIcon bkItemGrip" aria-label={`Move ${i.label || 'the item'}: drag it, or use the up and down keys`} title="Drag to move it" onPointerDown={e => drag.start(e, i.id)} onKeyDown={e => gripKey(e, i.id)}><GripIcon size={12} /></button>
                  </div>
                  {open === i.id && (
                    <ItemDetails
                      item={i} owner={owner} desk={desk} lists={views} onChange={patch => patchItem(i.id, patch)}
                      onMove={listId => set(placeItem(plan, i.id, listId, null))} onDelete={() => { setOpen(null); set({ ...plan, items: plan.items.filter(x => x.id !== i.id) }) }}
                    />
                  )}
                </div>
              )
            })}
            {over.length > 0 && <button type="button" className="bkMore" aria-expanded={shown.includes(key)} onClick={() => setShown(s => (s.includes(key) ? s.filter(x => x !== key) : [...s, key]))}>{shown.includes(key) ? 'Put away what was done before' : `${over.length} done before today`}</button>}
            <input className="bkAdd" aria-label={`Add to ${view.name}`} placeholder={view.id === EXERCISES ? 'Add an exercise, then Enter' : 'Add an item, then Enter'} value={text[key] ?? ''} onChange={e => setText(t => ({ ...t, [key]: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter') add(view) }} />
          </div>
        )
      })}
    </div>
  )
}
