import { useEffect, type CSSProperties } from 'react'
import { repeatLong, repeats } from '../../lib/schedule/repeats'
import { clock } from '../../lib/schedule/dates'
import { activityGrid, doneGrid, rates, streak, type FacetTotals, type GridDay } from '../../lib/schedule/tracking'
import { fillColorCss } from '../../theme/bookColors'
import { CloseIcon, LibraryIcon } from '../../assets/icons'
import { useStoredState } from '../../assets/Interfaces/writer/storage'
import { OWN, type Board, type BoardEntry } from './board'
import type { ItemAction } from './useEverySchedule'
import { KIND, dayName, duration, kindIcon } from './words'

interface Props {
  entry: BoardEntry
  board: Board
  style: CSSProperties
  /** Tick a step: of a process or checklist (itself), or of a routine (for this time of it). */
  onStep: (step: number) => void
  /** Done or not done: a task, or this time of a repeating item. */
  onDone: (done: boolean) => void
  /** This time of a repeating item skipped, or not. */
  onSkip: (skip: boolean) => void
  onClose: () => void
  /** The first day of this week, for a routine's week. */
  weekFirst: string
  /** The activity log's days for the item's project (every project for the writer's own); null until read. */
  daily: Record<string, FacetTotals> | null
  needActivity: () => void
  /** A timed exercise started (the Writer opens its page). */
  onStart?: () => void
  /** The item kept in the writer's library. */
  onKeep?: () => void
  /** What it offers in place of Done and Skip, when it is changed elsewhere (the Office's Claim and Done). */
  actions?: ItemAction[]
}

const LEVEL_SAYS = { pct: ['none', 'some', 'half or more', 'all'], act: ['no', 'a little', 'the usual', 'more than the usual'] }

// An item opened from the grid (docs/requirements/schedule-v1.md: clicking one floats it over what is beside it): where it is, how it repeats,
// its tasks to tick, and this time of it done or skipped. A routine shows how it is kept (roadmap GS8): its streak, this week and this month, and
// the last five weeks, each day's share of its tasks done or its activity against the usual.
export default function ItemFloat({ entry, board, style, onStep, onDone, onSkip, onClose, weekFirst, daily, needActivity, onStart, onKeep, actions }: Props) {
  const [heat, setHeat] = useStoredState<'pct' | 'act'>('scriblr.schedule.heat', 'pct')
  const { item } = entry
  const plan = entry.projectId === OWN ? null : board.plans[entry.projectId]
  const project = board.projects.find(p => p.id === entry.projectId)
  const phase = item.phaseId ? plan?.phases.find(p => p.id === item.phaseId) : null
  const lane = !phase && item.laneId ? plan?.lanes.find(l => l.id === item.laneId) : null
  const where = entry.projectId === OWN ? 'Yours, across every project' : phase ? `${phase.id} ${phase.title}` : `${lane?.title ?? 'Ongoing'}, ${project?.title ?? ''}`
  const again = repeats(item.repeat)
  const occurrences = entry.projectId === OWN ? board.ownOccurrences : plan?.occurrences ?? []
  const occ = occurrences.find(o => o.itemId === item.id && o.date === entry.due)
  const timeSteps = occ?.steps ?? []
  const ticked = (k: number) => (again && item.kind === 'routine' ? timeSteps.includes(item.steps[k].id) : item.steps[k].done)
  const done = entry.status === 'done'
  const line = [KIND[item.kind], where, again ? repeatLong(item.repeat) : item.date ? `On ${dayName(item.date, true)}` : '', item.estimateMinutes ? `expected ${duration(item.estimateMinutes)}` : ''].filter(Boolean).join(' · ')
  const stepsLab = item.kind === 'process' ? 'Its tasks, in order' : item.kind === 'checklist' ? 'Its tasks, done together, in any order' : 'Each time'

  const tracked = again && (item.kind === 'routine' || item.kind === 'exercise')
  const input = { today: board.today, occurrences, rest: plan?.restDays }
  useEffect(() => { if (tracked && heat === 'act') needActivity() }, [tracked, heat, needActivity])
  const r = tracked ? rates(item, weekFirst, input) : null
  const grid: GridDay[] = !tracked ? [] : heat === 'pct' ? doneGrid(item, input) : daily ? activityGrid(daily, board.today, item.facet) : []

  return (
    <section className="sgFloat" style={{ ...style, '--c': fillColorCss(entry.hue) } as CSSProperties} aria-label={item.title}>
      <div className="sgFHead sgFHead--hued">
        {kindIcon(item.kind, 16)}<h3 className="sgGrow sgClip">{item.title}</h3>
        {onKeep && <button type="button" className="sgIb" aria-label={`Keep ${item.title} in your library`} title="Keep it in your library, to copy into any project" onClick={onKeep}><LibraryIcon size={16} /></button>}
        <button type="button" className="sgIb" aria-label="Close" title="Close" onClick={onClose}><CloseIcon size={16} /></button>
      </div>
      <div className="sgFBody">
        <p className="sgHint">{line}</p>
        <p className="sgHint">{dayName(entry.day, true)}{entry.time ? `, ${clock(entry.time.start)} – ${clock(entry.time.end)}` : ', any time'}{entry.status === 'carried' ? `, carried from ${dayName(entry.due, true)}` : ''}{entry.status === 'missed' ? ', missed' : ''}</p>
        {item.kind === 'exercise' && item.exercise && <p className="sgSerif">{item.exercise.prompt}</p>}
        {item.steps.length > 0 && (
          <div className="sgSec"><span className="sgLab">{stepsLab}</span>
            {item.steps.map((s, k) => (
              <label key={s.id} className={ticked(k) ? 'sgCk sgCk--done' : 'sgCk'}>
                <input type="checkbox" checked={ticked(k)} disabled={item.kind === 'process' && k > 0 && !ticked(k - 1) && !ticked(k)} onChange={() => onStep(k)} />
                <span className="sgGrow">{s.text}</span>{s.date && <span className="sgNum">{dayName(s.date)}{s.time ? ` ${clock(s.time.start)}` : ''}</span>}
              </label>
            ))}
          </div>
        )}
        {tracked && r && (
          <div className="sgSec">
            <div className="sgStats">
              <span><b>{streak(item, input)}</b>{item.repeat?.days.length === 7 ? 'Days in a row' : 'Times in a row'}</span>
              <span><b>{r.week[0]} of {r.week[1]}</b>This week</span>
              <span><b>{r.month[0]} of {r.month[1]}</b>This month</span>
            </div>
            <div className="sgRow"><span className="sgLab sgGrow">The last five weeks</span>
              <div className="sgSeg" role="group" aria-label="What the days show">
                <button type="button" aria-pressed={heat === 'pct'} onClick={() => setHeat('pct')}>% done</button>
                <button type="button" aria-pressed={heat === 'act'} onClick={() => setHeat('act')}>Activity</button>
              </div>
            </div>
            {heat === 'act' && !daily ? <span className="sgHint">Reading the activity…</span> : (
              <div className="sgHeat" role="img" aria-label={heat === 'pct' ? 'Each day of the last five weeks: how much of its tasks were done' : 'Each day of the last five weeks: its activity against the usual'}>
                {grid.map(g => (
                  <i key={g.day} className={g.level === null ? 'sgHeatDay' : `sgHeatDay sgHeatDay--l${g.level}`}
                    title={`${dayName(g.day, true)}: ${g.level === null ? 'nothing due' : `${LEVEL_SAYS[heat][g.level]} ${heat === 'pct' ? 'of its tasks done' : 'activity'}`}`} />
                ))}
              </div>
            )}
            <span className="sgHint">{heat === 'pct' ? 'Each square is a day: how much of that day’s tasks of this routine were done.' : 'Each square is a day: how much the activity log has, against your usual.'}</span>
          </div>
        )}
      </div>
      <div className="sgFFoot">
        {onStart && entry.status !== 'done' && <button type="button" className="sgBtn sgBtn--main" onClick={onStart}>Start, {item.exercise?.minutes ?? 10} minutes</button>}
        {actions?.map(a => <button key={a.label} type="button" className={a.main ? 'sgBtn sgBtn--main' : 'sgBtn'} onClick={a.run}>{a.label}</button>)}
        {!actions && (again || item.kind === 'task' || item.kind === 'exercise') && entry.step === null && (
          <button type="button" className={done ? 'sgBtn' : 'sgBtn sgBtn--main'} onClick={() => onDone(!done)}>{done ? 'Not done' : 'Done'}</button>
        )}
        {!actions && again && entry.step === null && !done && <button type="button" className="sgBtn" onClick={() => onSkip(entry.status !== 'skipped')}>{entry.status === 'skipped' ? 'Not skipped' : 'Skip this time'}</button>}
        <span className="sgGrow" />
      </div>
    </section>
  )
}
