import type { ComponentType, ReactNode } from 'react'
import { ExpandIcon, type IconProps } from '../../assets/icons'

// A minimized interface on All Interfaces (the shell round, SH2): its name and a line about it, the button that expands it, and what it
// shows while minimized.
function MiniCard({ id, title, Icon, summary, onExpand, children }: {
  id: string
  title: string
  Icon: ComponentType<IconProps>
  summary?: string
  onExpand: () => void
  children?: ReactNode
}) {
  return (
    <section className={`miniCard miniCard--${id}`} aria-label={`${title}, minimized`}>
      <header className="miniCardHead">
        <Icon size={18} />
        <h2 className="miniCardTitle">{title}</h2>
        {summary && <span className="miniCardSummary">{summary}</span>}
        <button type="button" className="miniCardExpand" aria-label={`Expand ${title}`} title="Expand" onClick={onExpand}>
          <ExpandIcon size={16} />
        </button>
      </header>
      {children && <div className="miniCardBody">{children}</div>}
    </section>
  )
}

export default MiniCard
