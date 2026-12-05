import NavSwitcher from './NavSwitcher'
import HeaderUserCard from './HeaderUserCard'
import HeaderActivityRibbon from './HeaderActivityRibbon'
import SkyToggle from './theme/SkyToggle'
import SidebarToggle from './assets/Interfaces/writer/SidebarToggle'
import UUI from './assets/Interfaces/UUI'
import type { MainInterface } from './interfaceShellTypes'
import type { CurrentUser } from './userTypes'

interface HeaderProps {
  active: MainInterface
  onSelect: (next: MainInterface) => void
  vuiOpen: boolean
  drawerOpen: boolean
  onToggleDrawer: () => void
  currentUser: CurrentUser
  // The pages the account's plan opens (UUI U1), and whether the Helper interface is open to it.
  pages: MainInterface[]
  helperOpen: boolean
  isAdmin: boolean
  auiOn: boolean
  onToggleAui: () => void
  huiOn: boolean
  onToggleHui: () => void
  waitingChats: number
}

// Two independent layers (see App.scss), not one growing box:
// - .header (always a fixed 40+10=50px across the whole width, z-index above
//   the page) -- the nav row (user card isolated left, the interface
//   container and the sky toggle right -- literal left/right, independent of
//   handedness, by design) and the activity ribbon.
// - .headerDrawerClip, sitting right under row 1 (top: 40px) -- an always
//   fixed-size clipping window (z-index BELOW the Sidebar, so an expanded
//   Sidebar overlaps it, the same way it overlaps Mainscreen/VUI). Inside
//   it, .headerDrawerSlide (UUI + the footer strip, always laid out at
//   their full natural height) slides via transform: minimized, only the
//   footer peeks out right under the activity ribbon; open, it's slid
//   down so UUI itself sits at the top (under row 1) and the footer rests
//   at the very bottom of the screen. Collapsing never resizes or
//   unmounts UUI, just slides it out of the visible window.
function Header({
  active, onSelect, vuiOpen, drawerOpen, onToggleDrawer, currentUser, pages, helperOpen,
  isAdmin, auiOn, onToggleAui, huiOn, onToggleHui, waitingChats,
}: HeaderProps) {
  return (
    <>
      <header className="header">
        <div className="headerNavRow">
          <div className="headerNavLeft">
            {active === 'writer' && !vuiOpen && <SidebarToggle />}
            <HeaderUserCard user={currentUser} open={drawerOpen} onToggle={onToggleDrawer} />
          </div>
          <div className="headerNavRight">
            <NavSwitcher
              active={active} onSelect={onSelect} vuiOpen={vuiOpen} pages={pages} helperOpen={helperOpen}
              isAdmin={isAdmin} auiOn={auiOn} onToggleAui={onToggleAui}
              huiOn={huiOn} onToggleHui={onToggleHui} waitingChats={waitingChats}
            />
            <SkyToggle />
          </div>
        </div>

        <HeaderActivityRibbon />
      </header>

      <div className={drawerOpen ? 'headerDrawerClip headerDrawerClip--open' : 'headerDrawerClip'}>
        <div className={drawerOpen ? 'headerDrawerSlide headerDrawerSlide--open' : 'headerDrawerSlide'}>
          <div className="headerDrawerRow">
            <UUI />
          </div>
          <div className="headerDrawerFooterRow" aria-hidden="true" />
        </div>
      </div>
    </>
  )
}

export default Header
