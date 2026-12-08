import { OutboxIcon, PlusIcon } from '../assets/icons'
import { useStaff } from '../feedback/staffStore'
import { initialsOf } from '../lib/initials'
import type { HuiConsole } from '../interfaceShellTypes'
import type { HelperConversation } from '../assets/Interfaces/helper/helperTypes'
import WorkMeters from './WorkMeters'

interface HuiRailProps {
  conversations: HelperConversation[]
  selectedChatId: string | null
  onActivateChats: (chatId: string) => void
  onCreateChat: () => void
  // The consoles open in HUI's panel (none: HUI is only this rail); a button opens its console, or closes it when it is open.
  open: readonly HuiConsole[]
  onToggle: (id: HuiConsole) => void
  // The meter (App.tsx, from the real queues): "admin" counts escalated chats (tier 2 and up), "standard" first-tier ones.
  activeAdminCount: number
  activeStandardCount: number
  pendingAdminCount: number
  pendingStandardCount: number
  // The panel's header (SR5): whether it is open alone, and the mark that opens and closes it.
  headOpen?: boolean
  onHead?: () => void
}

// The queue meter is 100px tall (SR1). Below 20 chats each gets a 5px slot, stacked up from its foot, so the meter reads as countable blocks;
// from 20 on, the segments share the whole height in proportion.
const USER_UNIT = 5
const MAX_FIXED_USERS = 20

// HUI's rail (the shell round, 2026-12-06), down one side of the screen: its mark at the top (H: the panel's header, with its help and settings,
// the shell's round 2, SR5), today's helper time (the work and break meters,
// Start a break), then the chats, New chat, the queue meter and, at the foot, the Outbox. A button opens its console in HUI's panel (beside
// the others while the panel has a column for it, SH3) and grows into it; pressing an open one closes its console, and with none open the
// panel folds back to the rail. HUI's Schedule (helper time) is the Clock's Schedule drawer.
function HuiRail({
  conversations, selectedChatId, onActivateChats, onCreateChat, open, onToggle,
  activeAdminCount, activeStandardCount, pendingAdminCount, pendingStandardCount, headOpen = false, onHead,
}: HuiRailProps) {
  const totalChatCount = activeAdminCount + activeStandardCount + pendingAdminCount + pendingStandardCount
  const fixed = totalChatCount < MAX_FIXED_USERS
  const isOn = (id: HuiConsole) => open.includes(id)
  // Feedback writers confirmed in the staff member's chats, waiting to be completed and sent on.
  const toSend = useStaff().bundle?.outbox?.length ?? 0
  const segment = (count: number) => (fixed ? { flexGrow: 0, height: `${count * USER_UNIT}px` } : { flexGrow: count, height: 'auto' })
  const btn = (on: boolean) => (on ? 'shellRailBtn shellRailBtn--on' : 'shellRailBtn')

  return (
    <nav className="shellRail shellRail--hui" aria-label="Helper">
      <button type="button" className={`shellRailBtn shellRailMark${headOpen ? ' shellRailBtn--on' : ''}`} aria-pressed={headOpen} aria-label="Helper: the panel's header, with its help and settings" title="Helper: help and settings" onClick={onHead}>
        H
      </button>
      <WorkMeters />
      <span className="shellRailGap" />

      {/* Each chat head shows the initials of whom it is with; the open one is pressed. */}
      {conversations.length > 0 && (
        <div className="shellRailChats" role="group" aria-label="Active chats">
          {conversations.map(chat => {
            const on = isOn('chat') && chat.id === selectedChatId
            return (
              <button key={chat.id} type="button" className={on ? 'shellRailHead shellRailHead--on' : 'shellRailHead'} aria-pressed={on} title={chat.label} aria-label={chat.label} onClick={() => onActivateChats(chat.id)}>
                <span aria-hidden="true">{initialsOf(chat.label)}</span>
              </button>
            )
          })}
        </div>
      )}

      <button type="button" className="shellRailBtn" aria-label="New chat" title="New chat" onClick={onCreateChat}>
        <PlusIcon size={20} />
      </button>

      {/* No icon by design: each segment is one slice of the queue (in progress or waiting, escalated or first-tier), as tall as its chats. */}
      <button
        type="button" className={isOn('queue') ? 'queueMeter queueMeter--on' : 'queueMeter'} aria-pressed={isOn('queue')} title="Queue console"
        aria-label={
          `Queue console: ${activeAdminCount + activeStandardCount} chats in progress (${activeAdminCount} escalated), ` +
          `${pendingAdminCount + pendingStandardCount} waiting for you (${pendingAdminCount} escalated)`
        }
        onClick={() => onToggle('queue')}
      >
        {pendingAdminCount > 0 && <span className="queueMeterSegment queueMeterSegment--pendingAdmin" style={segment(pendingAdminCount)} />}
        {pendingStandardCount > 0 && <span className="queueMeterSegment queueMeterSegment--pendingStandard" style={segment(pendingStandardCount)} />}
        {activeAdminCount > 0 && <span className="queueMeterSegment queueMeterSegment--activeAdmin" style={segment(activeAdminCount)} />}
        {activeStandardCount > 0 && <span className="queueMeterSegment queueMeterSegment--activeStandard" style={segment(activeStandardCount)} />}
      </button>

      <button
        type="button" className={btn(isOn('outbox'))} aria-pressed={isOn('outbox')}
        aria-label={toSend > 0 ? `Outbox, ${toSend} to send` : 'Outbox'} title={toSend > 0 ? `Outbox: ${toSend} to send` : 'Outbox'}
        onClick={() => onToggle('outbox')}
      >
        <OutboxIcon size={20} />
        {toSend > 0 && <span className="shellRailBadge" aria-hidden="true">{toSend > 99 ? '99+' : toSend}</span>}
      </button>
    </nav>
  )
}

export default HuiRail
