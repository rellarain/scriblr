import NavSwitcher from '../NavSwitcher'
import HeaderUserCard from '../HeaderUserCard'
import SkyToggle from '../theme/SkyToggle'
import SidebarToggle from '../assets/Interfaces/writer/SidebarToggle'
import ScheduleStrip from './ScheduleStrip'
import type { DrawerKind } from './ShellDrawer'
import type { MainInterface } from '../interfaceShellTypes'
import type { CurrentUser } from '../userTypes'

// The UUI bar (the shell round, 2026-12-06: shell-v1.md), across the top of the window: the account card on the left, which opens UUI in the
// drawer under the bar; the page buttons; the Clock on the right (the sky toggle, with the schedule toggle that opens the Schedule drawer);
// and, along its foot, the Schedule strip (today). Only one drawer is open at a time.
function ShellBar({ active, onSelect, vuiOpen, pages, currentUser, drawer, onDrawer }: {
  active: MainInterface
  onSelect: (next: MainInterface) => void
  vuiOpen: boolean
  pages: MainInterface[]
  currentUser: CurrentUser
  drawer: DrawerKind | null
  onDrawer: (kind: DrawerKind) => void
}) {
  return (
    <header className="shellBar">
      <div className="shellBarRow">
        <div className="shellBarLeft">
          {active === 'writer' && !vuiOpen && <SidebarToggle />}
          <HeaderUserCard user={currentUser} open={drawer === 'user'} onToggle={() => onDrawer('user')} />
        </div>
        <div className="shellBarRight">
          <NavSwitcher active={active} onSelect={onSelect} vuiOpen={vuiOpen} pages={pages} />
          <SkyToggle scheduleOpen={drawer === 'schedule'} onSchedule={() => onDrawer('schedule')} />
        </div>
      </div>
      <ScheduleStrip open={drawer === 'schedule'} onToggle={() => onDrawer('schedule')} />
    </header>
  )
}

export default ShellBar
