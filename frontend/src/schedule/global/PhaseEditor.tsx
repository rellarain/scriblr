import { useEffect, useState, type CSSProperties } from 'react'
import { milestoneKey, type Aim, type Phase, type PhaseRepeat, type SchedulePlan } from '../../api/scheduleApi'
import { addDays, daysBetween } from '../../lib/schedule/dates'
import { PRESET_LABELS } from '../../lib/schedule/goals'
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, CopyIcon, GoalIcon, LibraryIcon, LockIcon, PlusIcon, TrashIcon } from '../../assets/icons'
import HueSlider from '../../assets/Interfaces/writer/HueSlider'
import { fillColorCss } from '../../theme/bookColors'
import type { Board } from './board'
import {
  addLane, addMilestone, copyPhase, deletePhase, removeMilestone, renamePhaseId, swapPhase, unshare, updatePhase, waitsFor, type Edit,
} from './planEdits'
import type { ProjectFacts } from './projectFacts'
import { KIND, deadlineSays, kindIcon, shortDate } from './words'

interface Props {
  projectId: string
  plan: SchedulePlan
  phase: Phase
  board: Board
  today: string
  facts?: ProjectFacts
  /** A change to the plan (said when done, or refused in words). */
  onChange: (fn: (plan: SchedulePlan) => Edit, done?: string) => boolean
  /** Another phase opened here (a copy, or the phase under a new id). */
  onOpen: (phaseId: string) => void
  /** The measured-goal builder, for one of the phase's goals or a new one. */
  onGoal: (itemId: string | null) => void
  onClose: () => void
  say: (text: string) => void
  /** The phase kept in the writer's library, with its milestones and items. */
  onKeep?: () => void
}

type Starts = 'open' | 'day' | 'after'
const UNTIL = [['revisions', 'No revisions left open'], ['revised', 'Every chapter revised']] as const

// The phase editor (docs/requirements/schedule-v1.md: the plan is set up on the focused timeline; roadmap GS7): a phase's name, id, colour and lane;
// when it starts (open, on a day, or after milestones) and ends (strict, loose with a review, free, or at a milestone shared with another lane);
// its estimate, word goal and weekly aims; its milestones and their conditions; how it repeats; its items and measured goals; its place in its lane,
// a copy, and taking it out.
export default function PhaseEditor({ projectId, plan, phase, board, today, facts, onChange, onOpen, onGoal, onClose, say, onKeep }: Props) {
  const span = board.spanOf(projectId, phase.id)
  const project = board.projects.find(p => p.id === projectId)
  const projectHue = project?.hue ?? 210
  const set = (change: (p: Phase) => Phase, done?: string) => onChange(pl => updatePhase(pl, phase.id, change), done)
  const [title, setTitle] = useState(phase.title)
  const [id, setId] = useState(phase.id)
  const [desc, setDesc] = useState(phase.description)
  useEffect(() => { setTitle(phase.title); setId(phase.id); setDesc(phase.description) }, [phase.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const starts: Starts = phase.start ? 'day' : phase.after.length ? 'after' : 'open'
  // What it can start after or end at: milestones of other phases of the project that do not wait for it.
  const waiting = new Set(plan.phases.filter(p => waitsFor(plan, p.id).has(phase.id)).map(p => p.id))
  const keys = plan.phases.filter(p => p.id !== phase.id && !waiting.has(p.id)).flatMap(p => p.milestones.map(m => ({ key: milestoneKey(p.id, m.n), title: `${milestoneKey(p.id, m.n)} ${m.title || p.title}`, lane: p.laneId, reached: !!m.reached })))
  const shareable = keys.filter(k => k.lane !== phase.laneId && !k.reached)
  const lanes = plan.lanes.filter(l => !l.separate)
  const items = plan.items.filter(i => i.phaseId === phase.id)
  const goals = items.filter(i => i.kind === 'goal')
  const started = (pid: string) => !!board.spanOf(projectId, pid)?.started
  const weeksLeft = span ? Math.max(1, Math.ceil(daysBetween(span.start > today ? span.start : today, span.end) / 7)) : 1
  const pace = phase.words ? Math.max(0, Math.round((phase.words.goal - (phase.words.baseline ?? 0)) / weeksLeft)) : 0
  const repeatMode = phase.repeat?.mode ?? 'once'
  const setRepeat = (r: PhaseRepeat | null) => set(p => ({ ...p, repeat: r }))
  const aims = phase.aims
  const setAims = (next: Aim[]) => set(p => ({ ...p, aims: next }))

  return (
    <section className="sgFloat sgPe" style={{ '--c': fillColorCss(phase.hue ?? projectHue) } as CSSProperties} aria-label={`The phase ${phase.id} ${phase.title}`}>
      <div className="sgFHead sgFHead--hued">
        <b className="sgNum">{phase.id}</b><h3 className="sgGrow sgClip">{phase.title}</h3>
        <button type="button" className="sgIb" aria-label="Close" title="Close" onClick={onClose}><CloseIcon size={16} /></button>
      </div>
      <div className="sgFBody">
        <p className="sgHint">{span ? `${shortDate(span.start)} to ${shortDate(span.end)} · ${deadlineSays(phase, span.end)} · ${Math.round(span.prog * 100)}% done` : ''}{span?.late ? ' · running late at your pace' : ''}</p>
        <div className="sgRow sgRow--top">
          <label className="sgFld sgGrow"><span>Title</span>
            <input value={title} onChange={e => setTitle(e.target.value)} onBlur={() => title.trim() && title !== phase.title && set(p => ({ ...p, title: title.trim() }))} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} /></label>
          <label className="sgFld"><span>Id</span>
            <input className="sgShort sgNum" value={id} maxLength={3} onChange={e => setId(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
              onBlur={() => { if (id === phase.id) return; if (onChange(pl => renamePhaseId(pl, phase.id, id))) onOpen(id); else setId(phase.id) }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} /></label>
        </div>
        <label className="sgFld"><span>What it is for</span>
          <textarea rows={2} value={desc} onChange={e => setDesc(e.target.value)} onBlur={() => desc !== phase.description && set(p => ({ ...p, description: desc }))} /></label>
        <HueSlider label="Colour" hue={phase.hue ?? projectHue} centre={null} range={360} inherit={phase.hue == null}
          onChange={h => set(p => ({ ...p, hue: h }))} onInherit={on => set(p => ({ ...p, hue: on ? null : projectHue }))} />
        <label className="sgFld"><span>Lane</span>
          <select value={phase.laneId ?? ''} onChange={e => {
            if (e.target.value === '+') {
              onChange(pl => { const made = addLane(pl, 'A new lane'); return updatePhase(made.plan, phase.id, p => ({ ...p, laneId: made.lane.id, stack: 0 })) }, 'Made a new lane: name it on the timeline.')
            } else set(p => ({ ...p, laneId: e.target.value, stack: 0 }))
          }}>
            {lanes.map(l => <option key={l.id} value={l.id}>{l.title}</option>)}
            <option value="+">New lane…</option>
          </select>
        </label>

        <div className="sgSec"><span className="sgLab">Starts</span>
          <div className="sgSeg" role="group" aria-label="When it starts">
            {([['open', 'Open'], ['day', 'On a day'], ['after', 'After a milestone']] as Array<[Starts, string]>).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={starts === k} title={k === 'open' ? 'Open: it starts when one of its tasks is first done' : undefined}
                onClick={() => set(p => ({ ...p, start: k === 'day' ? p.start ?? span?.start ?? today : null, after: k === 'after' ? (p.after.length ? p.after : keys.slice(-1).map(x => x.key)) : [] }))}>{label}</button>
            ))}
          </div>
          {starts === 'open' && <span className="sgHint">It starts the first time one of its tasks is done.</span>}
          {starts === 'day' && <input type="date" aria-label="The day it starts" value={phase.start ?? ''} onChange={e => e.target.value && set(p => ({ ...p, start: e.target.value }))} />}
          {starts === 'after' && (
            <div className="sgWrap">
              {phase.after.map(k => <button key={k} type="button" className="sgTag sgTag--chip" onClick={() => set(p => ({ ...p, after: p.after.filter(x => x !== k) }))} title={`No longer wait for ${k}`}>{k} ×</button>)}
              <select aria-label="Also wait for" value="" onChange={e => e.target.value && set(p => ({ ...p, after: [...new Set([...p.after, e.target.value])] }))}>
                <option value="">Wait for…</option>
                {keys.filter(k => !phase.after.includes(k.key)).map(k => <option key={k.key} value={k.key}>{k.title}</option>)}
              </select>
              <span className="sgHint">It starts the day after the last of these is reached.</span>
            </div>
          )}
        </div>

        <div className="sgSec"><span className="sgLab">Ends</span>
          <div className="sgSeg" role="group" aria-label="Its deadline">
            {(['strict', 'loose', 'free'] as const).map(k => (
              <button key={k} type="button" aria-pressed={!phase.shareEnd && phase.deadline.kind === k}
                title={k === 'strict' ? 'A locked date' : k === 'loose' ? 'A date, and a day to review it' : 'It moves: today and the time left, at your pledged pace'}
                onClick={() => set(p => ({ ...p, shareEnd: null, deadline: { kind: k, date: k === 'free' ? null : p.deadline.date ?? span?.end ?? addDays(today, 28), review: k === 'loose' ? p.deadline.review ?? addDays(p.deadline.date ?? span?.end ?? addDays(today, 28), -5) : null } }))}>
                {k === 'strict' ? 'Strict' : k === 'loose' ? 'Loose' : 'Free'}
              </button>
            ))}
          </div>
          {!phase.shareEnd && phase.deadline.kind !== 'free' && (
            <div className="sgRow">
              <label className="sgFld"><span>Deadline</span><input type="date" value={phase.deadline.date ?? ''} onChange={e => e.target.value && set(p => ({ ...p, deadline: { ...p.deadline, date: e.target.value } }))} /></label>
              {phase.deadline.kind === 'loose' && <label className="sgFld"><span>Review on</span><input type="date" value={phase.deadline.review ?? ''} onChange={e => set(p => ({ ...p, deadline: { ...p.deadline, review: e.target.value || null } }))} /></label>}
            </div>
          )}
          <label className="sgFld"><span>Or ends at a milestone shared with another lane</span>
            <select value={phase.shareEnd ?? ''} onChange={e => (e.target.value ? onChange(pl => updatePhase(pl, phase.id, p => ({ ...p, shareEnd: e.target.value })), `${phase.id} now ends at ${e.target.value}: one date for both lanes.`) : onChange(pl => unshare(pl, phase.id)))}>
              <option value="">No: its own deadline</option>
              {shareable.map(k => <option key={k.key} value={k.key}>{k.title}</option>)}
            </select>
          </label>
        </div>

        <div className="sgSec"><span className="sgLab">Time and words</span>
          <div className="sgRow sgRow--top">
            <label className="sgFld"><span>Estimate, hours</span><input type="number" min={0} className="sgShort" value={phase.estimate.hours} onChange={e => set(p => ({ ...p, estimate: { ...p.estimate, hours: Math.max(0, Number(e.target.value) || 0) } }))} /></label>
            <label className="sgFld sgGrow"><span>An item's expected time comes from</span>
              <select value={phase.estimate.basis} onChange={e => set(p => ({ ...p, estimate: { ...p.estimate, basis: e.target.value as Phase['estimate']['basis'] } }))}>
                <option value="goals">Your goals (the times you type)</option><option value="logged">Your logged activity</option><option value="sla">Its template's learnt time</option>
              </select></label>
          </div>
          <div className="sgRow sgRow--top">
            <label className="sgFld"><span>Word goal</span><input type="number" min={0} step={1000} className="sgMid" value={phase.words?.goal ?? ''} placeholder="None"
              onChange={e => { const n = Number(e.target.value); set(p => ({ ...p, words: n > 0 ? { goal: n, baseline: p.words?.baseline ?? null } : null })) }} /></label>
            {phase.words && <label className="sgFld"><span>Words at its start</span><input type="number" min={0} className="sgMid" value={phase.words.baseline ?? ''} placeholder="0"
              onChange={e => set(p => ({ ...p, words: p.words ? { ...p.words, baseline: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) } : null }))} /></label>}
          </div>
          {phase.words && <span className="sgHint">About {pace.toLocaleString()} words a week to reach it by {span ? shortDate(span.end) : 'its end'}.</span>}
        </div>

        <div className="sgSec"><span className="sgLab">Weekly aims (three to five)</span>
          {aims.map((a, k) => (
            <div key={a.id} className="sgRow">
              <input type="checkbox" aria-label={`${a.text || 'Aim'} done`} checked={a.done} onChange={() => setAims(aims.map(x => (x.id === a.id ? { ...x, done: !x.done } : x)))} />
              <input className="sgGrow" aria-label={`Aim ${k + 1}`} defaultValue={a.text} onBlur={e => e.target.value !== a.text && setAims(aims.map(x => (x.id === a.id ? { ...x, text: e.target.value } : x)))} />
              <button type="button" className="sgIb sgIb--sm" aria-label="Take the aim out" title="Take the aim out" onClick={() => setAims(aims.filter(x => x.id !== a.id))}><CloseIcon size={12} /></button>
            </div>
          ))}
          {aims.length < 5 && <button type="button" className="sgBtn" onClick={() => setAims([...aims, { id: `aim_${Date.now().toString(36)}`, text: '', done: false, week: null }])}><PlusIcon size={12} />An aim</button>}
        </div>

        <div className="sgSec"><span className="sgLab">Milestones, in order</span>
          {phase.milestones.map((m, k) => {
            const key = milestoneKey(phase.id, m.n)
            const last = k === phase.milestones.length - 1 && !phase.shareEnd
            const shown = span?.ms.find(x => x.n === m.n)
            return (
              <div key={m.n} className="sgMsRowEd">
                <div className="sgRow">
                  <b className="sgNum">{key}</b>
                  <input className="sgGrow" aria-label={`${key} title`} defaultValue={m.title} placeholder={last ? 'Done' : 'A stage'}
                    onBlur={e => e.target.value !== m.title && set(p => ({ ...p, milestones: p.milestones.map(x => (x.n === m.n ? { ...x, title: e.target.value } : x)) }))} />
                  {m.reached ? <span className="sgTag sgTag--done">reached {shortDate(m.reached)}</span> : <span className="sgHint sgNoWrap">{last ? 'its end' : shown ? `about ${shortDate(shown.date)}` : ''}</span>}
                  {!last && !m.reached && (
                    <button type="button" className="sgIb sgIb--sm" aria-pressed={m.locked} aria-label={m.locked ? `Unlock ${key}'s date` : `Lock ${key}'s date`} title={m.locked ? 'Its date is locked: unlock it' : 'Lock its date'}
                      onClick={() => set(p => ({ ...p, milestones: p.milestones.map(x => (x.n === m.n ? { ...x, locked: !x.locked, date: !x.locked ? shown?.date ?? x.date : null } : x)) }))}><LockIcon size={12} /></button>
                  )}
                  {!last && <button type="button" className="sgIb sgIb--sm" aria-label={`Take ${key} out`} title={`Take ${key} out`} onClick={() => onChange(pl => removeMilestone(pl, phase.id, m.n))}><TrashIcon size={12} /></button>}
                </div>
                {m.locked && !m.reached && <input type="date" aria-label={`${key}'s locked date`} value={m.date ?? ''} onChange={e => set(p => ({ ...p, milestones: p.milestones.map(x => (x.n === m.n ? { ...x, date: e.target.value || null } : x)) }))} />}
                {m.conditions.map((c, j) => <span key={j} className="sgHint">· {c.text}</span>)}
                <input className="sgSmall" aria-label={`Another condition for ${key}`} placeholder="A condition of its own (reached when it is met too)"
                  onKeyDown={e => { const v = e.currentTarget.value.trim(); if (e.key === 'Enter' && v) { set(p => ({ ...p, milestones: p.milestones.map(x => (x.n === m.n ? { ...x, conditions: [...x.conditions, { text: v, goalId: null, share: null, words: null }] } : x)) })); e.currentTarget.value = '' } }} />
              </div>
            )
          })}
          <button type="button" className="sgBtn" onClick={() => onChange(pl => addMilestone(pl, phase.id, ''), 'A new milestone, before its end: drag it along on the timeline.')}><PlusIcon size={12} />A milestone</button>
        </div>

        <div className="sgSec"><span className="sgLab">Repeats</span>
          <div className="sgSeg" role="group" aria-label="How it repeats">
            {([['once', 'Once'], ['back', 'Back to back'], ['count', 'Rounds'], ['until', 'Until a goal']] as const).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={repeatMode === k}
                onClick={() => setRepeat(k === 'once' ? null : { mode: k, rounds: k === 'count' ? Math.max(2, phase.repeat?.rounds ?? 2) : Math.max(2, phase.repeat?.rounds ?? 2), until: phase.repeat?.until ?? 'revisions', round: phase.repeat?.round ?? 1 })}>{label}</button>
            ))}
          </div>
          {phase.repeat?.mode === 'count' && <label className="sgFld"><span>Rounds</span><input type="number" min={2} max={9} className="sgShort" value={phase.repeat.rounds} onChange={e => setRepeat({ ...phase.repeat!, rounds: Math.max(2, Math.min(9, Number(e.target.value) || 2)) })} /></label>}
          {phase.repeat?.mode === 'until' && (
            <label className="sgFld"><span>Until</span>
              <select value={phase.repeat.until} onChange={e => setRepeat({ ...phase.repeat!, until: e.target.value })}>
                {UNTIL.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                {goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
              </select></label>
          )}
          {phase.repeat && <span className="sgHint">Each round is as long as the first, its items fresh; its milestones carry the numbers on.{phase.repeat.mode !== 'count' ? ' A round that may not be needed is hatched.' : ''}</span>}
        </div>

        <div className="sgSec"><span className="sgLab">In it</span>
          {items.map(i => (
            <button key={i.id} type="button" className="sgTItem" onClick={() => (i.kind === 'goal' ? onGoal(i.id) : say(`${i.title}: open it on the timeline to tick its tasks.`))} title={i.kind === 'goal' ? 'Change what it counts' : KIND[i.kind]}>
              {kindIcon(i.kind)}<span className="sgClip sgGrow">{i.title}</span>
              {i.kind === 'goal' && <span className="sgNum">{Math.round(board.goalShare(projectId, i) * 100)}%</span>}
            </button>
          ))}
          {!items.length && <span className="sgHint">Nothing yet: drag across the day or the week to make items, and choose this phase.</span>}
          <button type="button" className="sgBtn" onClick={() => onGoal(null)}><GoalIcon size={12} />A measured goal</button>
          {!facts && goals.length > 0 && <span className="sgHint">Reading the project…</span>}
          {goals.length > 0 && facts && <span className="sgHint">{goals.map(g => `${g.title}: ${g.goal ? PRESET_LABELS[g.goal.preset][0] : ''}`).join(' · ')}</span>}
        </div>
      </div>
      <div className="sgFFoot">
        <button type="button" className="sgIb" aria-label="Before the phase before it" title="Swap with the phase before it in its lane" onClick={() => onChange(pl => swapPhase(pl, phase.id, -1, started))}><ChevronLeftIcon size={16} /></button>
        <button type="button" className="sgIb" aria-label="After the phase after it" title="Swap with the phase after it in its lane" onClick={() => onChange(pl => swapPhase(pl, phase.id, 1, started))}><ChevronRightIcon size={16} /></button>
        <button type="button" className="sgBtn" onClick={() => {
          let made: string | null = null
          onChange(pl => { const c = copyPhase(pl, phase.id, span, today); if ('refused' in c) return c; made = c.phase.id; return c.plan })
          if (made) { say(`Copied ${phase.id} as ${made}, after its last round, its deadline free.`); onOpen(made) }
        }}><CopyIcon size={14} />Copy</button>
        {onKeep && <button type="button" className="sgIb" aria-label={`Keep ${phase.id} in your library`} title="Keep it in your library, with its milestones and items, to copy into any project" onClick={onKeep}><LibraryIcon size={16} /></button>}
        <button type="button" className="sgBtn" onClick={() => set(p => ({ ...p, done: p.done ? null : today, milestones: p.milestones.map((m, k) => (k === p.milestones.length - 1 ? { ...m, reached: p.done ? null : m.reached ?? today } : m)) }), phase.done ? `${phase.id} is under way again.` : `${phase.id} is done.`)}>
          {phase.done ? 'Not done' : 'Done'}
        </button>
        <span className="sgGrow" />
        <button type="button" className="sgIb" aria-label={`Take ${phase.id} out`} title={`Take ${phase.id} out: its items stay in its lane`} onClick={() => { onChange(pl => deletePhase(pl, phase.id), `Took ${phase.id} out; its items are in its lane.`); onClose() }}><TrashIcon size={16} /></button>
      </div>
    </section>
  )
}
