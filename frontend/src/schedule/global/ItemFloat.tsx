import type { CSSProperties } from 'react'
import { repeatLong, repeats } from '../../lib/schedule/repeats'
import { clock } from '../../lib/schedule/dates'
import { fillColorCss } from '../../theme/bookColors'
import { CloseIcon } from '../../assets/icons'
import { OWN, type Board, type BoardEntry } from './board'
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
}

// An item opened from the grid (docs/requirements/schedule-v1.md: clicking one floats it over what is beside it): where it is, how it repeats,
// its tasks to tick, and this time of it done or skipped.
export default function ItemFloat({ entry, board, style, onStep, onDone, onSkip, onClose }: Props) {
  const { item } = entry
  const plan = entry.projectId === OWN ? null : board.plans[entry.projectId]
  const project = board.projects.find(p => p.id === entry.projectId)
  const phase = item.phaseId ? plan?.phases.find(p => p.id === item.phaseId) : null
  const lane = !phase && item.laneId ? plan?.lanes.find(l => l.id === item.laneId) : null
  const where = entry.projectId === OWN ? 'Yours, across every project' : phase ? `${phase.id} ${phase.title}` : `${lane?.title ?? 'Ongoing'}, ${project?.title ?? ''}`
  const again = repeats(item.repeat)
  const occ = plan?.occurrences.find(o => o.itemId === item.id && o.date === entry.due)
  const timeSteps = occ?.steps ?? []
  const ticked = (k: number) => (again && item.kind === 'routine' ? timeSteps.includes(item.steps[k].id) : item.steps[k].done)
  const done = entry.status === 'done'
  const line = [KIND[item.kind], where, again ? repeatLong(item.repeat) : item.date ? `On ${dayName(item.date, true)}` : '', item.estimateMinutes ? `expected ${duration(item.estimateMinutes)}` : ''].filter(Boolean).join(' · ')
  const stepsLab = item.kind === 'process' ? 'Its tasks, in order' : item.kind === 'checklist' ? 'Its tasks, done together, in any order' : 'Each time'
  return (
    <section className="sgFloat" style={{ ...style, '--c': fillColorCss(entry.hue) } as CSSProperties} aria-label={item.title}>
      <div className="sgFHead sgFHead--hued">
        {kindIcon(item.kind, 16)}<h3 className="sgGrow sgClip">{item.title}</h3>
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
      </div>
      <div className="sgFFoot">
        {(again || item.kind === 'task' || item.kind === 'exercise') && entry.step === null && (
          <button type="button" className={done ? 'sgBtn' : 'sgBtn sgBtn--main'} onClick={() => onDone(!done)}>{done ? 'Not done' : 'Done'}</button>
        )}
        {again && entry.step === null && !done && <button type="button" className="sgBtn" onClick={() => onSkip(entry.status !== 'skipped')}>{entry.status === 'skipped' ? 'Not skipped' : 'Skip this time'}</button>}
        <span className="sgGrow" />
      </div>
    </section>
  )
}
