import type { KeyboardEvent, ReactNode } from 'react'
import { GearIcon, HelpIcon } from '../assets/icons'
import { useStoredState } from '../assets/Interfaces/writer/storage'

// HUI's and AUI's panel header (the shell's round 2, SR5: shell-v1.md, Round 2): the interface's name, then Help and the gear at its right end. Pressed,
// the header band grows into the panel's help or settings under it, the consoles moving down; pressed again, or Escape in it, it folds; one at a
// time. The interface's mark at the top of its rail opens the header alone when no console is open (`open`); whatever is open, the header is there
// while the panel is. Its state is the panel's own, apart from the consoles' (it never takes a console's column).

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

export default function PanelHead({ name, head, help, settings, extra, empty }: {
  name: string
  head: PanelHeadControl
  help: ReactNode
  settings: ReactNode
  // Something of the header's own between the name and the buttons (the design system's previews put the console tabs there).
  extra?: ReactNode
  // No console is open: the panel is the header alone, and says how to open one.
  empty?: boolean
}) {
  const { state, set } = head
  const toggle = (band: PanelBand) => set({ ...state, band: state.band === band ? null : band })
  const fold = (e: KeyboardEvent) => { if (e.key === 'Escape' && state.band && !e.defaultPrevented) { e.preventDefault(); set({ ...state, band: null }) } }
  const btn = (band: PanelBand, label: string, icon: ReactNode) => (
    <button
      type="button" className={`shellPanelHeadBtn${state.band === band ? ' shellPanelHeadBtn--on' : ''}`} aria-label={`${name}: ${label.toLowerCase()}`} title={label}
      aria-expanded={state.band === band} onClick={() => toggle(band)}
    >
      {icon}
    </button>
  )
  return (
    <>
      <div className="shellPanelHead" onKeyDown={fold}>
        <h1 className="shellPanelHeadName">{name}</h1>
        {extra}
        <span className="shellPanelHeadBtns">{btn('help', 'Help', <HelpIcon size={16} />)}{btn('settings', 'Settings', <GearIcon size={16} />)}</span>
      </div>
      {state.band && (
        <div className="shellPanelBand" role="region" aria-label={`${name} ${state.band}`} onKeyDown={fold}>
          {state.band === 'settings' ? settings : help}
        </div>
      )}
      {empty && !state.band && <p className="shellPanelEmpty">Open a console from the rail. Help and Settings are above.</p>}
    </>
  )
}
