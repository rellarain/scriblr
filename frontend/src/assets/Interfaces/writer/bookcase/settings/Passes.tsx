import { useMemo, useState } from 'react'
import { FLAG_KINDS } from '../../../../../api/types'
import { chapterPlaces, currentPass, goalProgress, goalTitle, kindLabel, passFlags, passReads, passState, passesInOrder, type PassFacts, type PassGoal, type PassGoalKind, type RevisionPass } from '../../../../../lib/revisionPasses'
import { PlusIcon, TrashIcon } from '../../../../icons'
import { nodeLabel } from '../../plotTree'
import { newId } from '../../schedule/ids'
import { newPass } from '../../schedule/PassesCard'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { useShelfMarks } from '../draft/DraftsProvider'
import { chapterOf } from '../plot/assigning'
import { useAssigning } from '../plot/assignTool'
import { Measured } from '../schedule/Goals'
import type { PlanDesk, PlanOwner } from '../schedule/usePlanDesk'
import { Section, dayText } from './parts'
import { SureDelete } from './Plan'

// The project's revision passes: a stretch of revising with its dates, the kinds of revision it works through and its goals, and how far each chapter is in it.

const GOALS: Array<[PassGoalKind, string]> = [['flags', 'Resolve the revisions of its kinds'], ['words', 'Change the word count'], ['read', 'Read every chapter once']]

function NewGoal({ onAdd }: { onAdd: (goal: PassGoal) => void }) {
  const [kind, setKind] = useState<PassGoalKind>('read')
  const [cut, setCut] = useState(true)
  const [amount, setAmount] = useState('')
  const n = Number.parseInt(amount.replace(/\D/g, ''), 10), ready = kind !== 'words' || n > 0
  return (
    <div className="bkRow bkRow--wrap">
      <select className="bkShort" aria-label="Kind of goal" value={kind} onChange={e => setKind(e.target.value as PassGoalKind)}>{GOALS.map(([k, text]) => <option key={k} value={k}>{text}</option>)}</select>
      {kind === 'words' && <><select className="bkShort" aria-label="Cut or add" value={cut ? 'cut' : 'add'} onChange={e => setCut(e.target.value === 'cut')}><option value="cut">Cut</option><option value="add">Add</option></select><input className="bkShort" inputMode="numeric" aria-label="Words" placeholder="Words" value={amount} onChange={e => setAmount(e.target.value)} /></>}
      <button type="button" className="bkBtn" disabled={!ready} onClick={() => { onAdd({ id: newId('pg'), kind, words: kind === 'words' ? (cut ? -n : n) : null }); setAmount('') }}><PlusIcon size={14} /> Goal</button>
    </div>
  )
}

function passSay(p: RevisionPass, resolved: number, total: number, today: string): string {
  const state = passState(p, today)
  if (state === 'upcoming') return `From ${dayText(p.start)}, not started`
  const when = state === 'done' ? `Done ${dayText(p.end!)}` : p.end ? `${dayText(p.start)} to ${dayText(p.end)}` : `From ${dayText(p.start)}`
  return p.kinds.length ? `${when}, ${resolved} of ${total} resolved` : when
}

export default function Passes({ w, owner, desk }: { w: WriterWorkspace; owner: PlanOwner; desk: PlanDesk }) {
  const ix = useAssigning()!.index, { flags } = useShelfMarks()
  const passes = passesInOrder(owner.planner.passes ?? [])
  const places = useMemo(() => chapterPlaces(w.outlineNodes), [w.outlineNodes])
  const facts = useMemo<PassFacts>(() => ({ flags: flags.flags, daily: desk.activity.daily, events: desk.activity.events, chapterIds: places.chapterIds, today: desk.today }), [flags.flags, desk.activity, places, desk.today])
  const [open, setOpen] = useState<string | null>(() => currentPass(passes, desk.today)?.id ?? null)
  const save = (next: RevisionPass[]) => owner.setPlanner({ ...owner.planner, passes: next })
  const change = (id: string, patch: Partial<RevisionPass>) => save(passes.map(p => (p.id === id ? { ...p, ...patch } : p)))
  const add = () => { const made = newPass(desk.today, passes.length + 1); save([...passes, made]); setOpen(made.id) }
  // The chapter a revision is in: where its words are, or the node it is on.
  const inChapter = (f: (typeof flags.flags)[number]) => f.chapterId ?? (f.tree === 'outline' && f.nodeId ? chapterOf(ix, f.nodeId)?.id ?? null : null)
  return (
    <Section name="Revision passes" tools={<button type="button" className="bkBtn" onClick={add}><PlusIcon size={14} /> Pass</button>}>
      {passes.length === 0 && <p className="bkSoft">None yet. A pass goes through the whole project for some kinds of revision, with dates and goals of its own.</p>}
      {passes.map(p => {
        const name = p.name.trim() || 'Untitled pass', isOpen = open === p.id, { resolved, total } = passFlags(p, flags.flags, desk.today)
        const reads = isOpen ? passReads(p, desk.activity.events, desk.today) : null
        return (
          <div key={p.id} className="bkPass">
            <button type="button" className="bkRow bkOpener" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.id)}><span className="bkGrow"><b>{name}</b><span className="bkSoft">{passSay(p, resolved.length, total, desk.today)}</span></span></button>
            {total > 0 && <div className="bkBar1" role="img" aria-label={`${resolved.length} of ${total} resolved`}><i style={{ width: `${(resolved.length / total) * 100}%` }} /></div>}
            {isOpen && (
              <div className="bkDetails" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(null) } }}>
                <div className="bkFields">
                  <label className="bkField"><span>Name</span><input value={p.name} maxLength={100} onChange={e => change(p.id, { name: e.target.value })} /></label>
                  <label className="bkField"><span>From</span><input type="date" value={p.start} onChange={e => { if (e.target.value) change(p.id, { start: e.target.value, end: p.end && p.end < e.target.value ? e.target.value : p.end }) }} /></label>
                  <label className="bkField"><span>To</span><input type="date" min={p.start} value={p.end ?? ''} onChange={e => change(p.id, { end: e.target.value || null })} /></label>
                </div>
                <div className="bkField" role="group" aria-label="The revisions it works through"><span>The revisions it works through</span>
                  <div className="bkSeg bkSeg--wrap">{FLAG_KINDS.map(k => <button key={k} type="button" aria-pressed={p.kinds.includes(k)} onClick={() => change(p.id, { kinds: p.kinds.includes(k) ? p.kinds.filter(x => x !== k) : FLAG_KINDS.filter(x => x === k || p.kinds.includes(x)) })}>{kindLabel(k)}</button>)}</div></div>
                <div className="bkField"><span>Goals</span>
                  {p.goals.map(g => { const at = goalProgress(g, p, facts), title = goalTitle(g, p).replaceAll('flags', 'revisions').replace(/ flag$/, ' revision'); return <div key={g.id} className="bkRow bkRow--top"><div className="bkGrow"><Measured label={title} done={at.done} total={at.target || null} /></div><button type="button" className="bkIcon" aria-label={`Delete the goal: ${title}`} title="Delete" onClick={() => change(p.id, { goals: p.goals.filter(x => x.id !== g.id) })}><TrashIcon size={14} /></button></div> })}
                  {p.goals.length < 12 && <NewGoal onAdd={g => change(p.id, { goals: [...p.goals, g] })} />}
                </div>
                {passState(p, desk.today) !== 'upcoming' && places.chapterIds.length > 0 && (
                  <div className="bkField"><span>Chapter by chapter</span>
                    <div className="bkPassList">{places.chapterIds.map(id => {
                      const here = passFlags(p, flags.flags.filter(f => inChapter(f) === id), desk.today), node = ix.byId.get(id)
                      return <div key={id} className="bkRow"><button type="button" className="bkGrow bkOName" title="Choose the chapter" onClick={() => w.pickOutline(id)}>{places.whereOf(id)}{node?.title.trim() ? `: ${nodeLabel(node)}` : ''}</button>{here.total > 0 && <span className="bkNum">{here.resolved.length} of {here.total} resolved</span>}<span className="bkWhen">{reads!.has(id) ? 'Read' : 'Not read yet'}</span></div>
                    })}</div>
                    <span className="bkSoft">A chapter is read once it is opened by itself in one of the Draft&rsquo;s reading views while the pass runs and has a goal to read.</span>
                  </div>
                )}
                <div className="bkRow"><span className="bkGrow" /><SureDelete label={`Delete the pass ${name}`} sure="Delete it, keep its revisions" onDelete={() => { setOpen(null); save(passes.filter(x => x.id !== p.id)) }} /></div>
              </div>
            )}
          </div>
        )
      })}
    </Section>
  )
}
