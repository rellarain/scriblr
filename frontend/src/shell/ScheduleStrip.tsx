import { useEffect, useState, type CSSProperties } from 'react'
import { useAccount } from '../account/accountStore'
import { clock } from '../lib/schedule/dates'
import { nowAndNext } from '../lib/schedule/day'
import { useEverySchedule } from '../schedule/global/useEverySchedule'
import { duration } from '../schedule/global/words'
import { fillColorCss } from '../theme/bookColors'
import { rolesOf } from '../assets/Interfaces/user/UserSchedule'

const localToday = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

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

export default NowNextStrip
