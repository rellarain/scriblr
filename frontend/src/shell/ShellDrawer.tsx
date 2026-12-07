import { useEffect, useState } from 'react'
import UUI from '../assets/Interfaces/UUI'
import UserSchedule from '../assets/Interfaces/user/UserSchedule'

// What the drawer under the UUI bar holds: UUI (opened by the account card) or the Schedule console (opened by the Clock's schedule toggle or
// the Schedule strip). Only one is open at a time.
export type DrawerKind = 'user' | 'schedule'

// The drawer slides down over the page from under the UUI bar. UUI stays mounted while it is shut (its consoles keep their state); what was
// shown last stays in it while it slides away.
function ShellDrawer({ open }: { open: DrawerKind | null }) {
  const [shown, setShown] = useState<DrawerKind>(open ?? 'user')
  useEffect(() => { if (open) setShown(open) }, [open])
  return (
    <div className={open ? 'shellDrawer shellDrawer--open' : 'shellDrawer'} data-drawer={shown}>
      <div className="shellDrawerPane" hidden={shown !== 'user'}>
        <UUI />
      </div>
      <div className="shellDrawerPane" hidden={shown !== 'schedule'}>
        <section className="shellSchedule" aria-label="Schedule">
          <h1 className="uUIConsoleTitle">Schedule</h1>
          {(open === 'schedule' || shown === 'schedule') && <UserSchedule />}
        </section>
      </div>
    </div>
  )
}

export default ShellDrawer
