import { useEffect, useRef, useState } from 'react'
import { exerciseDone } from '../../../../api/templatesApi'
import { CheckIcon, CloseIcon, PauseIcon, PlayIcon } from '../../../icons'
import { planStore } from '../schedule/planStore'

export interface ExerciseStart {
  projectId: string; itemId: string; prompt: string; minutes: number
  /** Started from the global Schedule: the project its item is in (or the writer's own) and the day it was due, to mark it done there. */
  mark?: { projectId: string; due: string }
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
const wordsIn = (text: string) => text.match(/\S+/g)?.length ?? 0

// A timed writing exercise over the open shelf: the prompt, the time left, and a clean page. When the time is up, or it is stopped, what was written is kept as a
// note of the project's Scratchpad, the exercise is counted and the words are in the activity.
export default function Exercise({ start, prompts, onClose }: {
  start: ExerciseStart
  // The other prompts there are (the writer's own and the project's).
  prompts: string[]
  // What became of it, to be said, and whether it was kept.
  onClose: (said: string, kept?: boolean) => void
}) {
  const [prompt, setPrompt] = useState(start.prompt)
  const [left, setLeft] = useState(start.minutes * 60)
  const [on, setOn] = useState(true)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const page = useRef<HTMLTextAreaElement>(null)
  const ending = useRef(false)
  useEffect(() => { page.current?.focus({ preventScroll: true }) }, [])

  const end = async () => {
    if (ending.current) return
    if (!text.trim()) { onClose('Nothing was written, so nothing was kept.'); return }
    ending.current = true
    setOn(false)
    try {
      // What is waiting in the plan is saved first, so that the plan that comes back has it.
      planStore.flush([start.projectId])
      const { planner } = await exerciseDone(start.projectId, { prompt, body: text.trim(), itemId: prompt === start.prompt ? start.itemId : null })
      planStore.load(start.projectId, planner)
      onClose('Kept as a note in the Scratchpad.', true)
    } catch (err) {
      ending.current = false
      setError(err instanceof Error && err.message ? err.message : 'It could not be kept. Your words are still here: try again.')
    }
  }
  // Counted by the clock, not by the ticks, so a window in the background does not stretch the time.
  useEffect(() => {
    if (!on || left <= 0) return undefined
    const until = Date.now() + left * 1000
    const t = setInterval(() => setLeft(Math.max(0, Math.round((until - Date.now()) / 1000))), 500)
    return () => clearInterval(t)
  }, [on]) // eslint-disable-line react-hooks/exhaustive-deps
  const finish = useRef(end)
  finish.current = end
  useEffect(() => { if (left === 0) void finish.current() }, [left])

  const at = prompts.indexOf(prompt), next = prompts.length > 1 ? prompts[(at + 1) % prompts.length] : null
  return (
    <section className="bkExercise" aria-label="Writing exercise">
      <div className="bkSheet">
        <div className="bkRow"><span className="bkLab bkGrow">Writing exercise</span><b className="bkClock bkNum" role="timer" aria-label="Time left">{clock(left)}</b></div>
        <div className="bkBar1"><i style={{ width: `${(1 - left / (start.minutes * 60)) * 100}%` }} /></div>
        <h3 className="bkPrompt">{prompt}</h3>
        <div className="bkRow bkRow--wrap">
          <button type="button" className="bkBtn bkBtn--main" disabled={left === 0} onClick={() => setOn(x => !x)}>{on ? <PauseIcon size={14} /> : <PlayIcon size={14} />} {on ? 'Pause' : 'Go on'}</button>
          {next && next !== prompt && <button type="button" className="bkBtn" onClick={() => setPrompt(next)}>Another prompt</button>}
          <span className="bkGrow bkNum">{wordsIn(text)} {wordsIn(text) === 1 ? 'word' : 'words'}</span>
          <button type="button" className="bkBtn" onClick={() => void end()}>{text.trim() ? <><CheckIcon size={14} /> Stop and keep it</> : <><CloseIcon size={14} /> Stop</>}</button>
        </div>
        {error && <p role="alert">{error}</p>}
        <textarea ref={page} className="bkPage" aria-label="Your exercise" value={text} maxLength={100_000} onChange={e => setText(e.target.value)} />
      </div>
    </section>
  )
}
