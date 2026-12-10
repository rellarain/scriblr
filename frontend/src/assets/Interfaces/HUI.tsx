import type { Handedness, HuiConsole } from '../../interfaceShellTypes'
import { HUI_CONSOLE_IDS } from '../../interfaceShellTypes'
import type { HelperChats } from './helper/useHelperChats'
import ChatsSection from './helper/ChatsSection'
import OutboxSection from './helper/outbox/OutboxSection'
import SettingsSection from './helper/SettingsSection'
import QueueSection from './helper/QueueSection'
import { ChatBubblesIcon, OutboxIcon, QueueIcon } from '../icons'
import HelpTile from '../../components/help/HelpTile'
import { HELP_TARGETS } from '../../channels/helpTargets'
import TileArea, { type AreaTile } from '../../components/tiles/TileArea'
import type { SplitNode } from '../../components/tiles/splitTree'
import PanelHead, { consoleHelpColumn, type PanelHeadControl } from '../../shell/PanelHead'

interface HUIProps {
  side: Handedness
  helper: HelperChats
  // The consoles open, from HUI's rail (App.tsx keeps them: at most one to a column of the panel).
  open: readonly HuiConsole[]
  onClose: (id: HuiConsole) => void
  // The panel's header (its help and settings, SR5): App.tsx keeps it.
  head: PanelHeadControl
}

// What each console's Help button shows above the guides and feedback of the Helper panel (when it has no guides of its own).
const HELP: Record<HuiConsole, string> = {
  chat: 'The chat you opened from its head in the rail: what the writer asked and your replies. Its head stays in the rail while the chat is open.',
  queue: 'Queue: the chats waiting for you in the queues that are on for you, escalated ones first, and the chats you are in. The queue meter in the rail shows the same at a glance.',
  outbox: 'Outbox: the feedback writers confirmed in your chats. Complete each (what it is about, what should happen, its tone, a note for staff) and send it on to the Inbox.',
}

// What the panel header's Help shows above the guides (when there are none): the panel, and its Settings.
const PANEL_HELP = 'The Helper panel: the chats you are in and the queues on for you, the Outbox of feedback to send on. Its Settings: your queues and chats. Your helper time is in the Schedule, on the Clock in the UUI bar.'

// The consoles in a row, so those open sit side by side, one to a column.
const ROW: SplitNode = HUI_CONSOLE_IDS.slice(0, -1).reduceRight<SplitNode>(
  (rest, id, i) => ({ dir: 'row', ratio: 1 / (HUI_CONSOLE_IDS.length - i), a: { id }, b: rest }),
  { id: HUI_CONSOLE_IDS[HUI_CONSOLE_IDS.length - 1] },
)

// The Helper panel (the shell round, SH3): its consoles in 300px columns, each opened from HUI's rail (shell/HuiRail.tsx) and closed from it
// or from its own Close button; in a panel wider than one column a second console opens beside the first. Every console has a Help button.
// The chat is the one whose head was pressed. Helper time is the Clock's Schedule drawer; the Inbox is in AUI's Office (its Desk tile).
function HUI({ side, helper, open, onClose, head }: HUIProps) {
  const chatOpen = helper.selectedChatId != null
  const consoleOf = (id: HuiConsole, title: string, Icon: AreaTile['Icon'], children: AreaTile['children']): AreaTile => ({
    id, title, Icon, children, onClose: () => onClose(id),
    help: <HelpTile target={HELP_TARGETS.helper} fallback={<p className="hUIHelp">{HELP[id]}</p>} />,
  })
  const tiles: AreaTile[] = []
  if (chatOpen) tiles.push(consoleOf('chat', 'Conversation', ChatBubblesIcon, <ChatsSection helper={helper} />))
  tiles.push(consoleOf('queue', 'Queue', QueueIcon, <QueueSection />))
  tiles.push(consoleOf('outbox', 'Outbox', OutboxIcon, <OutboxSection />))
  const hidden = tiles.map(t => t.id).filter(id => !open.includes(id as HuiConsole))
  // A console's Help opens in the panel's column (PC3), while the console is open.
  const helpColumn = consoleHelpColumn(head)
  const helped = tiles.find(t => t.id === helpColumn.open && !hidden.includes(t.id))

  return (
    <section className="hUI" aria-label={`Helper panel (${side})`}>
      <div className="hUIMain hUIMain--tiles">
        <PanelHead
          name="Helper" head={head} empty={open.length === 0} settings={<SettingsSection />} consoleHelp={helped && { title: helped.title, body: helped.help }}
          help={<HelpTile target={HELP_TARGETS.helper} fallback={<p className="hUIHelp">{PANEL_HELP}</p>} />}
        >
          <TileArea
            gridId="hui.panel" label="Helper consoles" tiles={tiles} minimized={hidden} defaultTree={ROW} columns="row" helpColumn={helpColumn}
            onMinimizedChange={(id, minimized) => { if (minimized) onClose(id as HuiConsole) }}
          />
        </PanelHead>
      </div>
    </section>
  )
}

export default HUI
