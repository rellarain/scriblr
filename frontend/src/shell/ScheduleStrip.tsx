import { useEffect, useState, type CSSProperties } from 'react'
import { useAccount } from '../account/accountStore'
import { SCHEDULE_V2 } from '../features'
import { clock } from '../lib/schedule/dates'
import { nowAndNext } from '../lib/schedule/day'
import { useEverySchedule } from '../schedule/global/useEverySchedule'
import { duration } from '../schedule/global/words'
import { fillColorCss } from '../theme/bookColors'
import { rolesOf } from '../assets/Interfaces/user/UserSchedule'
import { SLOTS_A_DAY, roleVars } from '../schedule/roleCalendar'
import { roleEntries, stripRuns, stripSummary } from '../schedule/roleEntries'
import { useRoleSources } from '../schedule/useRoleSources'
import { useRibbon, useScheduleNotices } from './todayActivity'

const localToday = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const pct = (slot: number) => `${(slot / SLOTS_A_DAY) * 100}%`

// The UUI bar's Schedule strip (the shell round, 2026-12-06): today across the bar's foot, 144 ten-minute slots, each block of time a role
// has scheduled in that role's colour (the Schedule console's: writing, reading, learning, helper time, admin work), and the slot the clock is
// in, in the ink. Pressing it opens the Schedule drawer (as the Clock's schedule toggle does). It also keeps the schedule reminders running.
function DayStrip({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { account } = useAccount()
  const roles = rolesOf(account?.roles ?? null)
  const sources = useRoleSources(roles)
  const { data, shifts, nowSlot } = useRibbon()
  useScheduleNotices(data, shifts, nowSlot)
  const date = data?.date ?? localToday()
  const runs = stripRuns(roleEntries(sources, r => roles.includes(r), date, date), date)
  const summary = stripSummary(runs)
  return (
    <button
      type="button" className="scheduleStrip" aria-pressed={open}
      aria-label={`Today: ${summary}. ${open ? 'Close' : 'Open'} the Schedule`} title={open ? 'Close the Schedule' : 'Open the Schedule'}
      onClick={onToggle}
    >
      {runs.map(r => (
        <span key={r.start} className="scheduleStripBlock" data-role={r.role} style={{ left: pct(r.start), width: pct(r.end - r.start), ...roleVars(r.role) }} />
      ))}
      <span className="scheduleStripNow" style={{ left: pct(nowSlot) }} />
    </button>
  )
}

const nowAt = () => { const d = new Date(); return { today: localToday(), now: d.getHours() * 60 + d.getMinutes() } }

// The strip as the global Schedule's Now and next (docs/requirements/schedule-v1.md, Settled while planning; roadmap GS10): what is on now, until
// when, and what comes next today, at what time and how soon, across every role, each with its colour. Pressing it opens the Schedule drawer.
function NowNextStrip({ open, onToggle, today: fixedToday, now: fixedNow }: { open: boolean; onToggle: () => void; today?: string; now?: number }) {
  const { account } = useAccount()
  const roles = rolesOf(account?.roles ?? null)
  const [at, setAt] = useState(nowAt)
  useEffect(() => { const t = setInterval(() => setAt(nowAt()), 30_000); return () => clearInterval(t) }, [])
  const today = fixedToday ?? at.today, now = fixedNow ?? at.now
  const { board } = useEverySchedule(roles, today)
  const todays = board.entriesOn(today).filter(e => e.step === null && e.status !== 'done').sort((a, b) => (a.time?.start ?? 0) - (b.time?.start ?? 0))
  const nn = nowAndNext(todays, now)
  const nowSays = nn.now ? `${nn.now.title}, until ${clock(nn.now.time!.end % 1440)}` : 'nothing'
  const nextSays = nn.next ? `${nn.next.title}, at ${clock(nn.next.time!.start)}, in ${duration(nn.next.time!.start - now)}` : 'nothing more today'
  const dot = (hue: number) => ({ '--nn-c': fillColorCss(hue) }) as CSSProperties
  return (
    <button type="button" className="scheduleStrip scheduleStrip--nn" aria-pressed={open} aria-label={`Now: ${nowSays}. Next: ${nextSays}. ${open ? 'Close' : 'Open'} the Schedule`} title={open ? 'Close the Schedule' : 'Open the Schedule'} onClick={onToggle}>
      <span className="nnPart"><b>Now</b>{nn.now ? <><i className="nnDot" style={dot(nn.now.hue)} /><span className="nnTitle">{nn.now.title}</span><span className="nnWhen">until {clock(nn.now.time!.end % 1440)}</span></> : <span className="nnWhen">nothing</span>}</span>
      <span className="nnPart"><b>Next</b>{nn.next ? <><i className="nnDot" style={dot(nn.next.hue)} /><span className="nnTitle">{nn.next.title}</span><span className="nnWhen">at {clock(nn.next.time!.start)}, in {duration(nn.next.time!.start - now)}</span></> : <span className="nnWhen">nothing more today</span>}</span>
    </button>
  )
}

/** The UUI bar's Schedule strip: Now and next on the global Schedule, or the day's blocks while it is switched off. */
export default function ScheduleStrip(props: { open: boolean; onToggle: () => void; today?: string; now?: number }) {
  return SCHEDULE_V2 ? <NowNextStrip {...props} /> : <DayStrip open={props.open} onToggle={props.onToggle} />
}
export { NowNextStrip }
