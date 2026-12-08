import type { ComponentType } from 'react'
import { ChevronDownIcon, ChevronUpIcon, SwapIcon, type IconProps } from '../../icons'
import { setUi, useSettings } from '../../../settings/settingsStore'
import { useStoredState } from '../writer/storage'
import { AUI_DEFAULT, PANEL_SMALL, atLeastSmall, panelSizeOf, type PanelSize } from '../../../lib/panelSize'
import { INBOX_PAGES, moveInRail, setShown, useInboxPages, useRailSetup, type InboxPage } from './railSetup'
import './adminSettings.scss'

export interface RailConsole { id: string; label: string; Icon: ComponentType<IconProps> }

const SIZES: Array<{ label: string; size: PanelSize }> = [
  { label: 'Small: one column (300 px)', size: PANEL_SMALL },
  { label: 'Medium: two columns', size: { mode: 'medium', columns: 2 } },
  { label: 'Medium: three columns', size: { mode: 'medium', columns: 3 } },
  { label: 'Max: all the width there is', size: { mode: 'max', columns: 0 } },
]
const sameSize = (a: PanelSize, b: PanelSize) => a.mode === b.mode && (a.mode !== 'medium' || a.columns === b.columns)

const INBOX_LABEL: Record<InboxPage, string> = {
  feedback: 'Feedback to check, and Learning’s disputes',
  claim: 'Plan work no one has claimed',
  done: 'Your finished work, to put into use',
}

// AUI's Settings console (the shell round, SH4), at the foot of its rail: the rail itself (its side, which consoles it shows and in what order),
// the panel's width, and the Inbox's filters (which pages it shows and counts). Which cases notify you comes with the Admin round.
export default function AdminSettings({ consoles }: { consoles: RailConsole[] }) {
  const { ui } = useSettings()
  const [setup, change] = useRailSetup(consoles.map(c => c.id))
  const [inbox, setInbox] = useInboxPages()
  const [stored, setSize] = useStoredState<PanelSize | null>('scriblr.admin.size', null)
  const size = atLeastSmall(panelSizeOf(stored, undefined, AUI_DEFAULT))
  const byId = new Map(consoles.map(c => [c.id, c]))
  const other = ui.auiSide === 'left' ? 'right' : 'left'

  return (
    <div className="auiSettings">
      <section className="auiSettingsGroup" aria-labelledby="aui-settings-rail">
        <h3 id="aui-settings-rail" className="auiSettingsHead">Rail</h3>
        <button type="button" className="auiSettingsBtn" aria-label={`Admin rail: on the ${ui.auiSide} (click to move it to the ${other})`} onClick={() => setUi(prev => ({ ...prev, auiSide: prev.auiSide === 'left' ? 'right' : 'left' }))}>
          <SwapIcon size={16} /> Side: {ui.auiSide === 'left' ? 'Left' : 'Right'}
        </button>
        <ol className="auiRailList" aria-label="Consoles in the rail">
          {setup.order.map((id, i) => {
            const c = byId.get(id)
            if (!c) return null
            const shown = !setup.hidden.includes(id)
            return (
              <li key={id} className="auiRailRow">
                <label className="auiRailShow">
                  <input type="checkbox" checked={shown} onChange={e => change(s => setShown(s, id, e.target.checked))} />
                  <c.Icon size={16} /> {c.label}
                </label>
                <button type="button" className="auiSettingsIcon" aria-label={`Move ${c.label} up`} title="Up" disabled={i === 0} onClick={() => change(s => moveInRail(s, id, -1))}><ChevronUpIcon size={16} /></button>
                <button type="button" className="auiSettingsIcon" aria-label={`Move ${c.label} down`} title="Down" disabled={i === setup.order.length - 1} onClick={() => change(s => moveInRail(s, id, 1))}><ChevronDownIcon size={16} /></button>
              </li>
            )
          })}
        </ol>
        <p className="auiSettingsNote">A button can also be dragged along the rail. These settings are behind the gear in the panel header; the A at the top of the rail opens the header on its own.</p>
      </section>

      <fieldset className="auiSettingsGroup">
        <legend className="auiSettingsHead">Panel width</legend>
        {SIZES.map(s => (
          <label key={s.label} className="auiSettingsChoice">
            <input type="radio" name="aui-panel-width" checked={sameSize(size, s.size)} onChange={() => setSize(s.size)} /> {s.label}
          </label>
        ))}
        <p className="auiSettingsNote">Or drag the panel’s inner edge. A panel wider than one column holds a console in each column.</p>
      </fieldset>

      <fieldset className="auiSettingsGroup">
        <legend className="auiSettingsHead">Inbox</legend>
        {INBOX_PAGES.map(p => (
          <label key={p} className="auiSettingsChoice">
            <input type="checkbox" checked={inbox.includes(p)} onChange={e => setInbox(p, e.target.checked)} /> {INBOX_LABEL[p]}
          </label>
        ))}
        <p className="auiSettingsNote">What the Inbox shows and its meter counts. Which cases notify you comes with the Admin round.</p>
      </fieldset>
    </div>
  )
}
