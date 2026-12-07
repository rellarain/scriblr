import { isProjectId, requestOpenProject } from './assets/Interfaces/writer/openProjectRequest'
import { Suspense, lazy, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import './App.scss'
import './shell/shell.scss'
import WUI from './assets/Interfaces/WUI'
import VUI from './assets/Interfaces/VUI'
import AUI, { AUI_CONSOLE_IDS } from './assets/Interfaces/AUI'
import HUI from './assets/Interfaces/HUI'
import ShellBar from './shell/ShellBar'
import ShellDrawer, { type DrawerKind } from './shell/ShellDrawer'
import HuiRail from './shell/HuiRail'
import AuiRail from './shell/AuiRail'
import AuiResize from './shell/AuiResize'
import { railsBySide, RAIL_W, type SideInterface } from './shell/sides'
import { auiSizeOf, auiWidth, snapAui, stepAui, type AuiSize } from './lib/auiSize'
import type { Handedness, MainInterface, HuiPanel } from './interfaceShellTypes'
import { useHelperChats } from './assets/Interfaces/helper/useHelperChats'
import { useQueueMeter } from './support/supportStores'
import { useStoredState } from './assets/Interfaces/writer/storage'
import { useOneTile } from './components/tiles/consoleTiles'
import { CURRENT_USER } from './userSeed'
import type { CurrentUser } from './userTypes'
import { loadAccount, openPages, opensHelper, useAccount } from './account/accountStore'
import { loadNotifications } from './notifications/notificationStore'
import type { NoticeOpen } from './notifications/notices'
import { getKv, setKv, useSettings } from './settings/settingsStore'
import { useThemeEngine } from './theme/useTheme'

// The Reader (RUI) and Learning (LUI) are loaded when first opened: the Writer (WUI), the page the app starts on, does not carry them.
const RUI = lazy(() => import('./assets/Interfaces/RUI'))
const LUI = lazy(() => import('./assets/Interfaces/LUI'))

// HUI's panel, beside its rail.
const HUI_PANEL_W = 400
// What a size is called, for the resize handle (aria-valuetext).
const AUI_SIZE_LABEL = (s: AuiSize) => s.mode === 'medium' ? `Medium, ${s.columns} columns` : s.mode === 'max' ? 'Max' : 'Small'
// AUI's panel folds away when no console is open, so a size never goes below small (an older saved "mini" is small).
const SMALL: AuiSize = { mode: 'small', columns: 1 }
const atLeastSmall = (s: AuiSize): AuiSize => (s.mode === 'mini' ? SMALL : s)

// Opens a console of a tile area whose layout the area keeps itself (AUI's: `scriblr.tiles.aui`), as its rail button would.
function openConsole(gridId: string, id: string) {
  const key = `scriblr.tiles.${gridId}`
  const saved = getKv<{ shapes?: Record<string, string> }>(key) ?? {}
  setKv(key, { ...saved, shapes: { ...(saved.shapes ?? {}), [id]: 'mid' } })
}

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

// The page the URL names: /read is the Reader, /learn Learning, anything else (/, /write) the Writer.
const MAIN_PATH: Record<MainInterface, string> = { reader: '/read', learning: '/learn', writer: '/write' }
// Learning was Training, at /train: an old address (a bookmark) is Learning's, and is moved to its new one.
const isOldLearningPath = (pathname: string) => pathname === '/train' || pathname.startsWith('/train/')
export function mainOf(pathname: string): MainInterface {
  if (pathname === '/read' || pathname.startsWith('/read/')) return 'reader'
  if (pathname === '/learn' || pathname.startsWith('/learn/') || isOldLearningPath(pathname)) return 'learning'
  return 'writer'
}
const ALL_PAGES: MainInterface[] = ['writer', 'reader', 'learning']
// Where an address that is not a page's own goes: the bare address to the first page the plan opens (the Writer, on a plan with it), Learning's
// old one to its new one, and a page the plan does not open (UUI U1) to the first that it does.
export function redirectOf(pathname: string, pages: MainInterface[] = ALL_PAGES): string | null {
  const first = MAIN_PATH[pages[0] ?? 'learning']
  if (pathname === '/') return first
  if (isOldLearningPath(pathname)) return MAIN_PATH.learning + pathname.slice('/train'.length)
  if (!pages.includes(mainOf(pathname))) return first
  return null
}

// The app's frame (the shell round, 2026-12-06: shell-v1.md): the UUI bar across the top (the account card, the page buttons, the Clock and
// the Schedule strip), and under it HUI's and AUI's rails, each on the side the user picks with its panel beside it toward the page, and the
// page between them (WUI, RUI or LUI, over VUI, the base layer). The drawer under the bar (UUI, or the Schedule) slides over the page.
function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const activeMain = mainOf(location.pathname)
  // The local account (UUI U1): the pages its plan opens (one it does not open is hidden, and its address goes to the first that is), its roles
  // and the bar's card. Until it is read, everything is open.
  const { account } = useAccount()
  useEffect(() => { void loadAccount() }, [])
  const pages = useMemo(() => openPages(account), [account])
  const pageOpen = pages.includes(activeMain)
  useEffect(() => {
    const to = redirectOf(location.pathname, pages)
    if (to) navigate(to, { replace: true })
  }, [location.pathname, navigate, pages])
  const helperOpen = opensHelper(account)
  const currentUser: CurrentUser = account
    ? { displayName: account.displayName || account.name, orgId: account.orgId, role: account.roles.includes('admin') ? 'admin' : 'user', photoUrl: account.picture ?? undefined }
    : CURRENT_USER
  const [showVUI, setShowVUI] = useState<boolean>(false)
  const { ui } = useSettings()
  const theme = useThemeEngine()
  const isAdmin = theme.effectiveRole === 'admin'
  // HUI's panel is open beside its rail (huiExpanded) on one of its consoles.
  const [huiExpanded, setHuiExpanded] = useState<boolean>(false)
  const [huiPanel, setHuiPanel] = useState<HuiPanel>('queue')
  // AUI's size (lib/auiSize.ts: small, medium, max), set by dragging its edge and remembered; before AUI had modes its width was kept as
  // `scriblr.admin.width`, which the first read takes over. Its panel shows while any of its consoles is open (they open from its rail).
  const [storedAuiSize, setAuiSize] = useStoredState<AuiSize | null>('scriblr.admin.size', null)
  const [oldAuiWidth] = useStoredState<number | null>('scriblr.admin.width', null)
  const auiSize = atLeastSmall(auiSizeOf(storedAuiSize, oldAuiWidth))
  const auiConsoles = useOneTile('aui', AUI_CONSOLE_IDS)
  const [auiRail, setAuiRail] = useState<HTMLElement | null>(null)
  const windowWidth = useWindowWidth()
  // The drawer under the UUI bar: UUI (the account card) or the Schedule (the Clock), one at a time.
  const [drawer, setDrawer] = useState<DrawerKind | null>(null)
  const toggleDrawer = (kind: DrawerKind) => setDrawer(open => (open === kind ? null : kind))
  const helper = useHelperChats()

  // The notifications (UUI U4): read as the app starts and every minute (the backend works out the feedback ones as they are read). A notice
  // opens its page: one of the main pages, or HUI's or AUI's panel, closing the drawer it was opened from.
  useEffect(() => {
    void loadNotifications()
    const poll = setInterval(() => { void loadNotifications() }, 60_000)
    return () => clearInterval(poll)
  }, [])
  const auiOpenCount = useRef(0)
  auiOpenCount.current = auiConsoles.open.length
  useEffect(() => {
    const onOpen = (e: Event) => {
      const { page, target } = (e as CustomEvent<NoticeOpen>).detail
      if (page === 'writer' || page === 'reader' || page === 'learning') {
        if (!pages.includes(page)) return
        // a project to open in the Writer (a course project, a project from Portfolio)
        if (page === 'writer' && isProjectId(target ?? '')) requestOpenProject(target)
        navigate(MAIN_PATH[page])
        setShowVUI(false)
      } else if (page === 'helper') {
        if (!helperOpen) return
        setHuiExpanded(true)
      } else if (page === 'admin') {
        if (!isAdmin) return
        if (auiOpenCount.current === 0) openConsole('aui', 'dashboard')
      } else return
      setDrawer(null)
    }
    window.addEventListener('scriblr:open-notice', onOpen)
    return () => window.removeEventListener('scriblr:open-notice', onOpen)
  }, [pages, navigate, helperOpen, isAdmin])

  // Re-clicking whatever's already open folds HUI's panel instead of re-selecting it -- applies uniformly to Settings/Queue/Outbox and every
  // chat head, so no separate expand/collapse button is needed.
  function handleActivateChats(chatId: string) {
    if (huiExpanded && helper.selectedChatId === chatId) {
      setHuiExpanded(false)
      return
    }
    setHuiExpanded(true)
    // Reset to Queue so backing out of the chat later lands on the default panel rather than resuming a stale Settings view.
    setHuiPanel('queue')
    helper.selectChat(chatId)
  }

  function handleSelectHuiPanel(panel: HuiPanel) {
    if (huiExpanded && huiPanel === panel && helper.selectedChatId == null) {
      setHuiExpanded(false)
      return
    }
    setHuiExpanded(true)
    setHuiPanel(panel)
    // Settings/Queue/Outbox replace the chat view, so close whatever's open -- otherwise the selected chat would keep taking priority.
    helper.selectChat(null)
  }

  // Always creates a fresh conversation (not a toggle -- there's no persistent "New Chat is selected" state to compare against).
  function handleCreateChat() {
    helper.createConversation()
    setHuiExpanded(true)
    setHuiPanel('queue')
  }

  // The queue meter, from the real queues (support/supportStores.ts useQueueMeter): the chats the staff member is in and the ones waiting in
  // the queues that are on for them, each split into escalated and first-tier chats.
  const meter = useQueueMeter()

  // Re-clicking the already-active page's button reveals VUI (the Visitor UI: the base layer, normally fully covered by the page's opaque
  // background) instead of re-selecting it. Clicking a different one always switches page and hides VUI again.
  function handleSelectMain(next: MainInterface) {
    if (!pages.includes(next)) return
    if (next === activeMain) {
      setShowVUI(v => !v)
      return
    }
    navigate(MAIN_PATH[next])
    setShowVUI(false)
  }

  function renderMainscreen() {
    if (showVUI || !pageOpen) return null
    switch (activeMain) {
      case 'reader': return <RUI />
      case 'learning': return <LUI />
      case 'writer': return <WUI />
    }
  }

  // The rails: HUI's to a person with helper time (the account's roles), AUI's to an admin, each on the side the user picked (UUI › Account ›
  // Settings). HUI's panel is 400px while open; AUI's takes its size in the room the rails and HUI's panel leave.
  const shown: Record<SideInterface, boolean> = { hui: helperOpen, aui: isAdmin }
  const sides = railsBySide(shown, { hui: ui.huiSide, aui: ui.auiSide })
  const huiPx = helperOpen && huiExpanded ? HUI_PANEL_W : 0
  const auiRoom = Math.max(0, windowWidth - (helperOpen ? RAIL_W : 0) - (isAdmin ? RAIL_W : 0) - huiPx)
  const auiOn = isAdmin && auiConsoles.open.length > 0
  const auiPx = auiOn ? auiWidth(auiSize, auiRoom) : 0

  // A side interface: its rail on the outer side, its panel toward the page (a row on the left, reversed on the right).
  function unit(id: SideInterface, side: Handedness) {
    if (id === 'hui') {
      return (
        <div key="hui" className={`shellUnit shellUnit--${side}`}>
          <HuiRail
            conversations={helper.conversations}
            selectedChatId={helper.selectedChatId}
            onActivateChats={handleActivateChats}
            onCreateChat={handleCreateChat}
            panel={huiPanel}
            onSelectPanel={handleSelectHuiPanel}
            expanded={huiExpanded}
            activeAdminCount={meter.activeEscalated}
            activeStandardCount={meter.activeFirst}
            pendingAdminCount={meter.waitingEscalated}
            pendingStandardCount={meter.waitingFirst}
          />
          <div className="shellPanel" style={{ width: huiPx, '--hui-w': `${huiPx}px` } as CSSProperties}>
            <HUI side={side} helper={helper} panel={huiPanel} />
          </div>
        </div>
      )
    }
    return (
      <div key="aui" className={`shellUnit shellUnit--${side}`}>
        <AuiRail onHost={setAuiRail} />
        <div className="shellPanel" style={{ width: auiPx, '--aui-w': `${auiPx}px` } as CSSProperties}>
          <AUI mode={auiSize.mode} barHost={auiRail} />
        </div>
        {auiOn && (
          <AuiResize
            side={side} width={auiPx} label={AUI_SIZE_LABEL(auiSize)}
            onWidthChange={raw => setAuiSize(atLeastSmall(snapAui(raw, auiRoom)))}
            onStep={by => setAuiSize(atLeastSmall(stepAui(auiSize, by, auiRoom)))}
            onReset={() => setAuiSize(SMALL)}
          />
        )}
      </div>
    )
  }

  return (
    <div className="uiShell">
      <ShellBar
        active={activeMain} onSelect={handleSelectMain} vuiOpen={showVUI} pages={pages} currentUser={currentUser}
        drawer={drawer} onDrawer={toggleDrawer}
      />
      <div className="shellBody">
        {sides.left.map(id => unit(id, 'left'))}
        <div className="shellCentre">
          <Suspense fallback={null}>{renderMainscreen()}</Suspense>
          <div className="base">
            <VUI />
          </div>
          <ShellDrawer open={drawer} />
        </div>
        {[...sides.right].reverse().map(id => unit(id, 'right'))}
      </div>
    </div>
  )
}

export default App
