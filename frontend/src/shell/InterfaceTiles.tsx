import { Suspense, useCallback, useMemo, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { MinimizeIcon, OpenHereIcon } from '../assets/icons'
import { ReaderNavContext, type ReaderNav } from '../assets/Interfaces/reader/readerNav'
import { useStoredState } from '../assets/Interfaces/writer/storage'
import TileArea, { type AreaTile } from '../components/tiles/TileArea'
import type { SplitNode } from '../components/tiles/splitTree'
import type { MainInterface } from '../interfaceShellTypes'
import { shownInterfaces, useOpenInterfaces, type InterfaceId } from './interfaces'
import LearningMini from './minis/LearningMini'
import { MiniSummary } from './minis/miniSlot'
import ReaderMini from './minis/ReaderMini'
import WelcomeMini from './minis/WelcomeMini'
import WriterMini from './minis/WriterMini'
import { MAIN_PATH, VIEW_PATH, viewOf } from './routes'

// Where the interfaces sit until the user moves one: the 12/6 drawing's, the Reader on the left, the Welcome over Learning in the middle (a
// little wider than the others), the Writer on the right.
export const INTERFACES_TREE: SplitNode = {
  dir: 'row', ratio: 0.3, a: { id: 'reader' },
  b: { dir: 'row', ratio: 0.574, a: { dir: 'col', ratio: 0.36, a: { id: 'welcome' }, b: { id: 'learning' } }, b: { id: 'writer' } },
}

// The interfaces' layout, kept per user with the other tile layouts (`scriblr.tiles.shell.interfaces`).
export const INTERFACES_GRID = 'shell.interfaces'

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`)

// The centre (the shell round, SH2; tiles since the shell's round 2, SR6 and SR7: shell-v1.md): every interface the account's plan opens (one it
// does not open is hidden), each a tile as a console's are, filling the height under the header. The centre never scrolls: each interface scrolls
// inside its tile. A tile is dragged by its title bar beside, over or under another and resized by the dividers, the layout kept per user.
// Each interface has three states, window-style buttons in its title bar:
// - minimized (All Interfaces, `/`): its preview (the mini), its line about itself in the title bar; Open here, Maximize;
// - open here: the whole interface in its tile, beside the others (several at once, kept per user); Minimize, Maximize;
// - maximized: the centre to itself, at its address (`/write`, `/read`, `/learn`, `/welcome`; a link to one opens it so); Minimize, Restore.
// The others stay mounted out of sight while one is maximized, so an interface open here is as it was when the layout comes back.
function InterfaceTiles({ pages, full, onOpenProject }: {
  pages: readonly MainInterface[]
  // Each interface whole (the Reader and Learning load when first shown).
  full: Record<InterfaceId, ReactNode>
  onOpenProject: (projectId: string) => void
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const view = viewOf(location.pathname)
  const maximized: InterfaceId | null = view === 'home' ? null : view
  const [open, setOpen] = useOpenInterfaces()
  const setOpenOne = (id: InterfaceId, on: boolean) => setOpen(prev => (on ? [...prev.filter(x => x !== id), id] : prev.filter(x => x !== id)))

  // The Reader's pages are addresses (RUI.tsx): open in its tile it keeps its own (kept per user), so working in it never maximizes it.
  const [readerPath, setReaderPath] = useStoredState<string>('scriblr.shell.reader.path', MAIN_PATH.reader)
  const readerNav = useMemo<ReaderNav>(() => ({ pathname: readerPath, navigate: to => setReaderPath(to) }), [readerPath, setReaderPath])

  // Maximize goes to the interface's address (the Reader, open in its tile, to the page it is on); Restore back to All Interfaces (the Reader
  // keeping the page it was on).
  function maximize(id: InterfaceId | null) {
    if (id === null) {
      if (maximized === 'reader' && under(location.pathname, MAIN_PATH.reader)) setReaderPath(location.pathname)
      navigate('/')
    } else {
      navigate(id === 'reader' && open.includes('reader') && under(readerPath, MAIN_PATH.reader) ? readerPath : VIEW_PATH[id])
    }
  }
  function minimize(id: InterfaceId) {
    setOpenOne(id, false)
    if (maximized === id) maximize(null)
  }

  // Each mini's line about itself, for its title bar.
  const [summaries, setSummaries] = useState<Partial<Record<string, string>>>({})
  const report = useCallback((id: string, summary: string | undefined) => setSummaries(prev => (prev[id] === summary ? prev : { ...prev, [id]: summary })), [])
  const minis: Record<InterfaceId, ReactNode> = {
    reader: <ReaderMini onExpand={() => maximize('reader')} />,
    welcome: <WelcomeMini />,
    learning: <LearningMini onExpand={() => maximize('learning')} />,
    writer: <WriterMini onOpenProject={onOpenProject} />,
  }

  const tiles: AreaTile[] = shownInterfaces(pages).map(({ id, title, Icon }) => {
    const whole = maximized === id || open.includes(id)
    let body: ReactNode = minis[id]
    if (whole) {
      body = <Suspense fallback={null}>{full[id]}</Suspense>
      // (always wrapped, so maximizing it does not mount it afresh: maximized, it has no address of its own)
      if (id === 'reader') body = <ReaderNavContext.Provider value={maximized === 'reader' ? null : readerNav}>{body}</ReaderNavContext.Provider>
    }
    return {
      id,
      title,
      Icon,
      maximizable: true,
      className: `shellIface shellIface--${id}${whole ? ' shellIface--whole' : ''}`,
      bodyClassName: whole ? 'shellIfaceBody shellIfaceBody--whole' : 'shellIfaceBody',
      titleExtras: (
        <>
          <span className="shellIfaceSummary">{whole ? '' : summaries[id] ?? ''}</span>
          {whole ? (
            <button type="button" className="gtTitleBtn" aria-label={`Minimize ${title}`} title="Minimize" onClick={() => minimize(id)}>
              <MinimizeIcon size={16} />
            </button>
          ) : (
            <button type="button" className="gtTitleBtn" aria-label={`Open ${title} here`} title="Open here" onClick={() => setOpenOne(id, true)}>
              <OpenHereIcon size={16} />
            </button>
          )}
        </>
      ),
      children: body,
    }
  })
  return (
    <main className="shellHome" aria-label={maximized ? `${tiles.find(t => t.id === maximized)?.title ?? ''}, maximized` : 'All Interfaces'}>
      <MiniSummary.Provider value={report}>
        <TileArea
          gridId={INTERFACES_GRID} label="Interfaces" tiles={tiles} defaultTree={INTERFACES_TREE} iconSize={16} gutter={8}
          maximized={maximized} onMaximizedChange={id => maximize(id as InterfaceId | null)} keepMounted
        />
      </MiniSummary.Provider>
    </main>
  )
}

export default InterfaceTiles
