import { useMemo, useState } from 'react'
import type { CreatorArea, CreatorCategory, CreatorPart, CreatorSlot } from '../../../../api/types'
import { CREATOR_AREAS, CREATOR_SLOTS } from '../../../../api/types'
import { SaveCluster } from '../../../../components/SaveCluster'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import {
  BrushIcon, CheckIcon, ChevronDownIcon, ChevronRightIcon, ChevronUpIcon, CloseIcon, CopyIcon, CursorIcon, ExportIcon, FlipAcrossIcon, PencilIcon, PinIcon, PlusIcon,
  PolygonIcon, SearchIcon, TrashIcon,
} from '../../../icons'
import { CreatorArt } from '../../writer/characters/creator/CreatorArt'
import { pointsOf } from '../../writer/characters/creator/garment'
import { DEFAULT_TILE } from '../../writer/characters/creator/look'
import { layoutOf, type Layout } from '../../writer/characters/creator/render'
import { HEAD_CROPS, partTileLook, tileCropOf } from '../../writer/characters/creator/tiles'
import {
  LANDMARK_NAMES, followArea, landmarkName, moveShape, moveToArea, pinGroups, pinPoints, removePoint, removeShape, setShape, toggleCorner, unpinGroup, unpinPoints,
  type PinTarget,
} from './drawModel'
import { EditorStage, type StageTool, type StageView } from './EditorStage'
import {
  AREA_NAMES, FITS, GROUPS, LAYERS, PREVIEW_BODIES, SLOT_NAMES, STATUS_NAMES, categoryName, changeCount, copyOf, fitLook, followsText, layerName, newPart,
  changedIds, partsByCategory, pickOf, slotNote, stageLook, statusOf, statusText, writerTab,
} from './editorModel'
import type { CreatorEditorState } from './useCreatorEditor'
import './creatorEditor.scss'

// AUI > Designer > Parts: the character creator's parts library (C4). The library on the left, by group and category, with each part's state (a draft, changed,
// or as published); the stage in the middle, the part on the admin's grey base body; and the part on the right: its name, category, layer, colour slot, shadow
// shapes and pinning, the fit check on other bodies and the tile writers will see. Edits save as a draft; Publish to writers gives writers the part (or all the
// changes) and Put back forgets a part's changes. The stage's tools (C4b): Select, Draw, Points and Shadow, and Mirror; a shape picked shows its own section
// (name, tone, the area it is drawn in, its colour, its order, its points). The Pin tool (C4c) chooses points of the shape picked, and the Pinning section pins them
// to another area or a face landmark, or lets them go.

const TOOLS: Array<{ id: StageTool; name: string; title: string; Icon: typeof CursorIcon }> = [
  { id: 'select', name: 'Select', title: 'Select: pick a shape of the part, and drag it to move it', Icon: CursorIcon },
  { id: 'draw', name: 'Draw', title: 'Draw: click the points of a new shape (Shift for a corner); click the first point, press Enter or double-click to close it', Icon: PencilIcon },
  { id: 'points', name: 'Points', title: 'Points: drag the points of the shape picked; double-click one for a corner; + puts one in; Delete takes the one picked out', Icon: PolygonIcon },
  { id: 'pin', name: 'Pin', title: 'Pin: click points of the shape picked to choose them, then pin them in the panel to another area or the face', Icon: PinIcon },
  { id: 'shadow', name: 'Shadow', title: 'Shadow: draw a shape of the shadow tone, as with Draw', Icon: BrushIcon },
]

// The Parts tab of the Designer (DesignerConsole.tsx holds the editor's one state). `startAt`: a part to open with (the design system's preview).
export function PartsEditor({ editor, startAt = null }: { editor: CreatorEditorState; startAt?: string | null }) {
  const { ui } = useSettings()
  const [picked, setPicked] = useState<string | null>(startAt)
  const [shape, setShapeIndex] = useState<number | null>(null)
  const [point, setPoint] = useState<number | null>(null)
  const [chosen, setChosen] = useState<number[]>([])
  const [tool, setTool] = useState<StageTool>('select')
  const [drawOn, setDrawOn] = useState<CreatorArea | ''>('')
  const [view, setView] = useState<StageView>({ widths: true, joints: true, others: false, closeUp: false })
  const [bodyId, setBodyId] = useState('average')
  const { library, published, draft } = editor
  const part = library?.parts.find(p => p.id === picked) ?? null
  const body = (PREVIEW_BODIES.find(b => b.id === bodyId) ?? PREVIEW_BODIES[0]).body
  const look = useMemo(() => (library ? stageLook(library, part, body, view.others) : null), [library, part, body, view.others])
  const layout = useMemo(() => (library && look ? layoutOf(library, look) : null), [library, look])
  const pickShape = (i: number | null) => { setShapeIndex(i); setPoint(null); setChosen([]) }

  if (editor.status === 'loading') return <p className="crEdNote" role="status">Loading the library…</p>
  if (editor.status === 'error' || !library || !published || !look || !layout) {
    return (
      <div className="crEdNote" role="alert">
        <p>{editor.loadError ?? 'The library could not be loaded.'}</p>
        <button type="button" className="crEdBtn" onClick={() => void editor.reload()}>Try again</button>
      </div>
    )
  }

  const pick = (id: string | null) => {
    setPicked(id)
    pickShape(null)
    setDrawOn('')
    const p = library.parts.find(x => x.id === id)
    // A part of the head is drawn close up; the rest on the whole body.
    setView(v => ({ ...v, closeUp: !!p && p.area === 'head' }))
  }
  const status = part ? statusOf(draft, published, part.id) : null
  const changes = changeCount(draft, ['parts'])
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
          <EditorStage
            library={library} look={look} part={part} view={view} tool={tool} drawOn={drawOn || undefined}
            selectedShape={shape} onSelectShape={pickShape} selectedPoint={point} onSelectPoint={setPoint} chosen={chosen} onChoose={setChosen}
            onChange={p => editor.editPart(p)}
          />
          {!part && <p className="crEdCallout">Pick a part in the library to see it on the base body, or make a new one with + in its category.</p>}
        </div>
        <aside className="crEdPanel" aria-label="Part">
          {part ? (
            <PartPanel
              editor={editor} part={part} status={status ?? 'published'} shape={shape} onShape={pickShape} edit={edit} onPick={pick}
              layout={layout} point={point} onPoint={setPoint} onDraw={t => { setTool(t); pickShape(null) }} tool={tool} chosen={chosen} onChoose={setChosen}
            />
          ) : <p className="crEdMuted crEdPad">No part picked.</p>}
        </aside>
      </div>
      <div className="crEdView" role="toolbar" aria-label="Stage">
        {TOOLS.map(t => (
          <button
            key={t.id} type="button" className="crEdTool" aria-pressed={tool === t.id} aria-label={t.name} title={t.title} disabled={!part && t.id !== 'select'}
            onClick={() => { setTool(t.id); setChosen([]) }}
          ><t.Icon size={18} /></button>
        ))}
        <button
          type="button" className="crEdTool" aria-pressed={part?.paired ?? false} aria-label="Mirror" disabled={!part}
          title={part?.paired ? 'Mirrored: the left side follows the right (turn off to draw one side only)' : 'Mirror: draw the right side and the left follows'}
          onClick={() => { if (part) edit({ paired: !part.paired }) }}
        ><FlipAcrossIcon size={18} /></button>
        {part && (tool === 'draw' || tool === 'shadow') && (
          <label className="crEdMuted crEdField">
            Draw on
            <select className="crEdSelect" value={drawOn || part.area} onChange={e => setDrawOn(e.target.value as CreatorArea)}>
              {CREATOR_AREAS.map(a => <option key={a} value={a}>{AREA_NAMES[a]}{a === part.area ? ' (the part’s)' : ''}</option>)}
            </select>
          </label>
        )}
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
          <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.publish(pickOf('parts', changedIds('parts', draft)))}>Publish all</button>
          <button type="button" className="crEdBtn" disabled={editor.busy} title="Forget every change to the parts since the last publish" onClick={() => void editor.discard(pickOf('parts', changedIds('parts', draft)))}>Put all back</button>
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
function PartPanel({ editor, part, status, shape, onShape, edit, onPick, layout, point, onPoint, onDraw, tool, chosen, onChoose }: {
  editor: CreatorEditorState
  part: CreatorPart
  status: ReturnType<typeof statusOf>
  shape: number | null
  onShape: (i: number | null) => void
  edit: (change: Partial<CreatorPart>, text?: boolean) => void
  onPick: (id: string | null) => void
  layout: Layout
  point: number | null
  onPoint: (i: number | null) => void
  onDraw: (tool: StageTool) => void
  tool: StageTool
  chosen: number[]
  onChoose: (indices: number[]) => void
}) {
  const [confirming, setConfirming] = useState(false)
  const library = editor.library
  if (!library) return null
  const shadows = part.shapes.map((s, i) => ({ s, i })).filter(x => x.s.tone === 'shadow')
  const pins = pinGroups(part, a => AREA_NAMES[a])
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
        {part.made === 'hand' && <p className="crEdMuted">The hand is made, not drawn: a palm and five fingers, bent as each pose’s hand shape says. A shape drawn here goes over it.</p>}
        {part.shapes.some(s => s.hug) && (
          <p className="crEdMuted">
            Made from what it covers: {pointsOf(part)} points. A line between two points of its shapes runs along the body, so it fits every body, and its bands of shadow are made, not drawn.
            {part.cloth ? ` Its cloth is ${part.cloth}.` : ''}
          </p>
        )}
      </section>
      {shape !== null && part.shapes[shape] && (
        <ShapeSection part={part} index={shape} layout={layout} point={point} onPoint={onPoint} onShape={onShape} change={p => editor.editPart(p)} rename={p => editor.editPart(p, true)} />
      )}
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
        <div className="crEdChips" role="group" aria-label="Shadow shapes">
          {shadows.map(({ s, i }, n) => (
            <button key={i} type="button" className="crEdChip" aria-pressed={shape === i} onClick={() => onShape(shape === i ? null : i)}>{s.name ?? `Shadow ${n + 1}`}</button>
          ))}
          <button type="button" className="crEdChip" title="Draw a shape of the shadow tone on the stage" onClick={() => onDraw('shadow')}><PlusIcon size={12} />Draw</button>
        </div>
        <p className="crEdMuted">One tone, drawn as shapes: the side away from the light, and where one part lies over another.</p>
      </section>
      <section className="crEdSec" aria-label="Pinning">
        <h4 className="crEdSecT">Pinning</h4>
        <label className="crEdRow"><span className="crEdLabel">Follows</span>
          <select className="crEdSelect" value={part.area} onChange={e => editor.editPart(followArea(part, e.target.value as CreatorArea, layout))}>
            {CREATOR_AREAS.map(a => <option key={a} value={a}>{AREA_NAMES[a]}</option>)}
          </select>
        </label>
        <p className="crEdMuted">{followsText(part)}</p>
        {pins.map(g => (
          <div key={g.key} className="crEdCard">
            <span>{g.points.length === 1 ? '1 point' : `${g.points.length} points`}</span>
            <span className="crEdMuted crEdGap">→ {g.name}</span>
            <button type="button" className="crEdBtn" aria-label={`Unpin the points pinned to ${g.name}`} title="Let them go: they stay where they are, following the part" onClick={() => editor.editPart(unpinGroup(part, g, layout))}>Unpin</button>
          </div>
        ))}
        {tool === 'pin' && <PinRow part={part} shape={shape} chosen={chosen} onChoose={onChoose} layout={layout} change={p => editor.editPart(p)} />}
        <p className="crEdMuted">A part follows one body area; chosen points can be pinned to another where needed{tool === 'pin' ? '' : ' (the Pin tool)'}.</p>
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

// ---- the shape picked: its name, tone, area, colour and order, and the point picked ----
function ShapeSection({ part, index, layout, point, onPoint, onShape, change, rename }: {
  part: CreatorPart; index: number; layout: Layout; point: number | null
  onPoint: (i: number | null) => void; onShape: (i: number | null) => void
  change: (p: CreatorPart) => void; rename: (p: CreatorPart) => void
}) {
  const shape = part.shapes[index]
  const area = shape.area ?? part.area
  const p = point !== null ? shape.points[point] : undefined
  const fallback = shape.tone === 'shadow' ? `Shadow ${part.shapes.slice(0, index + 1).filter(s => s.tone === 'shadow').length}` : `Shape ${index + 1}`
  return (
    <section className="crEdSec crEdSec--shape" aria-label="Shape">
      <div className="crEdSecHead">
        <h4 className="crEdSecT">Shape {index + 1} of {part.shapes.length}</h4>
        <button type="button" className="crEdIconBtn" aria-label="Let the shape go" title="Let the shape go" onClick={() => onShape(null)}><CloseIcon size={14} /></button>
      </div>
      <input
        className="crEdInput" aria-label="Shape name" maxLength={40} placeholder={fallback} value={shape.name ?? ''}
        onChange={e => rename(setShape(part, index, e.target.value ? { ...shape, name: e.target.value } : (({ name: _n, ...rest }) => rest)(shape)))}
      />
      <div className="crEdRow"><span className="crEdLabel">Tone</span>
        <div className="crEdChips" role="group" aria-label="Tone">
          {(['base', 'shadow'] as const).map(t => (
            <button key={t} type="button" className="crEdChip" aria-pressed={shape.tone === t} onClick={() => change(setShape(part, index, { ...shape, tone: t }))}>{t === 'base' ? 'Base' : 'Shadow'}</button>
          ))}
        </div>
      </div>
      <label className="crEdRow"><span className="crEdLabel">Drawn on</span>
        <select className="crEdSelect" value={area} onChange={e => change(moveToArea(part, index, e.target.value as CreatorArea, layout))}>
          {CREATOR_AREAS.map(a => <option key={a} value={a}>{AREA_NAMES[a]}{a === part.area ? ' (the part’s)' : ''}</option>)}
        </select>
      </label>
      <label className="crEdRow"><span className="crEdLabel">Colour</span>
        <select
          className="crEdSelect" value={shape.slot ?? ''}
          onChange={e => change(setShape(part, index, e.target.value ? { ...shape, slot: e.target.value as CreatorSlot } : (({ slot: _s, ...rest }) => rest)(shape)))}
        >
          <option value="">The part’s ({SLOT_NAMES[part.slot].toLowerCase()})</option>
          {CREATOR_SLOTS.filter(s => s !== part.slot).map(s => <option key={s} value={s}>{SLOT_NAMES[s]}</option>)}
        </select>
      </label>
      <div className="crEdTools">
        <button type="button" className="crEdBtn" disabled={index === part.shapes.length - 1} title="Draw it over the next shape" onClick={() => { change(moveShape(part, index, 1)); onShape(index + 1) }}><ChevronUpIcon size={14} />Forward</button>
        <button type="button" className="crEdBtn" disabled={index === 0} title="Draw it under the shape before" onClick={() => { change(moveShape(part, index, -1)); onShape(index - 1) }}><ChevronDownIcon size={14} />Back</button>
        <button type="button" className="crEdBtn" onClick={() => { change(removeShape(part, index)); onShape(null) }}><TrashIcon size={14} />Delete shape</button>
      </div>
      <p className="crEdMuted">{shape.points.length} points{p ? ` · point ${point! + 1} picked` : ''}. Pick one with the Points tool.</p>
      {p && point !== null && (
        <div className="crEdTools" role="group" aria-label={`Point ${point + 1}`}>
          <button type="button" className="crEdChip" aria-pressed={p[2] === 1} title="The outline turns sharply at a corner, and curves through a smooth point" onClick={() => change(toggleCorner(part, index, point))}>Corner</button>
          <button type="button" className="crEdBtn" disabled={shape.points.length <= 3} title={shape.points.length <= 3 ? 'A shape keeps at least three points' : 'Take the point out'} onClick={() => { change(removePoint(part, index, point)); onPoint(null) }}>Delete point</button>
        </div>
      )}
    </section>
  )
}

// How much a point pinned to a landmark follows it: pinned (all its move, at an offset) or, where it is drawn, by part of its move (a follow pin, C5b).
const FOLLOW_WEIGHTS: Array<{ value: string; label: string }> = [
  { value: '', label: 'All of it (pinned)' }, { value: '0.75', label: 'Three quarters' }, { value: '0.5', label: 'Half' }, { value: '0.25', label: 'A quarter' },
]

// ---- the Pin tool's row: the points chosen, where to pin them, and Pin or Unpin ----
function PinRow({ part, shape, chosen, onChoose, layout, change }: {
  part: CreatorPart; shape: number | null; chosen: number[]; onChoose: (indices: number[]) => void; layout: Layout; change: (p: CreatorPart) => void
}) {
  const s = shape !== null ? part.shapes[shape] : undefined
  const own = s ? s.area ?? part.area : part.area
  const [target, setTarget] = useState('')
  const [weight, setWeight] = useState('')
  if (!s || shape === null) return <p className="crEdMuted crEdPinHint">Pick a shape, then click its points to choose them.</p>
  const value = target || `area:${CREATOR_AREAS.find(a => a !== own) ?? 'torso'}`
  const parsed: PinTarget = value.startsWith('landmark:') ? { landmark: value.slice(9) } : { area: value.slice(5) as CreatorArea }
  const pinnedChosen = chosen.filter(i => s.pins?.[String(i)])
  return (
    <div className="crEdPinRow" role="group" aria-label="Pin the points chosen">
      <span className="crEdMuted">{chosen.length === 0 ? 'No points chosen: click them on the stage.' : chosen.length === 1 ? '1 point chosen' : `${chosen.length} points chosen`}</span>
      <label className="crEdRow"><span className="crEdLabel">Pin to</span>
        <select className="crEdSelect" value={value} onChange={e => setTarget(e.target.value)}>
          <optgroup label="Body areas">{CREATOR_AREAS.filter(a => a !== own).map(a => <option key={a} value={`area:${a}`}>{AREA_NAMES[a]}</option>)}</optgroup>
          <optgroup label="The face (moves with the expression)">{Object.keys(LANDMARK_NAMES).map(id => <option key={id} value={`landmark:${id}`}>{landmarkName(id)}</option>)}</optgroup>
        </select>
      </label>
      {'landmark' in parsed && (
        <label className="crEdRow"><span className="crEdLabel">Follows by</span>
          <select className="crEdSelect" value={weight} onChange={e => setWeight(e.target.value)}>
            {FOLLOW_WEIGHTS.map(w => <option key={w.value} value={w.value}>{w.label}</option>)}
          </select>
        </label>
      )}
      <div className="crEdTools">
        <button type="button" className="crEdBtn crEdBtn--primary" disabled={chosen.length === 0} onClick={() => {
          change(pinPoints(part, shape, chosen, parsed, layout, 'landmark' in parsed && weight ? Number(weight) : undefined)); onChoose([])
        }}><PinIcon size={14} />Pin</button>
        <button type="button" className="crEdBtn" disabled={pinnedChosen.length === 0} title="Let the chosen points go: they stay where they are" onClick={() => { change(unpinPoints(part, shape, pinnedChosen, layout)); onChoose([]) }}>Unpin</button>
        <button type="button" className="crEdBtn" onClick={() => onChoose(s.points.map((_, i) => i))}>Choose all</button>
      </div>
    </div>
  )
}

