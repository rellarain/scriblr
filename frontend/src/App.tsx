import { isProjectId, requestOpenProject } from './assets/Interfaces/writer/openProjectRequest'
import { Suspense, lazy, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import './App.scss'
import './shell/shell.scss'
import WUI from './assets/Interfaces/WUI'
import VUI from './assets/Interfaces/VUI'
import AUI, { AUI_CONSOLE_IDS, AUI_RAIL_IDS } from './assets/Interfaces/AUI'
import { useRailSetup } from './assets/Interfaces/admin/railSetup'
import HUI from './assets/Interfaces/HUI'
import ShellBar from './shell/ShellBar'
import { useSitting } from './shell/sittingStore'
import { SCHEDULE_EXERCISE, SCHEDULE_SHOW } from './schedule/global/openRequest'
import ShellDrawer, { type DrawerKind } from './shell/ShellDrawer'
import InterfaceTiles from './shell/InterfaceTiles'
import { MAIN_PATH, redirectOf, viewOf } from './shell/routes'
import HuiRail from './shell/HuiRail'
import AuiRail from './shell/AuiRail'
import PanelResize from './shell/PanelResize'
import { railsBySide, RAIL_W, type SideInterface } from './shell/sides'
import { usePanelHead } from './shell/PanelHead'
import { AUI_DEFAULT, PANEL_SMALL, atLeastSmall, consoleRoom, oneTileEach, panelSizeOf, panelWidth, sizeLabel, snapPanel, stepPanel, type PanelSize } from './lib/panelSize'
import { usePanelConsoles } from './shell/panelConsoles'
import { HUI_CONSOLE_IDS, type Handedness, type HuiConsole } from './interfaceShellTypes'
import { useHelperChats } from './assets/Interfaces/helper/useHelperChats'
import { useQueueMeter } from './support/supportStores'
import { useStoredState } from './assets/Interfaces/writer/storage'
import { CURRENT_USER } from './userSeed'
import type { CurrentUser } from './userTypes'
import { loadAccount, openPages, opensHelper, useAccount } from './account/accountStore'
import { loadNotifications } from './notifications/notificationStore'
import type { NoticeOpen } from './notifications/notices'
import { useSettings } from './settings/settingsStore'
import { useThemeEngine } from './theme/useTheme'

// The Reader (RUI) and Learning (LUI) are loaded when first opened: the Writer (WUI), the page the app starts on, does not carry them.
const RUI = lazy(() => import('./assets/Interfaces/RUI'))
const LUI = lazy(() => import('./assets/Interfaces/LUI'))

// The window's width, kept up to date (AUI's sizes are in the room the screen leaves).
function useWindowWidth(): number {
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1280 : window.innerWidth))
  useEffect(() => {
    const on = () => setWidth(window.innerWidth)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return width
}

// The app's frame (the shell round, 2026-12-06: shell-v1.md): the UUI bar across the top (the account card, the Clock and the Schedule strip),
// and under it HUI's and AUI's rails, each on the side the user picks with its panel beside it toward the page, and the centre between them:
// every interface a tile (WUI, RUI, LUI and the Welcome, VUI: minimized on All Interfaces, `/`; open whole in its tile; or maximized at its
// address, the shell's round 2, SR6 and SR7). The drawer
// under the bar (UUI, or the Schedule) slides over the centre.
function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const view = viewOf(location.pathname)
  // The local account (UUI U1): the pages its plan opens (one it does not open is hidden, and its address goes to the first that is), its roles
  // and the bar's card. Until it is read, everything is open.
  const { account } = useAccount()
  useEffect(() => { void loadAccount() }, [])
  const pages = useMemo(() => openPages(account), [account])
  const pageOpen = view === 'home' || view === 'welcome' || pages.includes(view)
  useEffect(() => {
    const to = redirectOf(location.pathname, pages)
    if (to) navigate(to, { replace: true })
  }, [location.pathname, navigate, pages])
  const helperOpen = opensHelper(account)
  const currentUser: CurrentUser = account
    ? { displayName: account.displayName || account.name, orgId: account.orgId, role: account.roles.includes('admin') ? 'admin' : 'user', photoUrl: account.picture ?? undefined }
    : CURRENT_USER
  const { ui } = useSettings()
  const theme = useThemeEngine()
  const isAdmin = theme.effectiveRole === 'admin'
  // The panels' sizes (lib/panelSize.ts: small, medium, max, in 300px columns), each set by dragging its inner edge and remembered (HUI's
  // starts small; before AUI had modes its width was kept as `scriblr.admin.width`, which the first read takes over). A panel shows while any
  // of its consoles is open (they open from its rail, one to a column: shell/panelConsoles.ts).
  const [storedHuiSize, setHuiSize] = useStoredState<PanelSize | null>('scriblr.helper.size', null)
  const huiSize = atLeastSmall(panelSizeOf(storedHuiSize, undefined, PANEL_SMALL))
  const [storedAuiSize, setAuiSize] = useStoredState<PanelSize | null>('scriblr.admin.size', null)
  const [oldAuiWidth] = useStoredState<number | null>('scriblr.admin.width', null)
  const auiSize = atLeastSmall(panelSizeOf(storedAuiSize, oldAuiWidth, AUI_DEFAULT))
  const [auiRail, setAuiRail] = useState<HTMLElement | null>(null)
  const windowWidth = useWindowWidth()
  // The room the panels share: the screen less the rails. HUI's panel takes its size in it, AUI's in what HUI's leaves; the centre narrows,
  // and is covered when the panels take all of it.
  const panelRoom = Math.max(0, windowWidth - (helperOpen ? RAIL_W : 0) - (isAdmin ? RAIL_W : 0))
  const huiTarget = panelWidth(huiSize, panelRoom)
  const hui = usePanelConsoles('hui', HUI_CONSOLE_IDS, consoleRoom(huiTarget))
  const helper = useHelperChats()
  // The chat console shows the chat whose head was pressed (none: it stays closed).
  const huiShown = hui.open.filter(id => id !== 'chat' || helper.selectedChatId != null) as HuiConsole[]
  // The panel's header (SR5): opened alone from the rail's mark, it holds the panel open with no console.
  const huiHead = usePanelHead('hui')
  const huiPx = helperOpen && (huiShown.length > 0 || huiHead.state.open) ? huiTarget : 0
  const auiRoom = Math.max(0, panelRoom - huiPx)
  const auiTarget = panelWidth(auiSize, auiRoom)
  const auiAll = usePanelConsoles('aui', AUI_CONSOLE_IDS, consoleRoom(auiTarget))
  // A console the admin hid from the rail (AUI's Settings) is not open.
  const [auiSetup] = useRailSetup(AUI_RAIL_IDS)
  const aui = { ...auiAll, open: auiAll.open.filter(id => !auiSetup.hidden.includes(id)) }
  const auiHead = usePanelHead('aui')
  const auiPx = isAdmin && (aui.open.length > 0 || auiHead.state.open) ? auiTarget : 0
  // The drawer under the UUI bar: UUI (the account card) or the Schedule (the Clock), one at a time.
  const [drawer, setDrawer] = useState<DrawerKind | null>(null)
  // A sitting in the Writer (the desk: shell/sittingStore.ts): the bar and the rails step back to a thin edge.
  const sitting = useSitting()
  const toggleDrawer = (kind: DrawerKind) => setDrawer(open => (open === kind ? null : kind))
  // The Schedule asked for from an interface (the desk's Project tab), and a writing exercise started in it: the drawer closes and the Writer takes it.
  useEffect(() => {
    const show = () => setDrawer('schedule')
    const exercise = () => { setDrawer(null); navigate(MAIN_PATH.writer) }
    window.addEventListener(SCHEDULE_SHOW, show)
    window.addEventListener(SCHEDULE_EXERCISE, exercise)
    return () => { window.removeEventListener(SCHEDULE_SHOW, show); window.removeEventListener(SCHEDULE_EXERCISE, exercise) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // What the notice handler below opens a panel with (set is stable enough: it reads the saved list when called).
  const huiOpenCount = huiShown.length
  const auiOpenCount = aui.open.length
  const setHuiOpen = hui.set
  const setAuiOpen = aui.set

  // The notifications (UUI U4): read as the app starts and every minute (the backend works out the feedback ones as they are read). A notice
  // opens its page: one of the main pages, or HUI's or AUI's panel, closing the drawer it was opened from.
  useEffect(() => {
    void loadNotifications()
    const poll = setInterval(() => { void loadNotifications() }, 60_000)
    return () => clearInterval(poll)
  }, [])
  useEffect(() => {
    const onOpen = (e: Event) => {
      const { page, target } = (e as CustomEvent<NoticeOpen>).detail
      if (page === 'writer' || page === 'reader' || page === 'learning') {
        if (!pages.includes(page)) return
        // a project to open in the Writer (a course project, a project from Portfolio)
        if (page === 'writer' && isProjectId(target ?? '')) requestOpenProject(target)
        navigate(MAIN_PATH[page])
      } else if (page === 'helper') {
        if (!helperOpen) return
        if (huiOpenCount === 0) setHuiOpen('queue', true)
      } else if (page === 'admin') {
        if (!isAdmin) return
        if (auiOpenCount === 0) setAuiOpen('inbox', true)
      } else return
      setDrawer(null)
    }
    window.addEventListener('scriblr:open-notice', onOpen)
    return () => window.removeEventListener('scriblr:open-notice', onOpen)
  }, [pages, navigate, helperOpen, isAdmin, huiOpenCount, auiOpenCount, setHuiOpen, setAuiOpen])

  // A chat head opens its chat in the chat console; pressing the open chat's head again closes the console (the chat stays in the rail).
  function handleActivateChats(chatId: string) {
    if (huiShown.includes('chat') && helper.selectedChatId === chatId) { hui.set('chat', false); return }
    helper.selectChat(chatId)
    hui.set('chat', true)
  }

  // New chat takes the next chat for the staff member and opens it; with none waiting, the Queue opens.
  function handleCreateChat() {
    const next = helper.createConversation()
    hui.set(next ? 'chat' : 'queue', true)
  }

  // The queue meter, from the real queues (support/supportStores.ts useQueueMeter): the chats the staff member is in and the ones waiting in
  // the queues that are on for them, each split into escalated and first-tier chats.
  const meter = useQueueMeter()

  // A project on the Writer's minimized tile opens the Writer on it, maximized.
  function openProject(projectId: string) {
    requestOpenProject(projectId)
    navigate(MAIN_PATH.writer)
  }

  function renderCentre() {
    if (!pageOpen) return null
    // Every interface a tile (the shell's round 2, SR6 and SR7): minimized, open here, or maximized at its address.
    return <InterfaceTiles pages={pages} full={{ welcome: <VUI />, reader: <RUI />, learning: <LUI />, writer: <WUI /> }} onOpenProject={openProject} />
  }

  // The rails: HUI's to a person with helper time (the account's roles), AUI's to an admin, each on the side the user picked (UUI › Account ›
  // Settings), with its panel at its size while a console is open, and the handle on its inner edge.
  const shown: Record<SideInterface, boolean> = { hui: helperOpen, aui: isAdmin }
  const sides = railsBySide(shown, { hui: ui.huiSide, aui: ui.auiSide })

  // A side interface: its rail on the outer side, its panel toward the page (a row on the left, reversed on the right), all in the interface's
  // own colour (shell.scss .shellScope: HUI accent 2, AUI accent 1).
  function unit(id: SideInterface, side: Handedness) {
    if (id === 'hui') {
      return (
        <div key="hui" className={`shellUnit shellUnit--${side} shellScope shellScope--a2`}>
          <HuiRail
            conversations={helper.conversations}
            selectedChatId={helper.selectedChatId}
            onActivateChats={handleActivateChats}
            onCreateChat={handleCreateChat}
            open={huiShown}
            onToggle={id => hui.toggle(id)}
            activeAdminCount={meter.activeEscalated}
            activeStandardCount={meter.activeFirst}
            pendingAdminCount={meter.waitingEscalated}
            pendingStandardCount={meter.waitingFirst}
            headOpen={huiHead.state.open} onHead={() => huiHead.set({ ...huiHead.state, open: !huiHead.state.open })}
          />
          <div className="shellPanel" style={{ width: huiPx, '--hui-w': `${huiPx}px`, '--hui-full': `${huiTarget}px` } as CSSProperties}>
            <HUI side={side} helper={helper} open={huiShown} onClose={id => hui.set(id, false)} head={huiHead} />
          </div>
          {huiPx > 0 && (
            <PanelResize
              name="Helper" side={side} width={huiPx} label={sizeLabel(huiSize)}
              onWidthChange={raw => setHuiSize(atLeastSmall(snapPanel(raw, panelRoom)))}
              onStep={by => setHuiSize(atLeastSmall(stepPanel(huiSize, by, panelRoom)))}
              onReset={() => setHuiSize(PANEL_SMALL)}
            />
          )}
        </div>
      )
    }
    return (
      <div key="aui" className={`shellUnit shellUnit--${side} shellScope shellScope--a1`}>
        <AuiRail onHost={setAuiRail} headOpen={auiHead.state.open} onHead={() => auiHead.set({ ...auiHead.state, open: !auiHead.state.open })} />
        <div className="shellPanel" style={{ width: auiPx, '--aui-w': `${auiPx}px` } as CSSProperties}>
          <AUI consoles={aui} single={oneTileEach(auiTarget, aui.open.length)} barHost={auiRail} head={auiHead} />
        </div>
        {auiPx > 0 && (
          <PanelResize
            name="Admin" side={side} width={auiPx} label={sizeLabel(auiSize)}
            onWidthChange={raw => setAuiSize(atLeastSmall(snapPanel(raw, auiRoom)))}
            onStep={by => setAuiSize(atLeastSmall(stepPanel(auiSize, by, auiRoom)))}
            onReset={() => setAuiSize(PANEL_SMALL)}
          />
        )}
      </div>
    )
  }

  return (
    <div className={sitting ? 'uiShell uiShell--sitting' : 'uiShell'}>
      <ShellBar currentUser={currentUser} drawer={drawer} onDrawer={toggleDrawer} />
      <div className="shellBody">
        {sides.left.map(id => unit(id, 'left'))}
        <div className="shellCentre">
          <Suspense fallback={null}>{renderCentre()}</Suspense>
          <ShellDrawer open={drawer} />
        </div>
        {[...sides.right].reverse().map(id => unit(id, 'right'))}
      </div>
    </div>
  )
}

export default App
