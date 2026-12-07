import type { ComponentType, ReactNode } from 'react'
import { ShrinkIcon, type IconProps } from '../assets/icons'

// An expanded interface in the centre (the shell round, SH2): a slim head with its name and the minimize button, which goes back to All
// Interfaces, over the interface itself.
function ShellFrame({ title, Icon, onMinimize, children }: { title: string; Icon: ComponentType<IconProps>; onMinimize: () => void; children: ReactNode }) {
  return (
    <section className="shellFrame" aria-label={title}>
      <header className="shellFrameHead">
        <Icon size={16} />
        <h1 className="shellFrameTitle">{title}</h1>
        <button type="button" className="shellFrameBtn" aria-label={`Minimize ${title}: back to All Interfaces`} title="Minimize" onClick={onMinimize}>
          <ShrinkIcon size={16} />
        </button>
      </header>
      <div className="shellFrameBody">{children}</div>
    </section>
  )
}

export default ShellFrame
