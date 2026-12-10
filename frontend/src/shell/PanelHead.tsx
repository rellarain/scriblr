import type { KeyboardEvent, ReactNode } from 'react'
import { GearIcon, HelpIcon } from '../assets/icons'
import { SideColumn, SideSplit } from '../components/SideColumn'
import { useStoredState } from '../assets/Interfaces/writer/storage'

// HUI's and AUI's panel header (the shell's round 2, SR5: shell-v1.md, Round 2): the interface's name, then Help and the gear at its right end.
// Pressed, the panel's help or settings open as a column inside the panel, always on its right (the shell's round 3, PC2: shell-v1.md, Round 3,
// part 2): one of the panel's 300px columns, the consoles narrowing into the rest; in a panel one column wide it covers them until it closes, and
// with no console open it takes the panel. A console's own Help (its title bar's button) opens its help in the same column (PC3). Pressed again,
// Close or Escape folds it; one at a time (the panel's help, its settings or a console's help). The interface's mark at the top of its rail
// opens the header alone when no console is open (`open`); whatever is open, the header is there while the panel is. Its state is the panel's own,
// apart from the consoles' (it never takes a console's place in the rail).

// What the column shows: the panel's help, its settings, or the help of the console named in `console`.
export type PanelBand = 'help' | 'settings' | 'console'
export interface PanelHeadState { open: boolean; band: PanelBand | null; console?: string | null }
export interface PanelHeadControl { state: PanelHeadState; set: (next: PanelHeadState) => void }

const CLOSED: PanelHeadState = { open: false, band: null }

// The header of `key`'s panel (`scriblr.panel.<key>.head`).
export function usePanelHead(key: string): PanelHeadControl {
  const [stored, setStored] = useStoredState<PanelHeadState>(`scriblr.panel.${key}.head`, CLOSED)
  const band = stored?.band === 'help' || stored?.band === 'settings' || (stored?.band === 'console' && typeof stored.console === 'string') ? stored.band : null
  const state: PanelHeadState = { open: stored?.open === true, band, console: band === 'console' ? stored!.console : null }
  return { state, set: setStored }
}

// A console's Help button in the panel's column (a TileArea's `helpColumn`): which console's help is open, and the press that opens it (or, on
// the same console again, folds it), swapping out whatever the column showed.
export function consoleHelpColumn({ state, set }: PanelHeadControl): { open: string | null; toggle: (id: string) => void } {
  const open = state.band === 'console' ? state.console ?? null : null
  return { open, toggle: id => set(open === id ? { ...state, band: null, console: null } : { ...state, band: 'console', console: id }) }
}

export default function PanelHead({ name, head, help, settings, extra, empty, consoleHelp, children }: {
  name: string
  head: PanelHeadControl
  help: ReactNode
  settings: ReactNode
  // Something of the header's own between the name and the buttons (the design system's previews put the console tabs there).
  extra?: ReactNode
  // No console is open: the panel is the header alone, and says how to open one.
  empty?: boolean
  // The help of the console whose Help is open (`state.console`), while that console is open; without it the column shows nothing for it.
  consoleHelp?: { title: string; body: ReactNode }
  // The panel's consoles: the column opens beside them.
  children: ReactNode
}) {
  const { state, set } = head
  const toggle = (band: 'help' | 'settings') => set({ ...state, band: state.band === band ? null : band, console: null })
  const close = () => set({ ...state, band: null, console: null })
  const fold = (e: KeyboardEvent) => { if (e.key === 'Escape' && state.band && !e.defaultPrevented) { e.preventDefault(); close() } }
  const btn = (band: 'help' | 'settings', label: string, icon: ReactNode) => (
    <button
      type="button" className={`shellPanelHeadBtn${state.band === band ? ' shellPanelHeadBtn--on' : ''}`} aria-label={`${name}: ${label.toLowerCase()}`} title={label}
      aria-expanded={state.band === band} onClick={() => toggle(band)}
    >
      {icon}
    </button>
  )
  const column = state.band === 'console' ? consoleHelp && (
    <SideColumn kind="help" label={`${consoleHelp.title} help`} onClose={close} className="shellPanelCol" bodyClassName="shellPanelColBody">
      {consoleHelp.body}
    </SideColumn>
  ) : state.band && (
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
      {empty && !column && <p className="shellPanelEmpty">Open a console from the rail. Help and Settings are above.</p>}
      <SideSplit className={`shellPanelSplit sideSplit--narrow${empty ? ' shellPanelSplit--alone' : ''}`} side={column}>{children}</SideSplit>
    </>
  )
}
