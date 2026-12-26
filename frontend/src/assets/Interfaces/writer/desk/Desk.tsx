import { Fragment, createContext, useContext, useEffect, useRef, useState, type ComponentType, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { CloseIcon, ExpandIcon, ShrinkIcon, type IconProps } from '../../../icons'
import { followPointer } from '../bookcase/followPointer'
import { deskFrame, dragSide, type Box, type Side, type SideState, type Wide } from './deskFrame'
import './desk.scss'

export interface DeskTab {
  id: string
  title: string
  Icon: ComponentType<IconProps>
  // What is in it: it lays itself out for the room it has.
  body: () => ReactNode
}

// What a tab can know of the side it is in, and ask of it: its own column's width, whether it is widened, and widening it (to so many pixels,
// for an editor of its own that opens beside its list) or bringing it back. Outside a desk there is none.
export interface DeskSideHandle { side: Side; own: number; state: SideState; wide: Wide; setWide: (to: Wide) => void }
const SideContext = createContext<DeskSideHandle | null>(null)
export const useDeskSide = (): DeskSideHandle | null => useContext(SideContext)

const NAME: Record<Side, string> = { left: 'Project and Outline', right: 'Plot and Notes' }
const SIDES: readonly Side[] = ['left', 'right']
const STEP = 24
const at = (b: Box): CSSProperties => ({ left: b.x, top: b.y, width: b.w, height: b.h })

// An open project's desk (deskFrame.ts has the rules): the Draft in the centre, and a section on each side with its tabs along its top. A side's
// inner edge is dragged to make it wider or narrower; its last button widens it over the Draft and brings it back. Folded (a narrow window, or
// only the page), a side is its strip of tabs, and a tab slides it back over the Draft as a drawer. Nothing here knows what the tabs hold.
export default function Desk({ width, height, tabs, active, lw, rw, wide, fold, drawer, draft, onTab, onWidth, onWide, onDrawer, onUse }: {
  width: number
  height: number
  tabs: Record<Side, DeskTab[]>
  // The tab each side shows.
  active: Record<Side, string>
  lw: number
  rw: number
  wide: Record<Side, Wide>
  fold: boolean
  drawer: Side | null
  draft: () => ReactNode
  onTab: (side: Side, id: string) => void
  onWidth: (side: Side, w: number) => void
  onWide: (side: Side, wide: Wide) => void
  onDrawer: (side: Side | null) => void
  // The part last worked in: 'draft', or a tab's id.
  onUse?: (part: string) => void
}) {
  const frame = deskFrame({ width, height, lw, rw, wide, fold, drawer })
  const root = useRef<HTMLDivElement>(null)
  const [resizing, setResizing] = useState(false)
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])
  // A tab's content is made the first time it is seen and kept after: what was scrolled to and opened in it stays.
  const seen = useRef(new Set<string>())
  for (const side of SIDES) if (frame[side].state !== 'strip') seen.current.add(active[side])

  function beginResize(e: PointerEvent<HTMLElement>, side: Side) {
    if (e.button !== 0) return
    e.preventDefault()
    const from = frame
    setResizing(true)
    stop.current = followPointer(e, dx => onWidth(side, dragSide(from, side, dx)), commit => {
      setResizing(false)
      if (!commit) onWidth(side, side === 'left' ? from.lw : from.rw)
    })
  }
  const resizeKey = (e: KeyboardEvent<HTMLElement>, side: Side) => {
    const by = ({ ArrowLeft: -STEP, ArrowRight: STEP } as Record<string, number>)[e.key]
    if (by) { e.preventDefault(); onWidth(side, dragSide(frame, side, by)) }
  }
  // The arrow keys go from tab to tab, and the tab gone to shows.
  const tabKey = (e: KeyboardEvent<HTMLElement>, side: Side) => {
    const by = ({ ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[e.key]
    if (!by) return
    const list = tabs[side], next = list[(list.findIndex(t => t.id === active[side]) + by + list.length) % list.length]
    e.preventDefault()
    onTab(side, next.id)
    e.currentTarget.parentElement?.querySelector<HTMLElement>(`[data-desk-tab="${next.id}"]`)?.focus()
  }
  // A drawer slid back: the keyboard, if it was in it, goes to the tab it came from.
  const closeDrawer = (side: Side) => {
    const within = root.current?.querySelector(`[data-desk-side="${side}"]`)?.contains(document.activeElement)
    if (within) root.current?.querySelector<HTMLElement>(`[data-desk-strip="${side}"] [aria-expanded="true"]`)?.focus()
    onDrawer(null)
  }

  return (
    <div
      ref={root} className={resizing ? 'dk dkStill' : 'dk'} style={{ width, height }} data-folded={frame.folded || undefined}
      // Escape slides a drawer back, wherever the keyboard is (and is then not read as leaving only the page).
      onKeyDown={e => { if (e.key === 'Escape' && drawer && frame.folded && !e.defaultPrevented) { e.preventDefault(); closeDrawer(drawer) } }}
    >
      <section
        className="dkSec dkDraft" style={at(frame.draft)} aria-label="Draft"
        onPointerDownCapture={() => { if (drawer) onDrawer(null); onUse?.('draft') }} onFocusCapture={() => onUse?.('draft')}
      >
        {draft()}
      </section>
      {SIDES.map(side => {
        const s = frame[side], list = tabs[side], on = active[side], divider = frame.dividers[side]
        const shown = list.find(t => t.id === on) ?? list[0]
        const away = s.state === 'strip'
        const isWide = wide[side] !== null
        return (
          <Fragment key={side}>
            {s.strip && (
              <div className={`dkStrip dkStrip--${side}`} style={at(s.strip)} role="group" aria-label={NAME[side]} data-desk-strip={side}>
                {list.map(t => {
                  const open = s.state === 'drawer' && t.id === on
                  return (
                    <button
                      key={t.id} type="button" className="dkStripTab" aria-expanded={open} aria-label={t.title} title={open ? `Close ${t.title}` : t.title}
                      onClick={() => { if (open) onDrawer(null); else { onTab(side, t.id); onDrawer(side) } }}
                    >
                      <t.Icon size={14} /><span>{t.title}</span>
                    </button>
                  )
                })}
              </div>
            )}
            <section
              className={`dkSec dkSide dkSide--${side} dkSide--${s.state}`} style={at(s.box)} aria-label={NAME[side]} data-desk-side={side}
              // A folded side is out of reach, by key and by pointer, until its drawer is out.
              {...(away ? { inert: '', 'aria-hidden': true } : {})}
            >
              <div className="dkSecIn" style={{ width: s.inner }}>
                <div className="dkTabs">
                  <div className="dkTabList" role="tablist" aria-label={NAME[side]}>
                    {list.map(t => (
                      <button
                        key={t.id} type="button" role="tab" className="dkTab" data-desk-tab={t.id} aria-selected={t.id === shown.id} tabIndex={t.id === shown.id ? 0 : -1}
                        onClick={() => onTab(side, t.id)} onKeyDown={e => tabKey(e, side)}
                      >
                        <t.Icon size={14} />{t.title}
                      </button>
                    ))}
                  </div>
                  <span className="dkGrow" />
                  <button
                    type="button" className="bkIcon" aria-pressed={isWide} aria-label={isWide ? `${shown.title}: back to its column` : `Widen ${shown.title} over the Draft`}
                    title={isWide ? 'Back to its column' : 'Widen over the Draft'} onClick={() => onWide(side, isWide ? null : 'full')}
                  >
                    {isWide ? <ShrinkIcon size={14} /> : <ExpandIcon size={14} />}
                  </button>
                  {s.state === 'drawer' && <button type="button" className="bkIcon" aria-label={`Close ${shown.title}`} title="Close (Escape)" onClick={() => closeDrawer(side)}><CloseIcon size={14} /></button>}
                </div>
                <SideContext.Provider value={{ side, own: side === 'left' ? frame.lw : frame.rw, state: s.state, wide: wide[side], setWide: to => onWide(side, to) }}>
                {list.map(t => (seen.current.has(t.id) ? (
                  <div
                    key={t.id} role="tabpanel" aria-label={t.title} hidden={t.id !== shown.id} className="dkPanel bkTileBody" data-desk-panel={t.id}
                    onPointerDownCapture={() => onUse?.(t.id)} onFocusCapture={() => onUse?.(t.id)}
                  >
                    {t.body()}
                  </div>
                ) : null))}
                </SideContext.Provider>
              </div>
            </section>
            {divider && (
              <div
                className="dkDivider" style={at(divider)} role="separator" tabIndex={0} aria-orientation="vertical"
                aria-label={`Width of ${NAME[side]}: drag, or use the left and right keys`} aria-valuenow={side === 'left' ? frame.lw : frame.rw}
                aria-valuemin={frame.range[side].min} aria-valuemax={frame.range[side].max}
                onPointerDown={e => beginResize(e, side)} onKeyDown={e => resizeKey(e, side)}
              />
            )}
          </Fragment>
        )
      })}
    </div>
  )
}
