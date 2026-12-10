import type { KeyboardEvent, ReactNode } from 'react'
import { CloseIcon, GearIcon, HelpIcon } from '../assets/icons'
import './sideColumn.scss'

// A level's Settings or Help as a column (the shell's round 3, SC1: docs/requirements/shell-v1.md, Round 3): one column, the full height of the
// level's body, along its right side, in place of the band that grew under the header. Its title bar has the gear or help icon, what it is, and
// Close; Escape in it folds it too. The colours are the interface's (`className` on the column, `bodyClassName` on what it holds); the layout is here.
export function SideColumn({ kind, label, title, onClose, className, bodyClassName, iconSize = 14, children }: {
  kind: 'settings' | 'help'
  // The region's name (what a screen reader announces, and what tests find it by).
  label: string
  // The title bar's words (the label when not given).
  title?: string
  onClose: () => void
  className?: string
  bodyClassName?: string
  // The title bar's icons (14px; a console whose icons are larger gives its own).
  iconSize?: number
  children: ReactNode
}) {
  const Icon = kind === 'settings' ? GearIcon : HelpIcon
  const name = title ?? label
  const fold = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose() } }
  return (
    <aside className={['sideCol', className].filter(Boolean).join(' ')} role="region" aria-label={label} onKeyDown={fold}>
      <div className="sideColHead">
        <Icon size={iconSize} />
        <span className="sideColTitle">{name}</span>
        <button type="button" className="sideColClose" aria-label={`Close ${name}`} title="Close (or Escape)" onClick={onClose}><CloseIcon size={iconSize} /></button>
      </div>
      <div className={['sideColBody', bodyClassName].filter(Boolean).join(' ')}>{children}</div>
    </aside>
  )
}

// What the column sits beside: the level's body on the left, the column (when one is open) on its right; the body narrows beside it. The wrapper is
// always drawn, so opening or folding the column never remounts what is beside it. In a level too narrow for both, the column takes the body
// (sideColumn.scss, a container query).
export function SideSplit({ side, className, children }: { side: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={['sideSplit', side ? 'sideSplit--open' : '', className].filter(Boolean).join(' ')}>
      <div className="sideSplitMain">{children}</div>
      {side}
    </div>
  )
}
