import type { KeyboardEvent, ReactNode } from 'react'
import { GearIcon, HelpIcon } from '../assets/icons'
import { SideColumn, SideSplit } from '../components/SideColumn'
import { useStoredState } from '../assets/Interfaces/writer/storage'

// HUI's and AUI's panel header (the shell's round 2, SR5: shell-v1.md, Round 2): the interface's name, then Help and the gear at its right end.
// Pressed, the panel's help or settings open as a column inside the panel, always on its right (the shell's round 3, PC2: shell-v1.md, Round 3,
// part 2): one of the panel's 300px columns, the consoles narrowing into the rest; in a panel one column wide it covers them until it closes, and
// with no console open it takes the panel. Pressed again, Close or Escape folds it; one at a time. The interface's mark at the top of its rail
// opens the header alone when no console is open (`open`); whatever is open, the header is there while the panel is. Its state is the panel's own,
// apart from the consoles' (it never takes a console's place in the rail).

export type PanelBand = 'help' | 'settings'
export interface PanelHeadState { open: boolean; band: PanelBand | null }
export interface PanelHeadControl { state: PanelHeadState; set: (next: PanelHeadState) => void }

const CLOSED: PanelHeadState = { open: false, band: null }

// The header of `key`'s panel (`scriblr.panel.<key>.head`).
export function usePanelHead(key: string): PanelHeadControl {
  const [stored, setStored] = useStoredState<PanelHeadState>(`scriblr.panel.${key}.head`, CLOSED)
  const state: PanelHeadState = {
    open: stored?.open === true,
    band: stored?.band === 'help' || stored?.band === 'settings' ? stored.band : null,
  }
  return { state, set: setStored }
}

export default function PanelHead({ name, head, help, settings, extra, empty, children }: {
  name: string
  head: PanelHeadControl
  help: ReactNode
  settings: ReactNode
  // Something of the header's own between the name and the buttons (the design system's previews put the console tabs there).
  extra?: ReactNode
  // No console is open: the panel is the header alone, and says how to open one.
  empty?: boolean
  // The panel's consoles: the column opens beside them.
  children: ReactNode
}) {
  const { state, set } = head
  const toggle = (band: PanelBand) => set({ ...state, band: state.band === band ? null : band })
  const close = () => set({ ...state, band: null })
  const fold = (e: KeyboardEvent) => { if (e.key === 'Escape' && state.band && !e.defaultPrevented) { e.preventDefault(); close() } }
  const btn = (band: PanelBand, label: string, icon: ReactNode) => (
    <button
      type="button" className={`shellPanelHeadBtn${state.band === band ? ' shellPanelHeadBtn--on' : ''}`} aria-label={`${name}: ${label.toLowerCase()}`} title={label}
      aria-expanded={state.band === band} onClick={() => toggle(band)}
    >
      {icon}
    </button>
  )
  const column = state.band && (
    <SideColumn
      kind={state.band} label={`${name} ${state.band}`} title={state.band === 'settings' ? 'Settings' : 'Help'} onClose={close}
      className="shellPanelCol" bodyClassName="shellPanelColBody"
    >
      {state.band === 'settings' ? settings : help}
    </SideColumn>
  )
  return (
    <>
      <div className="shellPanelHead" onKeyDown={fold}>
        <h1 className="shellPanelHeadName">{name}</h1>
        {extra}
        <span className="shellPanelHeadBtns">{btn('help', 'Help', <HelpIcon size={16} />)}{btn('settings', 'Settings', <GearIcon size={16} />)}</span>
      </div>
      {empty && !state.band && <p className="shellPanelEmpty">Open a console from the rail. Help and Settings are above.</p>}
      <SideSplit className={`shellPanelSplit sideSplit--narrow${empty ? ' shellPanelSplit--alone' : ''}`} side={column}>{children}</SideSplit>
    </>
  )
}
