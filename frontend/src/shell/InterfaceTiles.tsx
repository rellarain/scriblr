import { useCallback, useState, type ComponentType, type ReactNode } from 'react'
import { BookFaceIcon, GlobeIcon, GraduationCapIcon, PencilIcon, type IconProps } from '../assets/icons'
import TileArea, { type AreaTile } from '../components/tiles/TileArea'
import type { SplitNode } from '../components/tiles/splitTree'
import type { MainInterface } from '../interfaceShellTypes'
import LearningMini from './minis/LearningMini'
import { MiniSummary } from './minis/miniSlot'
import ReaderMini from './minis/ReaderMini'
import WelcomeMini from './minis/WelcomeMini'
import WriterMini from './minis/WriterMini'

// An interface in the centre: the Welcome (VUI) or a main one.
export type InterfaceId = 'welcome' | MainInterface

export const INTERFACES: ReadonlyArray<{ id: InterfaceId; title: string; Icon: ComponentType<IconProps> }> = [
  { id: 'reader', title: 'Reader', Icon: BookFaceIcon },
  { id: 'welcome', title: 'Welcome', Icon: GlobeIcon },
  { id: 'learning', title: 'Learning', Icon: GraduationCapIcon },
  { id: 'writer', title: 'Writer', Icon: PencilIcon },
]

// Where the interfaces sit until the user moves one: the 12/6 drawing's, the Reader on the left, the Welcome over Learning in the middle (a
// little wider than the others), the Writer on the right.
export const INTERFACES_TREE: SplitNode = {
  dir: 'row', ratio: 0.3, a: { id: 'reader' },
  b: { dir: 'row', ratio: 0.574, a: { dir: 'col', ratio: 0.36, a: { id: 'welcome' }, b: { id: 'learning' } }, b: { id: 'writer' } },
}

// The interfaces' layout, kept per user with the other tile layouts (`scriblr.tiles.shell.interfaces`).
export const INTERFACES_GRID = 'shell.interfaces'

// All Interfaces (the shell round, SH2; tiles since the shell's round 2, SR6: shell-v1.md): every interface the account's plan opens (one it does not
// open is hidden), each a tile as a console's are, filling the height under the header. The centre never scrolls: each interface scrolls inside
// its tile. A tile is dragged by its title bar beside, over or under another and resized by the dividers, the layout kept per user; its title
// bar has its name, its line about itself (the mini's summary) and Maximize.
function InterfaceTiles({ pages, onMaximize, onOpenProject }: {
  pages: readonly MainInterface[]
  onMaximize: (id: InterfaceId) => void
  onOpenProject: (projectId: string) => void
}) {
  // Each mini's line about itself, for its title bar.
  const [summaries, setSummaries] = useState<Partial<Record<string, string>>>({})
  const report = useCallback((id: string, summary: string | undefined) => setSummaries(prev => (prev[id] === summary ? prev : { ...prev, [id]: summary })), [])
  const minis: Record<InterfaceId, ReactNode> = {
    reader: <ReaderMini onExpand={() => onMaximize('reader')} />,
    welcome: <WelcomeMini />,
    learning: <LearningMini onExpand={() => onMaximize('learning')} />,
    writer: <WriterMini onOpenProject={onOpenProject} />,
  }
  const tiles: AreaTile[] = INTERFACES.filter(i => i.id === 'welcome' || pages.includes(i.id)).map(i => ({
    id: i.id,
    title: i.title,
    Icon: i.Icon,
    maximizable: true,
    className: `shellIface shellIface--${i.id}`,
    bodyClassName: 'shellIfaceBody',
    titleExtras: summaries[i.id] ? <span className="shellIfaceSummary">{summaries[i.id]}</span> : undefined,
    children: minis[i.id],
  }))
  return (
    <main className="shellHome" aria-label="All Interfaces">
      <MiniSummary.Provider value={report}>
        <TileArea
          gridId={INTERFACES_GRID} label="Interfaces" tiles={tiles} defaultTree={INTERFACES_TREE} iconSize={16} gutter={8}
          maximized={null} onMaximizedChange={id => { if (id) onMaximize(id as InterfaceId) }}
        />
      </MiniSummary.Provider>
    </main>
  )
}

export default InterfaceTiles
