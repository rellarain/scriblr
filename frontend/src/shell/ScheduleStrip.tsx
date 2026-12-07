import { useAccount } from '../account/accountStore'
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
function ScheduleStrip({ open, onToggle }: { open: boolean; onToggle: () => void }) {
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

export default ScheduleStrip
