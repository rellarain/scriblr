import { useState } from 'react'
import { FACETS, FACET_LABEL, FACET_UNIT, dayValue, type Facet, type Goal } from '../../../../../lib/facets'
import { addDays } from '../../../../../lib/projection'
import { CheckIcon, CloseIcon, PencilIcon, PlusIcon, TrashIcon } from '../../../../icons'
import type { OwnedProgress } from '../../schedule/GoalsCard'
import { newId } from '../../schedule/ids'
import { ACCOUNT_OWNER } from '../../schedule/useOwners'
import type { PlanDesk, PlanOwner } from './usePlanDesk'

const n = (v: number) => Math.round(v).toLocaleString('en-US')
const NAME: Record<Facet, string> = { draft: 'Words', outline: 'Outline nodes', plot: 'Plot nodes', revision: 'Revisions', project: 'Items' }
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const PACE: Record<string, string> = { ahead: 'ahead', track: 'on track', behind: 'behind', done: 'reached' }

export function Measured({ label, done, total, note }: { label: string; done: number; total: number | null; note?: string }) {
  const say = total ? `${n(done)} of ${n(total)}` : n(done)
  return (
    <div className="bkGoal">
      <div className="bkRow"><span className="bkGrow">{label}</span><b className="bkNum">{say}</b></div>
      {total !== null && total > 0 && <div className="bkBar1" role="img" aria-label={`${label}: ${say}`}><i style={{ width: `${Math.min(100, (done / total) * 100)}%` }} /></div>}
      {note && <span className="bkSoft">{note}</span>}
    </div>
  )
}

function GoalForm({ goal, owner, desk, onSave, onCancel }: { goal: Goal; owner: PlanOwner; desk: PlanDesk; onSave: (g: Goal) => void; onCancel: () => void }) {
  const [g, setG] = useState(goal)
  const set = (patch: Partial<Goal>) => setG(prev => ({ ...prev, ...patch }))
  const nodes = desk.facts.find(f => f.projectId === owner.projectId)?.outline ?? []
  const places = nodes.filter(x => x.kind === 'book' || x.kind === 'chapter')
  const number = (label: string, key: 'daily' | 'weekly' | 'total') => (
    <label className="bkField"><span>{label}</span><input type="number" min={1} placeholder="None" value={g[key] ?? ''} onChange={e => set({ [key]: e.target.value ? Math.max(1, Math.floor(Number(e.target.value)) || 1) : null })} /></label>
  )
  return (
    <form className="bkDetails" aria-label="Goal" onSubmit={e => { e.preventDefault(); onSave(g) }} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onCancel() } }}>
      <div className="bkFields">
        <label className="bkField"><span>Count</span><select value={g.facet} onChange={e => set({ facet: e.target.value as Facet, kind: null })}>{FACETS.map(f => <option key={f} value={f}>{f === 'draft' ? 'Words' : `${FACET_LABEL[f]} (${FACET_UNIT[f].many})`}</option>)}</select></label>
        {places.length > 0 && (g.facet === 'draft' || g.facet === 'outline') && (
          <label className="bkField"><span>In</span>
            <select value={g.nodeId ?? ''} onChange={e => { const at = places.find(x => x.id === e.target.value); set({ nodeId: at?.id ?? null, scope: at ? (at.kind as 'book' | 'chapter') : 'project' }) }}>
              <option value="">The whole project</option>{places.map(x => <option key={x.id} value={x.id}>{x.title || 'Untitled'} ({x.kind})</option>)}
            </select>
          </label>
        )}
        {number('A day', 'daily')}{number('A week', 'weekly')}{number('In all', 'total')}
        <label className="bkField"><span>By</span><input type="date" value={g.deadline ?? ''} onChange={e => set({ deadline: e.target.value || null })} /></label>
      </div>
      <div className="bkRow"><button type="submit" className="bkBtn bkBtn--main" disabled={!g.daily && !g.weekly && !g.total}><CheckIcon size={14} /> Save</button><button type="button" className="bkBtn" onClick={onCancel}><CloseIcon size={14} /> Cancel</button></div>
    </form>
  )
}

// The goals: the words of today and of the week first, then each goal set, with the pace it needs when it has a day to be done by. Under them, the words of each
// day of the last three weeks.
export default function Goals({ desk }: { desk: PlanDesk }) {
  const [edit, setEdit] = useState<{ ownerId: string; goal: Goal; isNew: boolean } | null>(null)
  const { words, owners } = desk
  const put = (ownerId: string, change: (goals: Goal[]) => Goal[]) => { const o = desk.owner(ownerId); if (o) o.setPlanner({ ...o.planner, goals: change(o.planner.goals) }) }
  const of = (x: OwnedProgress) => {
    const where = x.p.goal.nodeId ? desk.facts.flatMap(f => f.outline).find(y => y.id === x.p.goal.nodeId)?.title : null
    return where || (x.ownerId === ACCOUNT_OWNER ? null : owners.length > 2 ? desk.owner(x.ownerId)?.label : null)
  }
  // Today's and the week's words are said above for all the goals on them.
  const rows = desk.progress.flatMap(x => {
    const name = [NAME[x.p.goal.facet], of(x)].filter(Boolean).join(', '), out: Array<{ key: string; label: string; done: number; total: number; note?: string }> = []
    if (x.p.goal.daily && x.p.goal.facet !== 'draft') out.push({ key: 'd', label: `${name} today`, done: x.p.today, total: x.p.goal.daily })
    if (x.p.goal.weekly && x.p.goal.facet !== 'draft') out.push({ key: 'w', label: `${name} this week`, done: x.p.week, total: x.p.goal.weekly })
    if (x.p.goal.total) {
      const { deadline, daysLeft, needed, status } = x.p
      out.push({ key: 't', label: name, done: x.p.current, total: x.p.goal.total, note: deadline && status !== 'done' ? `By ${day(deadline)}${(daysLeft ?? 0) < 0 ? ', past' : needed ? `: ${n(needed)} a day needed, ${PACE[status ?? ''] ?? ''}` : ''}` : undefined })
    }
    return out.map(r => ({ ...r, ownerId: x.ownerId, goal: x.p.goal }))
  })
  // Goals with nothing of their own to show above (a daily goal of words) are still there to change.
  const quiet = desk.progress.filter(x => !rows.some(r => r.goal.id === x.p.goal.id))
  const start = (ownerId: string, goal: Goal) => setEdit({ ownerId, goal, isNew: false })
  const tools = (ownerId: string, goal: Goal, label: string) => (
    <>
      <button type="button" className="bkIcon" aria-label={`Change the goal: ${label}`} title="Change" onClick={() => start(ownerId, goal)}><PencilIcon size={14} /></button>
      <button type="button" className="bkIcon" aria-label={`Delete the goal: ${label}`} title="Delete" onClick={() => put(ownerId, gs => gs.filter(g => g.id !== goal.id))}><TrashIcon size={14} /></button>
    </>
  )
  const days = Array.from({ length: 21 }, (_, i) => addDays(desk.today, i - 20)).map(date => ({ date, words: dayValue(desk.activity.daily[date], 'draft') }))
  const top = Math.max(1, ...days.map(d => d.words))
  const written = days.reduce((m, d) => m + d.words, 0)
  const owner = edit && desk.owner(edit.ownerId)
  return (
    <section className="bkCard" aria-label="Goals">
      <div className="bkRow"><h3 className="bkLab bkGrow">Goals</h3>
        <button type="button" className="bkIcon" aria-label="Add a goal" title="Add a goal" onClick={() => setEdit({ ownerId: owners.length === 2 ? owners[1].id : owners.length === 1 ? owners[0].id : ACCOUNT_OWNER, isNew: true, goal: { id: newId('goal'), facet: 'draft', scope: 'project', nodeId: null, kind: null, daily: null, weekly: null, total: null, deadline: null } })}><PlusIcon size={16} /></button></div>
      {edit && owner && (
        <>
          {edit.isNew && owners.length > 1 && <label className="bkField"><span>For</span><select value={edit.ownerId} onChange={e => setEdit({ ...edit, ownerId: e.target.value })}>{owners.map(o => <option key={o.id} value={o.id}>{o.projectId ? o.label : 'All my writing'}</option>)}</select></label>}
          <GoalForm key={`${edit.goal.id}${edit.ownerId}`} goal={edit.goal} owner={owner} desk={desk} onCancel={() => setEdit(null)} onSave={goal => { put(edit.ownerId, gs => (gs.some(g => g.id === goal.id) ? gs.map(g => (g.id === goal.id ? goal : g)) : [...gs, goal])); setEdit(null) }} />
        </>
      )}
      <Measured label="Words today" done={words.today} total={words.daily} />
      <Measured label="Words this week" done={words.week} total={words.weekly} />
      <Measured label="Writing days in a row" done={words.streak} total={null} />
      {rows.map(r => <div key={`${r.goal.id}${r.key}`} className="bkRow bkRow--top"><div className="bkGrow"><Measured label={r.label} done={r.done} total={r.total} note={r.note} /></div>{tools(r.ownerId, r.goal, r.label)}</div>)}
      {quiet.map(x => {
        const label = [`${[x.p.goal.daily && `${n(x.p.goal.daily)} a day`, x.p.goal.weekly && `${n(x.p.goal.weekly)} a week`].filter(Boolean).join(', ')}`, of(x)].filter(Boolean).join(', ')
        return <div key={x.p.goal.id} className="bkRow"><span className="bkGrow">{NAME[x.p.goal.facet]}: {label}</span>{tools(x.ownerId, x.p.goal, label)}</div>
      })}
      <div className="bkChart" role="img" aria-label={`Words a day over the last three weeks: ${n(written)} in all, ${n(top === 1 ? 0 : top)} on the best day`}>
        {days.map(d => <i key={d.date} title={`${day(d.date)}: ${n(d.words)} words`} style={{ height: `${Math.max(2, (d.words / top) * 100)}%` }} />)}
      </div>
      <span className="bkSoft">Words a day, last three weeks</span>
    </section>
  )
}
