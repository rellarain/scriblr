import { useEffect, useRef, useState } from 'react'
import type { PlotElement, PresetContent } from '../../../../api/types'
import { EyeOffIcon, HistoryIcon, UndoIcon } from '../../../icons'
import { ELEMENT_LABEL } from '../../writer/plotElements'
import { CardBody, type TreeCtx } from './PresetCards'
import { StatusBadge } from './PresetList'
import { PublishDialog, VersionsMenu, plural, when } from './PresetPane'
import { ROOT, blankContent, countOf, fieldTotal, randomId, sameContent, statusOf } from './presetModel'
import type { PlotPresets } from './usePlotPresets'

type Confirm = { kind: 'discard' } | { kind: 'restore'; version: number }

const NO_FAULTS: TreeCtx['faults'] = new Map()
const describe = (c: PresetContent) => { const n = countOf(c); return `${plural(n.fields, 'field')}, ${plural(n.fieldsets, 'fieldset')}` }

// The admin's card for one of the six built-in elements (the plot elements as a level, PE3; wui-v1.md), above the element's categories: the
// description, keywords, fields and fieldsets every project's element gets, locked, once published, with the writer's own beside them. It is
// drafted with the page (Save, and autosave when it is on) and published, discarded, unpublished and brought back on its own, as a preset is.
export function ElementCardPane({ element, presets }: { element: PlotElement; presets: PlotPresets }) {
  const card = presets.elementCard(element)
  const label = ELEMENT_LABEL[element]
  const status = statusOf(card)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [publishing, setPublishing] = useState(false)
  const [versionsOpen, setVersionsOpen] = useState(false)
  const menuRoot = useRef<HTMLSpanElement>(null)
  useEffect(() => { setConfirm(null); setPublishing(false); setVersionsOpen(false) }, [element])
  useEffect(() => {
    if (!versionsOpen) return
    const away = (e: Event) => { if (!menuRoot.current?.contains(e.target as Node)) setVersionsOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setVersionsOpen(false) }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, [versionsOpen])

  const versions = [...(card.published ? [card.published] : []), ...card.history]
  const draftWouldBeLost = !versions.some(v => sameContent(v.content, card.draft))
  const canDiscard = card.published ? status === 'pending' : !sameContent(card.draft, blankContent())
  const ctx: TreeCtx = { edit: (change, immediate) => presets.editElement(element, change, immediate), makeId: randomId, faults: NO_FAULTS }
  const fields = fieldTotal(card.draft)

  function ask(next: Confirm) {
    setVersionsOpen(false)
    setConfirm(next)
  }
  const bring = (version: number) => (draftWouldBeLost ? ask({ kind: 'restore', version }) : void presets.restoreElement(element, version))
  function runConfirm() {
    const c = confirm
    setConfirm(null)
    if (!c) return
    if (c.kind === 'discard') void presets.discardElement(element)
    else void presets.restoreElement(element, c.version)
  }

  const summary = status === 'live'
    ? <>Live since {when(card.published!.publishedAt)}. Every project&rsquo;s {label} element has it, locked.</>
    : status === 'pending'
      ? <>Live since {when(card.published!.publishedAt)}. The draft differs: publish it and every project&rsquo;s {label} element gets it.</>
      : status === 'off'
        ? <>No project gets it now. The fields writers had answered stayed, as theirs.</>
        : <>Publish it to put it, locked, in every project&rsquo;s {label} element.</>
  const confirmText = confirm?.kind === 'discard'
    ? (card.published
      ? <>Discard your changes to the {label} element and go back to v{card.published.version}?</>
      : <>Clear the {label} element&rsquo;s card? It has no published copy to go back to, so its description, keywords, fields and fieldsets are removed.</>)
    : confirm?.kind === 'restore'
      ? <>Bring v{confirm.version} into the draft? Your unpublished changes to the {label} element will be replaced.</>
      : null

  return (
    <section className="plpCard plpElementCard" aria-label={`The element: ${label}`}>
      <header className="plpHead">
        <span className="plpKind">element</span>
        <h3 className="plpElementName">{label}</h3>
        {fields > 0 && <span className="plpCount">{fields} field{fields === 1 ? '' : 's'}</span>}
      </header>
      <p className="plpHint">What every project&rsquo;s {label} element gets, locked, once published. Writers add their own notes, keywords, fields and values beside it.</p>
      <fieldset className="plpFieldset" disabled={presets.busy} aria-busy={presets.busy}>
        <div className="plpTools" role="toolbar" aria-label={`Actions for the ${label} element`}>
          <div className="plpToolGroup">
            <button
              type="button" className="plpBtn plpBtn--primary" disabled={status === 'live'}
              title={status === 'live' ? `Nothing has changed since v${card.published?.version}` : undefined}
              onClick={() => setPublishing(true)}
            >Publish v{card.nextVersion}</button>
            <button type="button" className="plpBtn" disabled={!canDiscard} onClick={() => ask({ kind: 'discard' })}><UndoIcon size={13} /> Discard changes</button>
            <button type="button" className="plpBtn" disabled={!card.published} onClick={() => void presets.unpublishElement(element)}><EyeOffIcon size={13} /> Unpublish</button>
            <span className="plpMenuAnchor" ref={menuRoot}>
              <button type="button" className="plpBtn" aria-expanded={versionsOpen} disabled={versions.length === 0} onClick={() => setVersionsOpen(o => !o)}><HistoryIcon size={13} /> Versions</button>
              {versionsOpen && <VersionsMenu entry={card} label={`the ${label} element`} onBring={bring} describe={describe} />}
            </span>
          </div>
        </div>
        <p className="plpStatus" role="status"><StatusBadge entry={card} /> {summary}</p>
        {presets.elementError && (
          <p className="plpErr" role="alert">
            {presets.elementError} <button type="button" className="plpLink" onClick={presets.clearElementError}>Dismiss</button>
          </p>
        )}
        {confirm && (
          <div className="plpConfirmBar" role="alertdialog" aria-label="Confirm">
            <span>{confirmText}</span>
            <span className="plpConfirmBtns">
              <button type="button" className="plpBtn plpBtn--small plpBtn--primary" onClick={runConfirm}>Confirm</button>
              <button type="button" className="plpBtn plpBtn--small" onClick={() => setConfirm(null)}>Cancel</button>
            </span>
          </div>
        )}
        <CardBody
          kind="category" card={card.draft} cardId={ROOT} ctx={ctx} who={label} noun="element"
          placeholder={`What ${label} is for. Writers see it above their own notes.`} fieldsNote="every plotline under the element takes them, locked"
          setsNote="each becomes a locked fieldset in every project's element"
        />
      </fieldset>
      {publishing && (
        <PublishDialog
          entry={card} label={`the ${label} element`} what="the card" onCancel={() => setPublishing(false)}
          note={<>Every project&rsquo;s {label} element gets this version, locked, the next time it opens. What writers added beside it stays.</>}
          onPublish={() => { setPublishing(false); void presets.publishElement(element) }}
        />
      )}
    </section>
  )
}
