import { isProjectId, requestOpenProject } from './assets/Interfaces/writer/openProjectRequest'
import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import './App.scss'
import WUI from './assets/Interfaces/WUI'
import VUI from './assets/Interfaces/VUI'
import Header from './Header'
import Sidebar, { AuiResize } from './Sidebar'
import ShellBand from './ShellBand'
import HuiMini from './HuiMini'
import AuiMini from './AuiMini'
import { auiSizeOf, auiWidth, snapAui, stepAui, type AuiSize } from './lib/auiSize'
import type { MainInterface, HuiPanel } from './interfaceShellTypes'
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

const SIDEBAR_PANEL_W = 400
// The band under the header, shown while a side interface's mini form is in it.
const BAND_H = 40
// What a size is called, for the resize handle (aria-valuetext).
const AUI_SIZE_LABEL = (s: AuiSize) => s.mode === 'medium' ? `Medium, ${s.columns} columns` : s.mode === 'mini' ? 'Mini' : s.mode === 'small' ? 'Small' : 'Max'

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

function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const activeMain = mainOf(location.pathname)
  // The local account (UUI U1): the pages its plan opens (one it does not open is hidden, and its address goes to the first that is), its roles
  // and the header card. Until it is read, everything is open.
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
  const handedness = ui.handedness
  const theme = useThemeEngine()
  const isAdmin = theme.effectiveRole === 'admin'
  // HUI is on (its mini form in the band) and, on top of that, its panel open (huiExpanded); AUI is on or off.
  const [huiOn, setHuiOn] = useState<boolean>(false)
  const [huiExpanded, setHuiExpanded] = useState<boolean>(false)
  const [auiOpen, setAuiOpen] = useState<boolean>(false)
  // AUI's size (lib/auiSize.ts: mini, small, medium, max), set by dragging its edge (Sidebar.tsx's AuiResize) and remembered;
  // before AUI had modes its width was kept as `scriblr.admin.width`, which the first read takes over.
  const [storedAuiSize, setAuiSize] = useStoredState<AuiSize | null>('scriblr.admin.size', null)
  const [oldAuiWidth] = useStoredState<number | null>('scriblr.admin.width', null)
  const auiSize = auiSizeOf(storedAuiSize, oldAuiWidth)
  const windowWidth = useWindowWidth()
  const [huiPanel, setHuiPanel] = useState<HuiPanel>('queue')
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false)
  const helper = useHelperChats()

  // The notifications (UUI U4): read as the app starts and every minute (the backend works out the feedback ones as they are read). A notice
  // opens its page: one of the main pages, or the Helper or Admin interface, closing the account drawer it was opened from.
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
        setShowVUI(false)
      } else if (page === 'helper') {
        if (!helperOpen) return
        setHuiOn(true)
      } else if (page === 'admin') {
        if (!isAdmin) return
        setAuiOpen(true)
      } else return
      setDrawerOpen(false)
    }
    window.addEventListener('scriblr:open-notice', onOpen)
    return () => window.removeEventListener('scriblr:open-notice', onOpen)
  }, [pages, navigate, helperOpen, isAdmin])

  // Re-clicking whatever's already open folds HUI's panel instead of
  // re-selecting it -- applies uniformly to Settings/Queue and every
  // individual chat head, so no separate expand/collapse button is needed.
  function handleActivateChats(chatId: string) {
    if (huiExpanded && helper.selectedChatId === chatId) {
      setHuiExpanded(false)
      return
    }
    setHuiExpanded(true)
    // Reset to Queue so backing out of the chat later lands on the
    // default panel rather than resuming a stale Settings view.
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
    // Settings/Queue replace the chat view, so close whatever's open
    // -- otherwise the selected-chat view would keep taking priority over them.
    helper.selectChat(null)
  }

  // Always creates a fresh conversation (not a toggle -- there's no
  // persistent "New Chat is selected" state to compare against).
  function handleCreateChat() {
    helper.createConversation()
    setHuiExpanded(true)
    setHuiPanel('queue')
  }

  // The header's HUI toggle: on shows its mini form in the band (its panel stays folded until a console is chosen there);
  // off takes HUI away, panel and all.
  function handleToggleHui() {
    if (huiOn) setHuiExpanded(false)
    setHuiOn(!huiOn)
  }

  // AUI has no panel-selection dimension to track like HUI does -- just a
  // direct open/closed flip, independent of HUI (both can be open
  // at once; Mainscreen just narrows further).
  function handleToggleAui() {
    setAuiOpen(open => !open)
  }


  // The queue button's meter, from the real queues (support/supportStores.ts useQueueMeter): the chats the staff member is in and
  // the ones waiting in the queues that are on for them, each split into escalated and first-tier chats.
  const meter = useQueueMeter()
  const activeAdminCount = meter.activeEscalated
  const activeStandardCount = meter.activeFirst
  const pendingAdminCount = meter.waitingEscalated
  const pendingStandardCount = meter.waitingFirst

  // Re-clicking the already-active page's header icon reveals VUI (the
  // Visitor UI: the Base layer, normally fully covered by Mainscreen's opaque background)
  // instead of re-selecting it -- same toggle convention as the sidebar.
  // Clicking a different icon always switches page and hides VUI again.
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

  // The sidebar, below the header and the band, has up to two columns: AUI's panel (outermost) and HUI's own panel
  // (innermost, Mainscreen edge); their console buttons are in the band. AUI's width follows its mode in the room HUI's panel
  // leaves: mini is no panel, max all of it (an admin takeover: Mainscreen's own width collapses to 0 via --sidebar-w below).
  // HUI is open to a person with helper time (the account's roles): without it, it stays off.
  const huiShown = huiOn && helperOpen
  const huiPanelOpen = huiShown && huiExpanded
  const huiPx = huiPanelOpen ? SIDEBAR_PANEL_W : 0
  const auiRoom = Math.max(0, windowWidth - huiPx)
  const auiOn = auiOpen && isAdmin
  const auiPx = auiOn ? auiWidth(auiSize, auiRoom) : 0
  const huiWidthExpr = `${huiPx}px`
  const auiWidthExpr = `${auiPx}px`
  const sidebarWidthExpr = `calc(${auiWidthExpr} + ${huiWidthExpr})`
  const bandOpen = huiShown || auiOn

  const shellVars = {
    '--sidebar-w': sidebarWidthExpr,
    '--hui-w': huiWidthExpr,
    '--aui-w': auiWidthExpr,
    '--band-h': bandOpen ? `${BAND_H}px` : '0px',
  } as React.CSSProperties

  return (
    <div className={`uiShell hand-${handedness}`} style={shellVars}>
      <Header
        active={activeMain}
        onSelect={handleSelectMain}
        vuiOpen={showVUI}
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen(v => !v)}
        currentUser={currentUser}
        pages={pages}
        helperOpen={helperOpen}
        isAdmin={isAdmin}
        auiOn={auiOpen && isAdmin}
        onToggleAui={handleToggleAui}
        huiOn={huiShown}
        onToggleHui={handleToggleHui}
        waitingChats={pendingAdminCount + pendingStandardCount}
      />

      {bandOpen && (
        <ShellBand>
          {auiOn && <AuiMini />}
          {huiShown && (
            <HuiMini
              conversations={helper.conversations}
              selectedChatId={helper.selectedChatId}
              onActivateChats={handleActivateChats}
              onCreateChat={handleCreateChat}
              panel={huiPanel}
              onSelectPanel={handleSelectHuiPanel}
              expanded={huiPanelOpen}
              activeAdminCount={activeAdminCount}
              activeStandardCount={activeStandardCount}
              pendingAdminCount={pendingAdminCount}
              pendingStandardCount={pendingStandardCount}
            />
          )}
        </ShellBand>
      )}

      <Suspense fallback={null}>{renderMainscreen()}</Suspense>

      <Sidebar
        side={handedness}
        helper={helper}
        panel={huiPanel}
        auiMode={auiSize.mode}
        isAdmin={isAdmin}
      />
      {auiOn && (
        <AuiResize
          side={handedness} width={auiPx} label={AUI_SIZE_LABEL(auiSize)}
          onWidthChange={raw => setAuiSize(snapAui(raw, auiRoom))}
          onStep={by => setAuiSize(stepAui(auiSize, by, auiRoom))}
          onReset={() => setAuiSize({ mode: 'small', columns: 1 })}
        />
      )}

      <div className="base">
        <VUI />
      </div>
    </div>
  )
}

export default App
