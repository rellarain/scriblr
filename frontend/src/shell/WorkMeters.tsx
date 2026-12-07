import { useEffect } from 'react'
import { PauseIcon, PlayIcon } from '../assets/icons'
import { loadQueues, setOnBreak, useQueues } from '../support/supportStores'

// Minutes as "2h 05m", "45m".
export function duration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  const h = Math.floor(m / 60)
  return h > 0 ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`
}

// A meter standing upright on the rail: its fill rises from the bottom.
function Meter({ label, short, value, max, text, over = false }: { label: string; short: string; value: number; max: number; text: string; over?: boolean }) {
  const share = max > 0 ? Math.min(1, value / max) : 0
  return (
    <div className="workMeter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} aria-valuetext={text} title={`${label}: ${text}`}>
      <span className="workMeterBar" aria-hidden="true">
        <span className={over ? 'workMeterFill workMeterFill--over' : 'workMeterFill'} style={{ height: `${share * 100}%` }} />
      </span>
      <span className="workMeterLabel" aria-hidden="true">{short}</span>
    </div>
  )
}

// Today's helper time on HUI's rail (it was AUI's part of the band before the shell round): the work done against what remains of the helper
// time scheduled, the break earned by it against the break used, and Start or End a break. It looks again every minute (the backend works it
// out from the clock: storage/queues.py work_today). A day with no helper time shows nothing.
function WorkMeters() {
  const { view } = useQueues()
  useEffect(() => {
    const id = window.setInterval(() => { void loadQueues() }, 60_000)
    return () => window.clearInterval(id)
  }, [])
  const work = view?.me.work
  const onShift = !!view?.me.onShift
  if (!work || work.scheduled === 0) return null
  return (
    <div className="workMeters" role="group" aria-label="Helper time today">
      <div className="workMeterPair">
        <Meter label="Work" short="W" value={work.complete} max={work.complete + work.remaining} text={`${duration(work.complete)} done, ${duration(work.remaining)} to go`} />
        <Meter
          label="Break" short="B" value={work.breakUsed} max={work.breakEarned} over={work.breakUsed > work.breakEarned}
          text={`${duration(work.breakUsed)} of ${duration(work.breakEarned)} earned`}
        />
      </div>
      <button
        type="button" className={work.onBreak ? 'shellRailBtn shellRailBtn--on' : 'shellRailBtn'}
        aria-pressed={work.onBreak} disabled={!work.onBreak && !onShift}
        aria-label={work.onBreak ? 'End the break' : 'Start a break'}
        title={work.onBreak ? 'End the break: back to taking chats' : onShift ? 'Start a break: no new chats come to you' : 'No helper time now'}
        onClick={() => void setOnBreak(!work.onBreak)}
      >
        {work.onBreak ? <PlayIcon size={20} /> : <PauseIcon size={20} />}
      </button>
    </div>
  )
}

export default WorkMeters
