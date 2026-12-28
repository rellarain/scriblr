import { useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { BagIcon, BodyIcon, FaceIcon, HandIcon, MannequinIcon, type IconProps } from '../../../icons'
import { useStoredState } from '../../writer/storage'
import { PartsEditor } from './CreatorEditor'
import { ExpressionsEditor } from './ExpressionsEditor'
import { HandsEditor } from './HandsEditor'
import { ItemsEditor } from './ItemsEditor'
import { PosesEditor } from './PosesEditor'
import { useCreatorEditor } from './useCreatorEditor'

// AUI > Designer: the character creator's library (C4, C5). One tile with its parts as tabs in its title bar (the Office tiles' look; the open one remembered on
// this computer): Parts, Poses, Hands (FG5: the hand shapes poses choose from), Expressions and Items (the item pictures and kinds, C4d). All edit the one draft (useCreatorEditor), so the library loads once and
// their edits save, undo and publish together.

type Tab = 'parts' | 'poses' | 'hands' | 'expressions' | 'items'
const TABS: Array<{ id: Tab; label: string; Icon: (p: IconProps) => JSX.Element }> = [
  { id: 'parts', label: 'Parts', Icon: MannequinIcon },
  { id: 'poses', label: 'Poses', Icon: BodyIcon },
  { id: 'hands', label: 'Hands', Icon: HandIcon },
  { id: 'expressions', label: 'Expressions', Icon: FaceIcon },
  { id: 'items', label: 'Items', Icon: BagIcon },
]

// `host`: the slot in the tile's title bar (the tabs are drawn above the page until it is there). `startAt` and `startTab`: a part (or an item picture) and a tab
// to open with (the design system's previews), whatever is remembered.
export default function DesignerConsole({ host = null, startAt = null, startTab }: { host?: HTMLElement | null; startAt?: string | null; startTab?: Tab }) {
  const editor = useCreatorEditor()
  const [stored, setStored] = useStoredState<Tab>('scriblr.aui.designer.tab', 'parts')
  const [forced, setForced] = useState<Tab | undefined>(startTab)
  const setTab = (t: Tab) => { setForced(undefined); setStored(t) }
  const tab = forced ?? (TABS.some(t => t.id === stored) ? stored : 'parts')
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({})
  const onKey = (e: KeyboardEvent, k: number) => {
    const n = TABS.length
    const next = e.key === 'ArrowRight' ? (k + 1) % n : e.key === 'ArrowLeft' ? (k - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (next < 0) return
    e.preventDefault()
    setTab(TABS[next].id)
    buttons.current[TABS[next].id]?.focus()
  }
  const bar = (
    <div className="tileTabBar crEdTabs" role="tablist" aria-label="Designer tabs">
      {TABS.map((t, k) => (
        <button
          key={t.id} ref={el => { buttons.current[t.id] = el }} type="button" role="tab" id={`crEd-tab-${t.id}`} aria-selected={t.id === tab} aria-controls="crEd-panel"
          tabIndex={t.id === tab ? 0 : -1} className={t.id === tab ? 'tileTabBtn tileTabBtn--on' : 'tileTabBtn'} aria-label={t.label} title={t.label}
          onClick={() => setTab(t.id)} onKeyDown={e => onKey(e, k)}
        ><t.Icon size={14} /></button>
      ))}
    </div>
  )
  if (editor.status === 'loading') return <><p className="crEdNote" role="status">Loading the library…</p>{host && createPortal(bar, host)}</>
  if (editor.status === 'error' || !editor.library) {
    return (
      <div className="crEdNote" role="alert">
        <p>{editor.loadError ?? 'The library could not be loaded.'}</p>
        <button type="button" className="crEdBtn" onClick={() => void editor.reload()}>Try again</button>
      </div>
    )
  }
  return (
    <div className="crEdConsole">
      {host ? createPortal(bar, host) : bar}
      <div className="crEdConsolePanel" role="tabpanel" id="crEd-panel" aria-labelledby={`crEd-tab-${tab}`}>
        {tab === 'parts' ? <PartsEditor editor={editor} startAt={startAt} /> : tab === 'poses' ? <PosesEditor editor={editor} />
          : tab === 'hands' ? <HandsEditor editor={editor} />
          : tab === 'expressions' ? <ExpressionsEditor editor={editor} /> : <ItemsEditor editor={editor} startAt={startAt} />}
      </div>
    </div>
  )
}
