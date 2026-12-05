import { useMemo, useState } from 'react'
import type { CreatorArea, CreatorCategory, CreatorPart, CreatorSlot } from '../../../../api/types'
import { CREATOR_AREAS, CREATOR_SLOTS } from '../../../../api/types'
import { SaveCluster } from '../../../../components/SaveCluster'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import { CheckIcon, ChevronDownIcon, ChevronRightIcon, CloseIcon, CopyIcon, CursorIcon, ExportIcon, FlipAcrossIcon, PlusIcon, SearchIcon, TrashIcon } from '../../../icons'
import { CreatorArt } from '../../writer/characters/creator/CreatorArt'
import { DEFAULT_TILE } from '../../writer/characters/creator/look'
import { HEAD_CROPS, partTileLook, tileCropOf } from '../../writer/characters/creator/tiles'
import { EditorStage, type StageView } from './EditorStage'
import {
  AREA_NAMES, FITS, GROUPS, LAYERS, PREVIEW_BODIES, SLOT_NAMES, STATUS_NAMES, categoryName, changeCount, copyOf, fitLook, followsText, layerName, newPart,
  partsByCategory, slotNote, stageLook, statusOf, statusText, writerTab,
} from './editorModel'
import { useCreatorEditor, type CreatorEditorState } from './useCreatorEditor'
import './creatorEditor.scss'

// AUI > Designer > Parts: the character creator's parts library (C4). The library on the left, by group and category, with each part's state (a draft, changed,
// or as published); the stage in the middle, the part on the admin's grey base body; and the part on the right: its name, category, layer, colour slot, shadow
// shapes and pinning, the fit check on other bodies and the tile writers will see. Edits save as a draft; Publish to writers gives writers the part (or all the
// changes) and Put back forgets a part's changes. The drawing tools (draw, points, pin, shadow) come with C4b and C4c.

// `startAt`: a part to open with (the design system's preview).
function CreatorEditor({ startAt = null }: { startAt?: string | null } = {}) {
  const editor = useCreatorEditor()
  const { ui } = useSettings()
  const [picked, setPicked] = useState<string | null>(startAt)
  const [shape, setShape] = useState<number | null>(null)
  const [view, setView] = useState<StageView>({ widths: true, joints: true, others: false, closeUp: false })
  const [bodyId, setBodyId] = useState('average')
  const { library, published, draft } = editor
  const part = library?.parts.find(p => p.id === picked) ?? null
  const body = (PREVIEW_BODIES.find(b => b.id === bodyId) ?? PREVIEW_BODIES[0]).body
  const look = useMemo(() => (library ? stageLook(library, part, body, view.others) : null), [library, part, body, view.others])

  if (editor.status === 'loading') return <p className="crEdNote" role="status">Loading the library…</p>
  if (editor.status === 'error' || !library || !published || !look) {
    return (
      <div className="crEdNote" role="alert">
        <p>{editor.loadError ?? 'The library could not be loaded.'}</p>
        <button type="button" className="crEdBtn" onClick={() => void editor.reload()}>Try again</button>
      </div>
    )
  }

  const pick = (id: string | null) => {
    setPicked(id)
    setShape(null)
    const p = library.parts.find(x => x.id === id)
    // A part of the head is drawn close up; the rest on the whole body.
    setView(v => ({ ...v, closeUp: !!p && p.area === 'head' }))
  }
  const status = part ? statusOf(draft, published, part.id) : null
  const changes = changeCount(draft)
  const edit = (change: Partial<CreatorPart>, text = false) => { if (part) editor.editPart({ ...part, ...change }, text) }

  return (
    <div className="crEd">
      <div className="crEdBar">
        <SaveCluster
          status={editor.saveStatus} onSave={() => { void editor.saveNow() }} scope=".crEd" history={editor.history}
          autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: editor.saveCountdown.nextSaveAt, wait: editor.saveCountdown.wait }}
        />
        <button
          type="button" className="crEdBtn crEdBtn--primary" disabled={editor.busy || !part || status === 'published' || (part?.shapes.length ?? 0) === 0}
          title={!part ? 'Pick a part to publish' : status === 'published' ? 'Published as it is' : part.shapes.length === 0 ? 'Draw a shape first' : `Publish ${part.name}: writers get it in the creator`}
          onClick={() => { if (part) void editor.publish({ parts: [part.id] }) }}
        >
          <ExportIcon size={16} />Publish to writers
        </button>
        <span className="crEdTitle">Character creator · the parts library</span>
        {part && status && <span className="crEdMuted">· {part.name} · {statusText(status)}</span>}
      </div>
      {editor.actionError && <p className="crEdFault" role="alert">{editor.actionError}</p>}
      <div className="crEdMain">
        <LibraryTree editor={editor} picked={picked} onPick={pick} changes={changes} />
        <div className="crEdStage">
          <EditorStage library={library} look={look} part={part} view={view} selectedShape={shape} onSelectShape={setShape} />
          {!part && <p className="crEdCallout">Pick a part in the library to see it on the base body, or make a new one with + in its category.</p>}
        </div>
        <aside className="crEdPanel" aria-label="Part">
          {part ? (
            <PartPanel
              editor={editor} part={part} status={status ?? 'published'} shape={shape} onShape={setShape} edit={edit} onPick={pick}
            />
          ) : <p className="crEdMuted crEdPad">No part picked.</p>}
        </aside>
      </div>
      <div className="crEdView" role="toolbar" aria-label="Stage">
        <button type="button" className="crEdTool" aria-pressed="true" aria-label="Select" title="Select: pick a shape of the part"><CursorIcon size={18} /></button>
        <button
          type="button" className="crEdTool" aria-pressed={part?.paired ?? false} aria-label="Mirror" disabled={!part}
          title={part?.paired ? 'Mirrored: the left side follows the right (turn off to draw one side only)' : 'Mirror: draw the right side and the left follows'}
          onClick={() => { if (part) edit({ paired: !part.paired }) }}
        ><FlipAcrossIcon size={18} /></button>
        <span className="crEdGap" />
        <span className="crEdMuted">Show</span>
        {([['widths', 'Widths'], ['joints', 'Joints'], ['others', 'Other parts'], ['closeUp', 'Close up']] as const).map(([k, name]) => (
          <button key={k} type="button" className="crEdChip" aria-pressed={view[k]} disabled={k === 'closeUp' && !part} onClick={() => setView(v => ({ ...v, [k]: !v[k] }))}>{name}</button>
        ))}
        <label className="crEdMuted crEdField">
          Preview body
          <select className="crEdSelect" value={bodyId} onChange={e => setBodyId(e.target.value)}>
            {PREVIEW_BODIES.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
      </div>
    </div>
  )
}

// ---- the library: groups, categories (with how many), and their parts ----
function LibraryTree({ editor, picked, onPick, changes }: { editor: CreatorEditorState; picked: string | null; onPick: (id: string | null) => void; changes: number }) {
  const { library, published, draft } = editor
  const [search, setSearch] = useState('')
  // The category of the part open at the start is open.
  const [open, setOpen] = useState<Set<CreatorCategory>>(() => new Set(library?.parts.filter(p => p.id === picked).map(p => p.category)))
  const byCategory = useMemo(() => (library ? partsByCategory(library, search) : new Map()), [library, search])
  if (!library || !published) return null
  const searching = search.trim() !== ''
  const toggle = (c: CreatorCategory) => setOpen(s => { const n = new Set(s); if (n.has(c)) n.delete(c); else n.add(c); return n })
  const add = (c: CreatorCategory) => {
    const p = newPart(library, c)
    editor.editPart(p)
    setOpen(s => new Set(s).add(c))
    onPick(p.id)
  }
  const removed = draft.removedParts.map(id => published.parts.find(p => p.id === id)).filter((p): p is CreatorPart => !!p)
  return (
    <aside className="crEdTree" aria-label="Library">
      <label className="crEdSearch">
        <SearchIcon size={16} />
        <input type="search" className="crEdInput" placeholder="Search the library" aria-label="Search the library" value={search} onChange={e => setSearch(e.target.value)} />
      </label>
      {changes > 0 && (
        <div className="crEdChanges" role="group" aria-label="Changes not published">
          <span className="crEdMuted">{changes === 1 ? '1 change' : `${changes} changes`} not published</span>
          <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.publish()}>Publish all</button>
          <button type="button" className="crEdBtn" disabled={editor.busy} title="Forget every change since the last publish" onClick={() => void editor.discard()}>Put all back</button>
        </div>
      )}
      {GROUPS.map(g => (
        <section key={g.id} className="crEdGroup" aria-label={g.name}>
          <h3 className="crEdGroupName">{g.name}</h3>
          <ul className="crEdList">
            {g.categories.map(c => {
              const parts: CreatorPart[] = byCategory.get(c.id) ?? []
              const expanded = searching ? parts.length > 0 : open.has(c.id)
              return (
                <li key={c.id}>
                  <div className="crEdCat">
                    <button type="button" className="crEdCatBtn" aria-expanded={expanded} onClick={() => toggle(c.id)}>
                      {expanded ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}
                      <span className="crEdCatName">{c.name}</span>
                      <span className="crEdCount">{parts.length}</span>
                    </button>
                    <button type="button" className="crEdIconBtn" aria-label={`New part in ${c.name}`} title={`New part in ${c.name}`} onClick={() => add(c.id)}><PlusIcon size={14} /></button>
                  </div>
                  {expanded && (
                    <ul className="crEdParts">
                      {parts.map(p => {
                        const st = statusOf(draft, published, p.id)
                        return (
                          <li key={p.id}>
                            <button type="button" className="crEdPart" aria-current={p.id === picked ? 'true' : undefined} onClick={() => onPick(p.id)}>
                              <span className="crEdPartName">{p.name}</span>
                              {st !== 'published' && <span className={`crEdTag crEdTag--${st}`}>{STATUS_NAMES[st]}</span>}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {removed.length > 0 && (
        <section className="crEdGroup" aria-label="Taken out">
          <h3 className="crEdGroupName">Taken out, not published</h3>
          <ul className="crEdParts">
            {removed.map(p => (
              <li key={p.id} className="crEdRemoved">
                <span className="crEdPartName">{p.name}</span>
                <button type="button" className="crEdBtn" disabled={editor.busy} title="Writers keep it" onClick={() => void editor.discard({ parts: [p.id] })}>Put back</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  )
}

// ---- the part: what it is, its colour, its shadow, its pinning, how it fits and its tile ----
function PartPanel({ editor, part, status, shape, onShape, edit, onPick }: {
  editor: CreatorEditorState
  part: CreatorPart
  status: ReturnType<typeof statusOf>
  shape: number | null
  onShape: (i: number | null) => void
  edit: (change: Partial<CreatorPart>, text?: boolean) => void
  onPick: (id: string | null) => void
}) {
  const [confirming, setConfirming] = useState(false)
  const library = editor.library
  if (!library) return null
  const shadows = part.shapes.map((s, i) => ({ s, i })).filter(x => x.s.tone === 'shadow')
  const pins = pinGroups(part)
  const crop = tileCropOf(part)
  const fitCrop = HEAD_CROPS.includes(crop) ? crop : 'figure'
  const layers = LAYERS.some(l => l.z === part.z) ? LAYERS : [...LAYERS, { z: part.z, name: layerName(part.z) }].sort((a, b) => a.z - b.z)
  const copy = () => { const c = copyOf(library, part); editor.editPart(c); onPick(c.id) }
  return (
    <div className="crEdPanelBody">
      <section className="crEdSec" aria-label="The part">
        <div className="crEdSecHead">
          <input className="crEdInput crEdName" aria-label="Part name" maxLength={60} value={part.name} onChange={e => edit({ name: e.target.value }, true)} />
          <span className={`crEdTag crEdTag--${status}`}>{STATUS_NAMES[status]}</span>
        </div>
        <label className="crEdRow"><span className="crEdLabel">Category</span>
          <select className="crEdSelect" value={part.category} onChange={e => edit({ category: e.target.value as CreatorCategory })}>
            {GROUPS.map(g => <optgroup key={g.id} label={g.name}>{g.categories.map(c => <option key={c.id} value={c.id}>{categoryName(c.id)}</option>)}</optgroup>)}
          </select>
        </label>
        <label className="crEdRow"><span className="crEdLabel">Layer</span>
          <select className="crEdSelect" value={String(part.z)} onChange={e => edit({ z: Number(e.target.value) })}>
            {layers.map(l => <option key={l.z} value={String(l.z)}>{l.name}</option>)}
          </select>
        </label>
        <div className="crEdTools">
          <button type="button" className="crEdBtn" onClick={copy}><CopyIcon size={14} />Duplicate</button>
          {confirming ? (
            <span className="crEdConfirm" role="group" aria-label={`Take out ${part.name}?`}>
              <span className="crEdMuted">{status === 'new' ? 'Delete this draft?' : 'Writers keep it until you publish.'}</span>
              <button type="button" className="crEdIconBtn" aria-label="Confirm take out" title="Take it out" onClick={() => { setConfirming(false); editor.removePart(part.id); onPick(null) }}><CheckIcon size={16} /></button>
              <button type="button" className="crEdIconBtn" aria-label="Cancel take out" title="Cancel" onClick={() => setConfirming(false)}><CloseIcon size={16} /></button>
            </span>
          ) : <button type="button" className="crEdBtn" onClick={() => setConfirming(true)}><TrashIcon size={14} />Take out</button>}
          {status === 'changed' && <button type="button" className="crEdBtn" disabled={editor.busy} title="Forget the changes: as published" onClick={() => void editor.discard({ parts: [part.id] })}>Put back</button>}
        </div>
      </section>
      <section className="crEdSec" aria-label="Colour">
        <h4 className="crEdSecT">Colour</h4>
        <label className="crEdRow"><span className="crEdLabel">Colour slot</span>
          <select className="crEdSelect" value={part.slot} onChange={e => edit({ slot: e.target.value as CreatorSlot })}>
            {CREATOR_SLOTS.map(s => <option key={s} value={s}>{SLOT_NAMES[s]}</option>)}
          </select>
        </label>
        <p className="crEdMuted">{slotNote(part.slot)}</p>
      </section>
      <section className="crEdSec" aria-label="Shadow">
        <h4 className="crEdSecT">Shadow</h4>
        {shadows.length === 0 ? <p className="crEdMuted">No shadow shapes yet.</p> : (
          <div className="crEdChips" role="group" aria-label="Shadow shapes">
            {shadows.map(({ s, i }, n) => (
              <button key={i} type="button" className="crEdChip" aria-pressed={shape === i} onClick={() => onShape(shape === i ? null : i)}>{s.name ?? `Shadow ${n + 1}`}</button>
            ))}
          </div>
        )}
        <p className="crEdMuted">One tone, drawn as shapes: the side away from the light, and where one part lies over another.</p>
      </section>
      <section className="crEdSec" aria-label="Pinning">
        <h4 className="crEdSecT">Pinning</h4>
        <label className="crEdRow"><span className="crEdLabel">Follows</span>
          <select className="crEdSelect" value={part.area} onChange={e => edit({ area: e.target.value as CreatorArea })}>
            {CREATOR_AREAS.map(a => <option key={a} value={a}>{AREA_NAMES[a]}</option>)}
          </select>
        </label>
        <p className="crEdMuted">{followsText(part)}</p>
        {pins.map(g => (
          <div key={g.target} className="crEdCard"><span>{g.count === 1 ? '1 point' : `${g.count} points`}</span><span className="crEdMuted">→ {g.target}</span></div>
        ))}
        <p className="crEdMuted">A part follows one body area; chosen points can be pinned to another where needed.</p>
      </section>
      <section className="crEdSec" aria-label="Check the fit">
        <h4 className="crEdSecT">Check the fit</h4>
        <div className="crEdFits">
          {FITS.map(f => (
            <figure key={f.id} className="crEdFit">
              <CreatorArt library={library} look={fitLook(part, f.body)} crop={fitCrop} label={`${part.name} on a ${f.name.toLowerCase()} body`} className="crEdFitPic" />
              <figcaption>{f.name}</figcaption>
            </figure>
          ))}
        </div>
      </section>
      <section className="crEdSec" aria-label="Writers’ tile">
        <h4 className="crEdSecT">Writers’ tile</h4>
        {part.category === 'body' ? <p className="crEdMuted">A part of the base body has no tile: every character has it.</p> : (
          <div className="crEdTileRow">
            <CreatorArt library={library} look={partTileLook(library, part)} crop={crop} label={`${part.name}, as writers see its tile`} className="crEdTile" tile={DEFAULT_TILE} />
            <p className="crEdMuted">Made from the part on the starter character. Publish adds it to the writers’ {writerTab(part.category)} tab{part.shapes.length === 0 ? ', once it has a shape' : ''}.</p>
          </div>
        )}
      </section>
    </div>
  )
}

// The part's pinned points, by where they are pinned ("3 points → Thigh").
function pinGroups(part: CreatorPart): Array<{ target: string; count: number }> {
  const counts = new Map<string, number>()
  for (const s of part.shapes) {
    for (const pin of Object.values(s.pins ?? {})) {
      const target = 'landmark' in pin ? `the face (${pin.landmark})` : AREA_NAMES[pin.area]
      counts.set(target, (counts.get(target) ?? 0) + 1)
    }
  }
  return [...counts].map(([target, count]) => ({ target, count }))
}

export default CreatorEditor
