import HeaderUserCard from '../HeaderUserCard'
import SkyToggle from '../theme/SkyToggle'
import SidebarToggle from '../assets/Interfaces/writer/SidebarToggle'
import ScheduleStrip from './ScheduleStrip'
import type { DrawerKind } from './ShellDrawer'
import type { CentreView } from './routes'
import { shownInterfaces, useOpenInterfaces, type InterfaceId } from './interfaces'
import type { MainInterface } from '../interfaceShellTypes'
import type { CurrentUser } from '../userTypes'

// The UUI bar (the shell round, 2026-12-06: shell-v1.md), across the top of the window: the account card on the left, which opens UUI in the
// drawer under the bar; the Clock on the right (the sky toggle, with the schedule toggle that opens the Schedule drawer); and, along its foot,
// the Schedule strip (today). Only one drawer is open at a time. The interfaces are opened from All Interfaces in the centre (SH2); while one is
// maximized, the middle of the bar has a button for each, the one shown pressed, to switch (the shell's round 2, SR7).
function ShellBar({ view, pages = [], onInterface, currentUser, drawer, onDrawer }: {
  view: CentreView
  // The interfaces the plan opens, and what a press on one does (maximizes it).
  pages?: readonly MainInterface[]
  onInterface?: (id: InterfaceId) => void
  currentUser: CurrentUser
  drawer: DrawerKind | null
  onDrawer: (kind: DrawerKind) => void
}) {
  // The Writer's sidebar toggle, while the Writer is shown: maximized, or open in its tile.
  const [open] = useOpenInterfaces()
  const writerShown = view === 'writer' || (view === 'home' && open.includes('writer'))
  return (
    <header className="shellBar">
      <div className="shellBarRow">
        <div className="shellBarLeft">
          {writerShown && <SidebarToggle />}
          <HeaderUserCard user={currentUser} open={drawer === 'user'} onToggle={() => onDrawer('user')} />
        </div>
        {view !== 'home' && onInterface && (
          <div className="shellBarIfaces" role="group" aria-label="Interfaces: one is maximized">
            {shownInterfaces(pages).map(({ id, title, Icon }) => (
              <button key={id} type="button" className="shellBarIface" aria-pressed={view === id} onClick={() => onInterface(id)}>
                <Icon size={14} />{title}
              </button>
            ))}
          </div>
        )}
        <div className="shellBarRight">
          <SkyToggle scheduleOpen={drawer === 'schedule'} onSchedule={() => onDrawer('schedule')} />
        </div>
      </div>
      <ScheduleStrip open={drawer === 'schedule'} onToggle={() => onDrawer('schedule')} />
    </header>
  )
}

export default ShellBar
