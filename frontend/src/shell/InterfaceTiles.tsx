import { Suspense, useCallback, useMemo, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ExpandIcon } from '../assets/icons'
import { useStoredState } from '../assets/Interfaces/writer/storage'
import TileArea, { type AreaTile } from '../components/tiles/TileArea'
import type { SplitNode } from '../components/tiles/splitTree'
import type { MainInterface } from '../interfaceShellTypes'
import { InterfaceCloseContext } from './interfaceClose'
import { shownInterfaces, type InterfaceId } from './interfaces'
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

// The centre (the shell round, SH2; tiles since the shell's round 2, SR6; one at a time since 2026-12-20, the user's word: shell-v1.md).
// - Nothing open (All Interfaces, `/`): every interface the account's plan opens (one it does not open is hidden) is a tile as a console's are, its
//   preview (the mini) under a title bar with its line about itself, dragged beside, over or under another and resized by the dividers, the
//   layout kept per user. Its title bar's Open (or a press on the preview's own way in) opens it.
// - One open: that interface alone fills the centre at its address (`/write`, `/read`, `/learn`, `/welcome`; a link to one opens it so), with no
//   title bar of the shell's. It closes from its own close button (interfaceClose.tsx), back to All Interfaces. The Reader keeps the page it was on.
function InterfaceTiles({ pages, full, onOpenProject }: {
  pages: readonly MainInterface[]
  // Each interface whole (the Reader and Learning load when first shown).
  full: Record<InterfaceId, ReactNode>
  onOpenProject: (projectId: string) => void
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const view = viewOf(location.pathname)
  const shown = shownInterfaces(pages)
  const opened = view === 'home' ? null : shown.find(i => i.id === view) ?? null

  // The Reader's pages are addresses (RUI.tsx): the page it was on when it closed is where it opens again (kept per user).
  const [readerPath, setReaderPath] = useStoredState<string>('scriblr.shell.reader.path', MAIN_PATH.reader)
  const open = (id: InterfaceId) => navigate(id === 'reader' && under(readerPath, MAIN_PATH.reader) ? readerPath : VIEW_PATH[id])
  const close = useCallback(() => {
    if (view === 'reader' && under(location.pathname, MAIN_PATH.reader)) setReaderPath(location.pathname)
    navigate('/')
  }, [view, location.pathname, setReaderPath, navigate])
  const closing = useMemo(() => (opened ? { title: opened.title, close } : null), [opened, close])

  // Each mini's line about itself, for its title bar.
  const [summaries, setSummaries] = useState<Partial<Record<string, string>>>({})
  const report = useCallback((id: string, summary: string | undefined) => setSummaries(prev => (prev[id] === summary ? prev : { ...prev, [id]: summary })), [])

  if (opened) {
    return (
      <main className={`shellHome shellOne shellOne--${opened.id}`} aria-label={opened.title}>
        <InterfaceCloseContext.Provider value={closing}>
          <Suspense fallback={null}>{full[opened.id]}</Suspense>
        </InterfaceCloseContext.Provider>
      </main>
    )
  }

  const minis: Record<InterfaceId, ReactNode> = {
    reader: <ReaderMini onExpand={() => open('reader')} />,
    welcome: <WelcomeMini />,
    learning: <LearningMini onExpand={() => open('learning')} />,
    writer: <WriterMini onOpenProject={onOpenProject} />,
  }
  const tiles: AreaTile[] = shown.map(({ id, title, Icon }) => ({
    id,
    title,
    Icon,
    className: `shellIface shellIface--${id}`,
    bodyClassName: 'shellIfaceBody',
    titleExtras: (
      <>
        <span className="shellIfaceSummary">{summaries[id] ?? ''}</span>
        <button type="button" className="gtTitleBtn" aria-label={`Open ${title}`} title={`Open ${title}`} onClick={() => open(id)}><ExpandIcon size={16} /></button>
      </>
    ),
    children: minis[id],
  }))
  return (
    <main className="shellHome" aria-label="All Interfaces">
      <MiniSummary.Provider value={report}>
        <TileArea
          gridId={INTERFACES_GRID} label="Interfaces" tiles={tiles} defaultTree={INTERFACES_TREE} iconSize={16} gutter={8}
        />
      </MiniSummary.Provider>
    </main>
  )
}

export default InterfaceTiles
