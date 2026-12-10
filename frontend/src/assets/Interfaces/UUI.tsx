import { useState, type ComponentType, type ReactNode, type KeyboardEvent } from 'react'
import {
  BarChartIcon, CalendarIcon, EnvelopeIcon, PencilIcon, UserIcon,
  FlagIcon, GearIcon, HelpIcon,
  type IconProps,
} from '../icons'
import CustomizeControls from '../../CustomizeControls'
import FlagSettings from './FlagSettings'
import ThemeSettingsPanel from '../../theme/ThemeSettingsPanel'
import TileArea, { type AreaTile } from '../../components/tiles/TileArea'
import { SideColumn, SideSplit } from '../../components/SideColumn'
import { consoleTile, useRailSlots } from '../../components/tiles/consoleTiles'
import HelpTile from '../../components/help/HelpTile'
import { HELP_TARGETS } from '../../channels/helpTargets'
import UserNotifications from './user/UserNotifications'
import ProfileConsole from './user/ProfileConsole'
import AuthorProfile from './user/AuthorProfile'
import SubscriptionConsole from './user/SubscriptionConsole'
import NotificationKinds from './user/NotificationKinds'
import UserActivity from './user/UserActivity'
import Portfolio from '../../portfolio/Portfolio'

// The User panel (in the header drawer), per scrilbrPlan.md's "User Page (UUI)"
// section, as tiles (the global tile, components/tiles/TileArea.tsx): the consoles are Dashboard and Account, each holding
// its pages as tiles (their rail is in its title bar), then Settings and Help, which are consoles of their own (last in the panel's
// rail) and never tiles of a section. Dashboard's settings are the theme customization tool on its own; Account's carry
// the rails' sides and autosave plus that same theme tool, embedded inline. The Schedule is the Clock's drawer (the shell round, 2026-12-06).
//
// The root class is "uUIPanel"/"uUIContent", deliberately NOT "uUI" -- that class
// already exists in App.scss as one of the shared, absolutely-positioned
// Mainscreen-layer selectors (.uUI, .rUI, .lUI, .wUI, .aUI), and this UUI is a
// header-drawer resident, not a Mainscreen member.

// A page with a `Console` shows that editor in place of its placeholder text.
interface UuiPage { key: string; label: string; Icon: ComponentType<IconProps>; body: string; Console?: ComponentType }

interface UuiSection {
  key: 'dashboard' | 'account'
  label: string
  Icon: ComponentType<IconProps>
  pages: UuiPage[]
  help: string
  settings?: () => ReactNode
}

const SECTIONS: UuiSection[] = [
  {
    key: 'dashboard', label: 'Dashboard', Icon: BarChartIcon,
    help: 'Resources and assistance using the Dashboard console here.',
    settings: () => <><NotificationKinds /><ThemeSettingsPanel /></>,
    pages: [
      { key: 'activityLog', label: 'Activity Log', Icon: BarChartIcon, body: 'View your activity log here.', Console: UserActivity },
      { key: 'notifications', label: 'Notifications', Icon: EnvelopeIcon, body: 'View your notifications here.', Console: UserNotifications },
    ],
  },
  {
    key: 'account', label: 'Account', Icon: UserIcon,
    help: 'Resources and assistance using the Account console here.',
    settings: () => <CustomizeControls />,
    pages: [
      { key: 'profile', label: 'Profile', Icon: UserIcon, body: 'Manage your profile details here.', Console: ProfileConsole },
      { key: 'authorProfile', label: 'Author profile', Icon: PencilIcon, body: 'Your pen name, bio and links.', Console: AuthorProfile },
      { key: 'subscription', label: 'Subscription', Icon: CalendarIcon, body: 'Manage your subscription here.', Console: SubscriptionConsole },
      { key: 'portfolio', label: 'Portfolio', Icon: BarChartIcon, body: 'Your learning: what it built, how far along, what you passed.', Console: Portfolio },
      { key: 'flags', label: 'Flags', Icon: FlagIcon, body: 'Choose how each content flag is shown to you: hidden, marked, highlight or spoiler.', Console: FlagSettings },
    ],
  },
]

function UUI() {
  const slots = useRailSlots()
  const [rail, setRail] = useState<HTMLElement | null>(null)
  // The consoles: each section holds its pages as tiles (their rail in its title bar). Settings and Help are the title row's (the shell's round 2,
  // SR4): help, then the gear, at its right end, opening as a column along the panel's right side, the full height under the title row, the
  // consoles narrowing beside it (the shell's round 3, PC1); pressed again, Close or Escape, it folds.
  const [band, setBand] = useState<'settings' | 'help' | null>(null)
  const fold = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); setBand(null) } }
  const tiles: AreaTile[] = [
    ...SECTIONS.map(section => consoleTile(slots, {
      panel: 'uui', id: section.key, title: section.label, Icon: section.Icon,
      pages: section.pages.map(page => ({ id: page.key, label: page.label, Icon: page.Icon, children: page.Console ? <page.Console /> : <p>{page.body}</p> })),
    })),
  ]
  const bands = {
    settings: (
        <div className="uUISection">
          {SECTIONS.filter(s => s.settings).map(s => <section key={s.key} className="uUIPage" aria-label={`${s.label} settings`}><h2>{s.label}</h2>{s.settings!()}</section>)}
        </div>
    ),
    help: (
        <HelpTile
          target={HELP_TARGETS.user}
          fallback={(
            <div className="uUISection">
              {SECTIONS.map(s => <section key={s.key} className="uUIPage" aria-label={`${s.label} help`}><h2>{s.label}</h2><p>{s.help}</p></section>)}
            </div>
          )}
        />
    ),
  }
  const bandBtn = (id: 'settings' | 'help', label: string, icon: ReactNode) => (
    <button type="button" className={`uUIBandBtn${band === id ? ' uUIBandBtn--on' : ''}`} aria-label={label} title={label} aria-expanded={band === id} onClick={() => setBand(band === id ? null : id)}>{icon}</button>
  )
  return (
    <section className="uUIPanel" aria-label="User panel">
      <div className="uUIContent uUIContent--tiles">
        <div className="uUIConsoleTitleRow">
          <h1 className="uUIConsoleTitle">User</h1>
          <span ref={setRail} className="gtRailSlot" />
          <span className="uUIBandBtns" onKeyDown={fold}>{bandBtn('help', 'Help', <HelpIcon size={18} />)}{bandBtn('settings', 'Settings', <GearIcon size={18} />)}</span>
        </div>
        <SideSplit className="uUISplit" side={band && (
          <SideColumn
            kind={band} label={band === 'settings' ? 'User settings' : 'User help'} title={band === 'settings' ? 'Settings' : 'Help'} onClose={() => setBand(null)}
            className="uUISideCol" bodyClassName="uUISideBody"
          >
            {bands[band]}
          </SideColumn>
        )}>
          <TileArea gridId="uui" label="User panel consoles" bar barHost={rail} tiles={tiles} />
        </SideSplit>
      </div>
    </section>
  )
}

export default UUI
