import type { ComponentType } from 'react'
import { InboxIcon, OutboxIcon, type IconProps } from '../../icons'
import { useAuiCounts } from './auiCounts'
import { useInboxPages } from './railSetup'

// A tall rail button's face (AUI's Outbox and Inbox, the shell round SH4; the 12/6 drawing's meters): the count at the top, the work as
// segments stacked up from the foot, then the icon. Up to 12 items each get a 4px block; past that they share 48px. The button's own name
// says it all (railLabel), so this is hidden from screen readers.
const UNIT = 4
const MAX_BLOCKS = 12
const TALL = 48

export interface MeterPart { n: number; tone: 'ink' | 'soft' | 'alert' }

export function RailMeter({ parts, Icon }: { parts: MeterPart[]; Icon: ComponentType<IconProps> }) {
  const total = parts.reduce((s, p) => s + p.n, 0)
  const height = (n: number) => (total <= MAX_BLOCKS ? n * UNIT : Math.max(2, Math.round((n / total) * TALL)))
  return (
    <span className="railMeter" aria-hidden="true">
      <span className="railMeterN">{total}</span>
      {parts.filter(p => p.n > 0).map((p, i) => <span key={i} className={`railMeterSeg railMeterSeg--${p.tone}`} style={{ height: height(p.n) }} />)}
      <Icon size={14} />
    </span>
  )
}

// The Outbox: the work that came up to you and yours, the late among them in the alert.
export function OutboxMeter() {
  const c = useAuiCounts()
  return <RailMeter Icon={OutboxIcon} parts={[{ n: c.cameUp + c.mine - c.late, tone: 'ink' }, { n: c.late, tone: 'alert' }]} />
}

// The Inbox: the feedback to check and the disputes waiting, and the plan work to claim (the pages the Inbox shows).
export function InboxMeter() {
  const c = useAuiCounts()
  const [pages] = useInboxPages()
  return (
    <RailMeter
      Icon={InboxIcon}
      parts={[{ n: pages.includes('claim') ? c.toClaim : 0, tone: 'soft' }, { n: pages.includes('feedback') ? c.toCheck + c.disputes : 0, tone: 'ink' }]}
    />
  )
}
