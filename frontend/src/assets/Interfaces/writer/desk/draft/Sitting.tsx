import { useEffect, useRef, useState, type RefObject } from 'react'
import { CheckIcon } from '../../../../icons'
import { usePopover } from '../../bookcase/draft/usePopover'

// A timed sitting, and what is offered on a name of the plot found where its plotline is not assigned (the Writer as a desk, D5).

// A sitting with a clock: so many minutes of writing, with the shell stepped back. `left`: the seconds it had left when it was paused (none: it runs,
// until `until`). `from`: the words written this session when it began. `alone`: Only the page was on already (it is left on when the sitting ends; one
// the sitting turned on goes off with it). With a `prompt` it is written in a loose scene of its own. One asked for by the
// Schedule (a writing exercise there) says which item it is, to be marked done.
export interface Sitting {
  minutes: number
  until: number
  left: number | null
  from: number
  alone: boolean
  prompt: string | null
  hide: boolean
  item?: { itemId: string; mark?: { projectId: string; due: string } }
}
export const SIT_MINUTES = [10, 15, 25, 45]
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
export const secondsLeft = (sit: Sitting, now = Date.now()) => sit.left ?? Math.max(0, Math.round((sit.until - now) / 1000))

// The time a sitting has left. Counted by the clock, not by the ticks, so a window in the background does not stretch it.
export function SitClock({ sit, onDone }: { sit: Sitting; onDone: () => void }) {
  const [left, setLeft] = useState(() => secondsLeft(sit))
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    setLeft(secondsLeft(sit))
    if (sit.left !== null) return undefined
    const t = setInterval(() => { const now = secondsLeft(sit); setLeft(now); if (now === 0) { clearInterval(t); done.current() } }, 500)
    return () => clearInterval(t)
  }, [sit])
  return <span className="bkNum" role="timer" aria-label="Time left in the sitting">{clock(left)}{sit.left !== null ? ' paused' : ' left'}</span>
}

// A name of the plot in the text of a chapter its plotline is not assigned to: assign it here, or say that it is not that.
export function AssignOffer({ at, root, title, where, onAssign, onNot, onClose }: {
  at: { left: number; top: number; bottom: number }
  root: RefObject<HTMLElement>
  title: string
  // "Chapter 2".
  where: string
  onAssign: () => void
  onNot: () => void
  onClose: () => void
}) {
  const { box, spot } = usePopover(at, root, 260, onClose)
  return (
    <div ref={box} className="bkPop dkOffer" style={spot} role="dialog" aria-label={`${title} is not assigned here`}>
      <p><b>{title}</b> is in the plot, and not assigned to {where}.</p>
      <div className="bkRow bkRow--wrap">
        <button type="button" className="bkBtn bkBtn--main" onClick={onAssign}><CheckIcon size={13} /> Assign it here</button>
        <button type="button" className="bkBtn" onClick={onNot}>Not here</button>
      </div>
    </div>
  )
}
