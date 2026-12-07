import HeaderUserCard from '../HeaderUserCard'
import SkyToggle from '../theme/SkyToggle'
import SidebarToggle from '../assets/Interfaces/writer/SidebarToggle'
import ScheduleStrip from './ScheduleStrip'
import type { DrawerKind } from './ShellDrawer'
import type { CentreView } from './routes'
import type { CurrentUser } from '../userTypes'

// The UUI bar (the shell round, 2026-12-06: shell-v1.md), across the top of the window: the account card on the left, which opens UUI in the
// drawer under the bar; the Clock on the right (the sky toggle, with the schedule toggle that opens the Schedule drawer); and, along its foot,
// the Schedule strip (today). Only one drawer is open at a time. The interfaces are opened from All Interfaces in the centre (SH2).
function ShellBar({ view, currentUser, drawer, onDrawer }: {
  view: CentreView
  currentUser: CurrentUser
  drawer: DrawerKind | null
  onDrawer: (kind: DrawerKind) => void
}) {
  return (
    <header className="shellBar">
      <div className="shellBarRow">
        <div className="shellBarLeft">
          {view === 'writer' && <SidebarToggle />}
          <HeaderUserCard user={currentUser} open={drawer === 'user'} onToggle={() => onDrawer('user')} />
        </div>
        <div className="shellBarRight">
          <SkyToggle scheduleOpen={drawer === 'schedule'} onSchedule={() => onDrawer('schedule')} />
        </div>
      </div>
      <ScheduleStrip open={drawer === 'schedule'} onToggle={() => onDrawer('schedule')} />
    </header>
  )
}

export default ShellBar
