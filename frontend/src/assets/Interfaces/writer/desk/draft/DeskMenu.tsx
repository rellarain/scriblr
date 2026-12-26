import { createContext, useContext, useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { CheckIcon } from '../../../../icons'
import { usePopover } from '../../bookcase/draft/usePopover'

// A menu of the desk (the Writer as a desk, D4): the View menu, a container's grip, its status. It opens under its button, inside the part of the desk that
// holds it (so it is on the shelf's own fill, not the paper's), and closes on a choice, Escape, a press elsewhere or a scroll. A line with a tick stays open:
// it is a switch.

export interface MenuItem {
  // A choice (with `onPick`), a heading (`head`), a rule between groups (`rule`), or choices side by side as icons (`row`: each with its `icon` and `label`).
  label?: string
  head?: boolean
  rule?: boolean
  row?: MenuItem[]
  // The keys that do the same.
  keys?: string
  icon?: ReactNode
  // A switch: ticked or not.
  checked?: boolean
  disabled?: boolean
  onPick?: () => void
}

// The part of the desk the menus open in: an element that is `position: relative`.
export const MenuRoot = createContext<RefObject<HTMLElement> | null>(null)

// The menu itself, under some place of the desk (a button, or words of the page). `sticky`: a line with a tick stays open.
export function Menu({ at, root, items, wide, label, sticky = true, onClose }: { at: { left: number; top: number; bottom: number }; root: RefObject<HTMLElement>; items: MenuItem[]; wide: number; label: string; sticky?: boolean; onClose: () => void }) {
  const { box, spot } = usePopover(at, root, wide, onClose)
  const choices = () => [...(box.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)') ?? [])]
  useEffect(() => { choices()[0]?.focus() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // What is under the button moves when the page is scrolled: the menu goes.
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const el = root.current, gone = () => close.current()
    el?.addEventListener('scroll', gone, true)
    return () => el?.removeEventListener('scroll', gone, true)
  }, [root])
  const keys = (e: KeyboardEvent) => {
    const all = choices(), i = all.indexOf(document.activeElement as HTMLElement)
    const to = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? all[(i + 1) % all.length] : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? all[(i - 1 + all.length) % all.length] : e.key === 'Home' ? all[0] : e.key === 'End' ? all[all.length - 1] : null
    if (to) { e.preventDefault(); e.stopPropagation(); to.focus() } else if (e.key === 'Tab') { e.preventDefault(); onClose() }
  }
  return (
    <div ref={box} className="bkPop dkMenu" style={spot} role="menu" aria-label={label} onKeyDown={keys}>
      {items.map((it, i) => (it.rule ? <hr key={i} /> : it.head ? <div key={i} className="bkLab dkMenuHead">{it.label}</div> : it.row ? (
        <div key={i} className="dkMenuRow" role="group">
          {it.row.map((c, j) => <button key={j} type="button" className="dkMenuSq" role={c.checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={c.checked} aria-label={c.label} title={c.label} disabled={c.disabled} onClick={() => { c.onPick?.(); if (c.checked === undefined || !sticky) onClose() }}>{c.icon}</button>)}
        </div>
      ) : (
        <button
          key={i} type="button" className="dkMenuItem" role={it.checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={it.checked} disabled={it.disabled}
          onClick={() => { it.onPick?.(); if (it.checked === undefined || !sticky) onClose() }}
        >
          {it.checked !== undefined && <span className="dkMenuTick" aria-hidden="true">{it.checked && <CheckIcon size={12} />}</span>}
          {it.icon}
          <span className="bkGrow">{it.label}</span>
          {it.keys && <span className="dkMenuKeys">{it.keys}</span>}
        </button>
      )))}
    </div>
  )
}

// A button that opens a menu. `onOpen`: asked as the press starts (a grip that was just dragged does not open).
export default function MenuButton({ label, title, className, items, wide = 264, canOpen, children, onPointerDown }: {
  label: string
  title?: string
  className?: string
  items: MenuItem[]
  wide?: number
  canOpen?: () => boolean
  children: ReactNode
  onPointerDown?: (e: React.PointerEvent<HTMLButtonElement>) => void
}) {
  const root = useContext(MenuRoot)
  const btn = useRef<HTMLButtonElement>(null)
  const [at, setAt] = useState<DOMRect | null>(null)
  return (
    <>
      <button
        ref={btn} type="button" className={className} aria-haspopup="menu" aria-expanded={at !== null} aria-label={label} title={title ?? label} onPointerDown={onPointerDown}
        onClick={() => { if (at) setAt(null); else if (!canOpen || canOpen()) setAt(btn.current!.getBoundingClientRect()) }}
      >{children}</button>
      {at && root?.current && createPortal(<Menu at={at} root={root} items={items} wide={wide} label={label} onClose={() => { setAt(null); btn.current?.focus({ preventScroll: true }) }} />, root.current)}
    </>
  )
}
