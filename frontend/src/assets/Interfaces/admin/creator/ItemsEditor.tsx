import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { CreatorItemPicture, ItemKind } from '../../../../api/types'
import { SaveCluster } from '../../../../components/SaveCluster'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import {
  BrushIcon, CheckIcon, ChevronDownIcon, ChevronUpIcon, CloseIcon, CopyIcon, CursorIcon, ExportIcon, FlipAcrossIcon, PencilIcon, PlusIcon, PolygonIcon, SearchIcon, TrashIcon,
} from '../../../icons'
import { outline, type OutlinePoint } from '../../writer/characters/creator/geometry'
import { ItemArt } from '../../writer/characters/creator/ItemArt'
import { ITEM_BOX, itemColour, renderItem } from '../../writer/characters/creator/renderItem'
import { ReorderList } from '../plan/ReorderList'
import { STATUS_NAMES, changedIds, statusIn, statusText } from './editorModel'
import {
  addColour, addItemShape, addKind, copyOfItemPicture, editItemShape, insertItemPoint, kindName, mirrorItemShape, moveItemPoint, moveItemShape, moveKind, moveShapeInOrder,
  newItemPicture, ownColour, picturesOfKind, removeColour, removeItemPoint, removeItemShape, removeKind, renameKind, searchPictures, shapeColourText, shapeName, snapped,
  strayPictures, toggleItemCorner, type SquarePt,
} from './itemPictureModel'
import type { CreatorEditorState } from './useCreatorEditor'
import './creatorEditor.scss'

// AUI > Designer > Items (C4d): the pictures items are drawn with, and the list of item kinds writers choose from. On the left the kinds in their order (drag a
// grip to move one; rename, take off, add), each with how many pictures it has, and the pictures of the kind picked (or those found). The stage is the picture's
// square, a grid in tenths: Select picks a shape and drags it, Draw and Shadow put down a new one's points (Shift for a corner), Points drags, puts in and takes
// out points, and Mirror copies the shape picked flipped across the middle. On the right the picture: its name, its kind, the colours writers pick from (the
// first its own), its shapes (each the item's colour or a fixed one, base or shadow), and the sizes it is shown at. Saved in the Designer's one draft, published
// one by one; the list of kinds is published with Publish all or on its own.

type Tool = 'select' | 'draw' | 'points' | 'shadow'
const TOOLS: Array<{ id: Tool; name: string; title: string; Icon: typeof CursorIcon }> = [
  { id: 'select', name: 'Select', title: 'Select: pick a shape, and drag it to move it (the arrow keys move it too)', Icon: CursorIcon },
  { id: 'draw', name: 'Draw', title: 'Draw: click the points of a new shape (Shift for a corner); click the first point, press Enter or double-click to close it', Icon: PencilIcon },
  { id: 'points', name: 'Points', title: 'Points: drag the points of the shape picked; double-click one for a corner; + puts one in; Delete takes the one picked out', Icon: PolygonIcon },
  { id: 'shadow', name: 'Shadow', title: 'Shadow: draw a shape of the shadow tone, as with Draw', Icon: BrushIcon },
]
// The sizes a picture is shown at: the open item, the library, a scene's list, the Draft's chips.
const SIZES = [132, 52, 40, 20]
const STRAY = ''

export function ItemsEditor({ editor, startAt = null }: { editor: CreatorEditorState; startAt?: string | null }) {
  const { ui } = useSettings()
  const { library, published, draft, kinds } = editor
  const first = library?.items.find(i => i.id === startAt) ?? library?.items.find(i => i.kind === kinds[0]?.id) ?? library?.items[0]
  const [picked, setPicked] = useState<string | null>(first?.id ?? null)
  const [kind, setKind] = useState<string>(first?.kind ?? kinds[0]?.id ?? STRAY)
  const [search, setSearch] = useState('')
  const [tool, setTool] = useState<Tool>('select')
  const [shape, setShape] = useState<number | null>(null)
  const [point, setPoint] = useState<number | null>(null)
  const [grid, setGrid] = useState(true)
  const [snap, setSnap] = useState(true)
  const [preview, setPreview] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  useEffect(() => { setShape(null); setPoint(null); setConfirming(false); setPreview(null) }, [picked])
  if (!library || !published) return null
  const pic = library.items.find(i => i.id === picked) ?? null
  const status = pic ? statusIn('items', draft, published, pic.id) : null
  const changes = changedIds('items', draft).length + (draft.kinds ? 1 : 0)
  const edit = (next: CreatorItemPicture, text = false) => editor.editItem(next, text)
  const open = (p: CreatorItemPicture) => { setPicked(p.id); if (kinds.some(k => k.id === p.kind)) setKind(p.kind); else setKind(STRAY) }
  const add = (p: CreatorItemPicture) => { edit(p); open(p) }
  const removed = draft.removedItems.map(id => published.items.find(i => i.id === id)).filter((i): i is CreatorItemPicture => !!i)
  const colour = pic && preview && pic.colors.includes(preview) ? preview : null
  const pickShape = (i: number | null) => { setShape(i); setPoint(null) }

  return (
    <div className="crEd crEdItems">
      <div className="crEdBar">
        <SaveCluster
          status={editor.saveStatus} onSave={() => { void editor.saveNow() }} scope=".crEd" history={editor.history}
          autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: editor.saveCountdown.nextSaveAt, wait: editor.saveCountdown.wait }}
        />
        <button
          type="button" className="crEdBtn crEdBtn--primary" disabled={editor.busy || !pic || status === 'published'}
          title={!pic ? 'No picture picked' : status === 'published' ? 'Published as it is' : `Publish ${pic.name}: writers get it in an item’s picture tiles`}
          onClick={() => { if (pic) void editor.publish({ items: [pic.id] }) }}
        ><ExportIcon size={16} />Publish to writers</button>
        <span className="crEdTitle">Character creator · item pictures</span>
        {pic && status && <span className="crEdMuted">· {pic.name} · {statusText(status)}</span>}
      </div>
      {editor.actionError && <p className="crEdFault" role="alert">{editor.actionError}</p>}
      <div className="crEdMain crEdMain--items">
        <KindsSide
          editor={editor} kind={kind} onKind={k => { setKind(k); setSearch('') }} search={search} onSearch={setSearch} picked={pic?.id ?? null} onOpen={open}
          onNew={k => add(newItemPicture(library, k))} changes={changes} removed={removed}
        />
        <div className="crEdStage crEdStage--square">
          {pic ? (
            <ItemStage
              pic={pic} colour={colour} tool={tool} snap={snap} grid={grid} selectedShape={shape} onSelectShape={pickShape} selectedPoint={point} onSelectPoint={setPoint}
              onChange={next => edit(next)}
            />
          ) : <p className="crEdCallout">Pick a picture on the left, or make a new one with New picture.</p>}
        </div>
        <aside className="crEdPanel" aria-label="Picture">
          {pic && status ? (
            <div className="crEdPanelBody">
              <section className="crEdSec" aria-label="The picture">
                <div className="crEdSecHead">
                  <input className="crEdInput crEdName" aria-label="Picture name" maxLength={60} value={pic.name} onChange={e => edit({ ...pic, name: e.target.value }, true)} />
                  <span className={`crEdTag crEdTag--${status}`}>{STATUS_NAMES[status]}</span>
                </div>
                <label className="crEdRow"><span className="crEdLabel">Kind</span>
                  <select className="crEdSelect" value={pic.kind} onChange={e => { edit({ ...pic, kind: e.target.value }); setKind(e.target.value) }}>
                    {kinds.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
                    {!kinds.some(k => k.id === pic.kind) && <option value={pic.kind}>{kindName(kinds, pic.kind)}</option>}
                  </select>
                </label>
                <p className="crEdMuted">Offered first for an item of this kind; any picture can be picked.</p>
                <div className="crEdTools">
                  <button type="button" className="crEdBtn" onClick={() => add(copyOfItemPicture(library, pic))}><CopyIcon size={14} />Duplicate</button>
                  {confirming ? (
                    <span className="crEdConfirm" role="group" aria-label={`Take out ${pic.name}?`}>
                      <span className="crEdMuted">{status === 'new' ? 'Delete this draft?' : 'Writers keep it until you publish; items keep it.'}</span>
                      <button type="button" className="crEdIconBtn" aria-label="Confirm take out" onClick={() => { setConfirming(false); editor.removeEntry('items', pic.id); setPicked(null) }}><CheckIcon size={16} /></button>
                      <button type="button" className="crEdIconBtn" aria-label="Cancel take out" onClick={() => setConfirming(false)}><CloseIcon size={16} /></button>
                    </span>
                  ) : <button type="button" className="crEdBtn" onClick={() => setConfirming(true)}><TrashIcon size={14} />Take out</button>}
                  {status === 'changed' && <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.discard({ items: [pic.id] })}>Put back</button>}
                </div>
              </section>
              <ColoursSection pic={pic} preview={colour} onPreview={setPreview} edit={edit} />
              <ShapesSection pic={pic} shape={shape} onShape={pickShape} edit={edit} />
              <section className="crEdSec" aria-label="Sizes">
                <h4 className="crEdSecT">Sizes</h4>
                <div className="crEdSizes">
                  {SIZES.map(s => (
                    <figure key={s} className="crEdSize">
                      <ItemArt picture={pic} colour={colour} label={`${pic.name} at ${s} pixels`} size={s} className="crEdSizePic" />
                      <figcaption>{s}</figcaption>
                    </figure>
                  ))}
                </div>
                <p className="crEdMuted">The open item, the library, a scene’s list, the Draft’s chips.</p>
              </section>
              <section className="crEdSec" aria-label="Writers’ tiles">
                <h4 className="crEdSecT">Writers’ tiles</h4>
                <p className="crEdMuted">Publish adds it to an item’s picture tiles, under {kindName(kinds, pic.kind)}. Writers never see a draft.</p>
              </section>
            </div>
          ) : <p className="crEdMuted crEdPad">No picture picked.</p>}
        </aside>
      </div>
      <div className="crEdView" role="toolbar" aria-label="Stage">
        {TOOLS.map(t => (
          <button
            key={t.id} type="button" className="crEdTool" aria-pressed={tool === t.id} aria-label={t.name} title={t.title} disabled={!pic && t.id !== 'select'}
            onClick={() => setTool(t.id)}
          ><t.Icon size={18} /></button>
        ))}
        <button
          type="button" className="crEdTool" aria-label="Mirror" disabled={!pic || shape === null} title="Mirror: a copy of the shape picked, flipped across the middle of the square"
          onClick={() => { if (pic && shape !== null) { edit(mirrorItemShape(pic, shape)); pickShape(shape + 1) } }}
        ><FlipAcrossIcon size={18} /></button>
        <span className="crEdGap" />
        <span className="crEdMuted">Show</span>
        <button type="button" className="crEdChip" aria-pressed={grid} onClick={() => setGrid(g => !g)}>Grid</button>
        <button type="button" className="crEdChip" aria-pressed={snap} onClick={() => setSnap(s => !s)}>Snap to tenths</button>
        {pic && (
          <span className="crEdField" role="group" aria-label="Preview in">
            <span className="crEdMuted">Preview in</span>
            {pic.colors.map(c => (
              <button
                key={c} type="button" className="crEdSwatch crEdSwatch--small" style={{ background: c }} aria-label={`Preview in ${c}`} aria-pressed={itemColour(pic, colour) === c}
                onClick={() => setPreview(c)}
              />
            ))}
          </span>
        )}
      </div>
    </div>
  )
}

// ---- the left: the kinds in order, the pictures of the one picked (or those found), and what is taken out ----
function KindsSide({ editor, kind, onKind, search, onSearch, picked, onOpen, onNew, changes, removed }: {
  editor: CreatorEditorState; kind: string; onKind: (id: string) => void; search: string; onSearch: (text: string) => void; picked: string | null
  onOpen: (p: CreatorItemPicture) => void; onNew: (kind: string) => void; changes: number; removed: CreatorItemPicture[]
}) {
  const { library, draft, kinds } = editor
  const current = kinds.find(k => k.id === kind)
  const [name, setName] = useState(current?.name ?? '')
  useEffect(() => { setName(current?.name ?? '') }, [current?.id, current?.name])
  const nameInput = useRef<HTMLInputElement | null>(null)
  if (!library) return null
  const strays = strayPictures(library, kinds)
  const searching = search.trim() !== ''
  const shown = searching ? searchPictures(library, search) : kind === STRAY ? strays : picturesOfKind(library, kind)
  const setKinds = (next: ItemKind[]) => editor.editKinds(next)
  const nameTaken = kinds.some(k => k.id !== kind && k.name.toLowerCase() === name.trim().toLowerCase())
  const rename = () => { if (current && name.trim() && !nameTaken) setKinds(renameKind(kinds, current.id, name)) }
  const title = searching ? 'Found' : kind === STRAY ? 'Not in the list' : current?.name ?? ''
  return (
    <aside className="crEdTree" aria-label="Item kinds">
      {changes > 0 && (
        <div className="crEdChanges" role="group" aria-label="Changes not published">
          <span className="crEdMuted">{changes === 1 ? '1 change' : `${changes} changes`} to the pictures and kinds not published</span>
          <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.publish({ items: changedIds('items', draft), kinds: true })}>Publish all</button>
          <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.discard({ items: changedIds('items', draft), kinds: true })}>Put all back</button>
        </div>
      )}
      <label className="crEdSearch">
        <SearchIcon size={16} />
        <input className="crEdInput" type="search" placeholder="Search the pictures" aria-label="Search the pictures" value={search} onChange={e => onSearch(e.target.value)} />
      </label>
      <section className="crEdGroup" aria-label="The kinds">
        <h3 className="crEdGroupName">Item kinds <span className="crEdCount">{kinds.length}</span></h3>
        <ReorderList
          items={kinds} className="crEdKinds" label={k => k.name} onMove={(id, before) => setKinds(moveKind(kinds, id, before))}
          render={(k, grip) => (
            <div className="crEdKind">
              {grip}
              <button type="button" className="crEdPart" aria-current={!searching && k.id === kind ? 'true' : undefined} onClick={() => onKind(k.id)}>
                <span className="crEdPartName">{k.name}</span>
                <span className="crEdCount">{picturesOfKind(library, k.id).length}</span>
              </button>
            </div>
          )}
        />
        {strays.length > 0 && (
          <button type="button" className="crEdPart crEdPart--stray" aria-current={!searching && kind === STRAY ? 'true' : undefined} onClick={() => onKind(STRAY)}>
            <span className="crEdPartName">Not in the list</span>
            <span className="crEdCount">{strays.length}</span>
          </button>
        )}
        {draft.kinds && (
          <div className="crEdChanges" role="group" aria-label="The list changed">
            <span className="crEdMuted">The list is changed, not published</span>
            <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.publish({ kinds: true })}>Publish the list</button>
            <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.discard({ kinds: true })}>Put it back</button>
          </div>
        )}
      </section>
      {current && !searching && (
        <div className="crEdKindRow">
          <input
            ref={nameInput} className="crEdInput" aria-label="Kind name" maxLength={60} value={name} onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); rename() } }}
          />
          <button type="button" className="crEdBtn" disabled={!name.trim() || name.trim() === current.name || nameTaken} title={nameTaken ? 'The list has a kind of that name' : undefined} onClick={rename}>Rename</button>
          <button
            type="button" className="crEdIconBtn" aria-label={`Take ${current.name} off the list`} disabled={kinds.length <= 1}
            title="Take it off the list: writers no longer choose it; items and pictures keep it" onClick={() => setKinds(removeKind(kinds, current.id))}
          ><TrashIcon size={14} /></button>
        </div>
      )}
      <button
        type="button" className="crEdBtn crEdAddKind" disabled={kinds.length >= 60}
        onClick={() => { const next = addKind(kinds); if (next.id) { setKinds(next.kinds); onKind(next.id); requestAnimationFrame(() => nameInput.current?.select()) } }}
      ><PlusIcon size={14} />Add a kind</button>
      <p className="crEdMuted">Writers choose an item’s kind from this list, in this order (drag to move). An item keeps a kind taken off it.</p>
      <section className="crEdGroup" aria-label="Pictures">
        <h3 className="crEdGroupName">{title} <span className="crEdCount">{shown.length === 1 ? '1 picture' : `${shown.length} pictures`}</span></h3>
        {shown.length === 0 ? <p className="crEdMuted">{searching ? 'No picture of that name.' : 'No pictures of this kind yet.'}</p> : (
          <ul className="crEdPics">
            {shown.map(p => {
              const st = statusIn('items', draft, editor.published ?? library, p.id)
              return (
                <li key={p.id}>
                  <button type="button" className="crEdPic" aria-current={p.id === picked ? 'true' : undefined} onClick={() => onOpen(p)}>
                    <ItemArt picture={p} label="" className="crEdPicArt" />
                    <span className="crEdPicName">{p.name}</span>
                    {st !== 'published' && <span className={`crEdTag crEdTag--${st}`}>{STATUS_NAMES[st]}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {!searching && kind !== STRAY && <button type="button" className="crEdBtn" onClick={() => onNew(kind)}><PlusIcon size={14} />New picture</button>}
      </section>
      {removed.length > 0 && (
        <section className="crEdGroup" aria-label="Taken out">
          <h3 className="crEdGroupName">Taken out, not published</h3>
          <ul className="crEdParts crEdParts--flat">
            {removed.map(p => (
              <li key={p.id} className="crEdRemoved">
                <span className="crEdPartName">{p.name}</span>
                <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.discard({ items: [p.id] })}>Put back</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  )
}

// ---- the colours writers pick from: the first the picture's own; one picked shows on the stage, and can be made its own or taken off ----
function ColoursSection({ pic, preview, onPreview, edit }: { pic: CreatorItemPicture; preview: string | null; onPreview: (c: string | null) => void; edit: (p: CreatorItemPicture) => void }) {
  const [adding, setAdding] = useState('#8a8f98')
  const shown = itemColour(pic, preview)
  return (
    <section className="crEdSec" aria-label="Colours writers pick from">
      <h4 className="crEdSecT">Colours writers pick from</h4>
      <div className="crEdSwatches" role="group" aria-label="The picture’s colours">
        {pic.colors.map((c, i) => (
          <button
            key={c} type="button" className={`crEdSwatch${i === 0 ? ' crEdSwatch--own' : ''}`} style={{ background: c }} aria-pressed={c === shown}
            aria-label={i === 0 ? `${c}, its own` : c} title={i === 0 ? `${c}: the picture’s own` : c} onClick={() => onPreview(c)}
          />
        ))}
        <label className="crEdAddColour">
          <input type="color" aria-label="A colour to add" value={adding} onChange={e => setAdding(e.target.value)} />
        </label>
        <button type="button" className="crEdBtn" disabled={pic.colors.includes(adding.toLowerCase())} onClick={() => { edit(addColour(pic, adding)); onPreview(adding.toLowerCase()) }}><PlusIcon size={14} />Add</button>
      </div>
      {shown !== pic.colors[0] && pic.colors.includes(shown) && (
        <div className="crEdTools">
          <button type="button" className="crEdBtn" onClick={() => edit(ownColour(pic, shown))}>Make it its own</button>
          <button type="button" className="crEdBtn" onClick={() => { edit(removeColour(pic, shown)); onPreview(null) }}>Take it off</button>
        </div>
      )}
      <p className="crEdMuted">The first is the picture’s own. A writer picks one for each item, and for each of its states.</p>
      <div className="crEdInColours">
        {pic.colors.slice(0, 8).map(c => <ItemArt key={c} picture={pic} colour={c} label={`${pic.name} in ${c}`} size={44} className="crEdSizePic" />)}
      </div>
    </section>
  )
}

// ---- the shapes: each the item's colour or a fixed one, base or shadow; the one picked named, coloured, toned and ordered ----
function ShapesSection({ pic, shape, onShape, edit }: { pic: CreatorItemPicture; shape: number | null; onShape: (i: number | null) => void; edit: (p: CreatorItemPicture, text?: boolean) => void }) {
  const s = shape !== null ? pic.shapes[shape] : undefined
  return (
    <section className="crEdSec" aria-label="Shapes">
      <h4 className="crEdSecT">Shapes <span className="crEdCount">{pic.shapes.length}</span></h4>
      {pic.shapes.length === 0 && <p className="crEdMuted">No shapes yet: draw one on the square.</p>}
      <ul className="crEdList">
        {pic.shapes.map((sh, i) => (
          <li key={i}>
            <button type="button" className="crEdPart crEdShapeCard" aria-current={i === shape ? 'true' : undefined} onClick={() => onShape(i === shape ? null : i)}>
              <span className="crEdPartName">{shapeName(sh, i)}</span>
              <span className="crEdCount">{shapeColourText(sh)}</span>
            </button>
          </li>
        ))}
      </ul>
      {s && shape !== null && (
        <div className="crEdSec crEdSec--shape" role="group" aria-label="The shape picked">
          <input className="crEdInput" aria-label="Shape name" maxLength={40} placeholder={shapeName({ ...s, name: undefined }, shape)} value={s.name ?? ''} onChange={e => edit(editItemShape(pic, shape, { name: e.target.value }), true)} />
          <div className="crEdRow"><span className="crEdLabel">Colour</span>
            <span className="crEdChips">
              <button type="button" className="crEdChip" aria-pressed={!s.color} onClick={() => edit(editItemShape(pic, shape, { color: null }))}>The item’s</button>
              <button type="button" className="crEdChip" aria-pressed={!!s.color} onClick={() => edit(editItemShape(pic, shape, { color: s.color ?? '#f3d27a' }))}>Fixed</button>
              {s.color && <input type="color" aria-label="Fixed colour" value={s.color} onChange={e => edit(editItemShape(pic, shape, { color: e.target.value.toLowerCase() }))} />}
            </span>
          </div>
          <div className="crEdRow"><span className="crEdLabel">Tone</span>
            <span className="crEdChips">
              <button type="button" className="crEdChip" aria-pressed={s.tone === 'base'} onClick={() => edit(editItemShape(pic, shape, { tone: 'base' }))}>Base</button>
              <button type="button" className="crEdChip" aria-pressed={s.tone === 'shadow'} onClick={() => edit(editItemShape(pic, shape, { tone: 'shadow' }))}>Shadow</button>
            </span>
          </div>
          <p className="crEdMuted">A shadow is its colour one tone darker, on the side away from the light.</p>
          <div className="crEdTools">
            <button type="button" className="crEdIconBtn" aria-label="Bring forward" title="Bring forward: drawn over the next shape" disabled={shape >= pic.shapes.length - 1} onClick={() => { edit(moveShapeInOrder(pic, shape, 1)); onShape(shape + 1) }}><ChevronUpIcon size={14} /></button>
            <button type="button" className="crEdIconBtn" aria-label="Send back" title="Send back: drawn under the shape before" disabled={shape <= 0} onClick={() => { edit(moveShapeInOrder(pic, shape, -1)); onShape(shape - 1) }}><ChevronDownIcon size={14} /></button>
            <button type="button" className="crEdBtn" onClick={() => { edit(removeItemShape(pic, shape)); onShape(null) }}><TrashIcon size={14} />Delete the shape</button>
          </div>
        </div>
      )}
    </section>
  )
}

// ---- the stage: the picture on its square, a grid in tenths, the shape picked and its points ----
type Drag = { kind: 'shape'; shape: number; from: SquarePt; moved: boolean } | { kind: 'point'; shape: number; index: number; moved: boolean }
const PAD = 4

const ItemStage = memo(function ItemStage({ pic, colour, tool, snap, grid, selectedShape, onSelectShape, selectedPoint, onSelectPoint, onChange }: {
  pic: CreatorItemPicture; colour: string | null; tool: Tool; snap: boolean; grid: boolean
  selectedShape: number | null; onSelectShape: (i: number | null) => void; selectedPoint: number | null; onSelectPoint: (i: number | null) => void
  onChange: (p: CreatorItemPicture) => void
}) {
  const svg = useRef<SVGSVGElement | null>(null)
  const [moving, setMoving] = useState<CreatorItemPicture | null>(null)
  const drag = useRef<Drag | null>(null)
  const [pending, setPending] = useState<Array<{ at: SquarePt; corner: boolean }>>([])
  useEffect(() => { setPending([]); setMoving(null); drag.current = null }, [pic.id, tool])
  const shown = moving ?? pic
  const drawn = useMemo(() => renderItem(shown, colour), [shown, colour])
  const S = ITEM_BOX
  const unit = S / 200
  const drawing = tool === 'draw' || tool === 'shadow'

  // A pointer's place on the square (0 to 1; the square keeps its proportions, centred in the stage).
  const at = (e: { clientX: number; clientY: number }): SquarePt => {
    const r = svg.current?.getBoundingClientRect()
    const w = S + 2 * PAD
    if (!r || r.width === 0 || r.height === 0) return [0, 0]
    const s = Math.min(r.width / w, r.height / w)
    return [(-PAD + (e.clientX - r.left - (r.width - w * s) / 2) / s) / S, (-PAD + (e.clientY - r.top - (r.height - w * s) / 2) / s) / S]
  }
  const put = (p: SquarePt): SquarePt => [snapped(p[0], snap), snapped(p[1], snap)]
  const close = () => {
    if (pending.length < 3) return
    onChange(addItemShape(pic, pending, tool === 'shadow' ? 'shadow' : 'base', snap))
    onSelectShape(pic.shapes.length)
    setPending([])
  }
  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    svg.current?.focus({ preventScroll: true })
    if (drawing) {
      const p = put(at(e))
      const f = pending[0]?.at
      if (f && pending.length >= 3 && Math.hypot(p[0] - f[0], p[1] - f[1]) < 0.03) { close(); return }
      setPending(list => [...list, { at: p, corner: e.shiftKey }])
      return
    }
    if (tool === 'points') onSelectPoint(null)
    else onSelectShape(null)
  }
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current
    if (!d) return
    if (d.kind === 'point') setMoving(moveItemPoint(pic, d.shape, d.index, at(e), snap))
    else { const p = at(e); setMoving(moveItemShape(pic, d.shape, p[0] - d.from[0], p[1] - d.from[1], snap)) }
    d.moved = true
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    if (d?.moved && moving) onChange(moving)
    setMoving(null)
  }
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (drawing && pending.length) {
      if (e.key === 'Enter') { e.preventDefault(); close() }
      else if (e.key === 'Escape') { e.preventDefault(); setPending([]) }
      else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); setPending(list => list.slice(0, -1)) }
      return
    }
    if (e.key === 'Escape') { if (selectedPoint !== null) onSelectPoint(null); else onSelectShape(null); return }
    if (selectedShape === null) return
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      if (tool === 'points' && selectedPoint !== null) { onChange(removeItemPoint(pic, selectedShape, selectedPoint)); onSelectPoint(null) }
      else if (tool === 'select') { onChange(removeItemShape(pic, selectedShape)); onSelectShape(null) }
      return
    }
    const step = snap || e.shiftKey ? 0.1 : 0.01
    const d: SquarePt = e.key === 'ArrowUp' ? [0, -step] : e.key === 'ArrowDown' ? [0, step] : e.key === 'ArrowLeft' ? [-step, 0] : e.key === 'ArrowRight' ? [step, 0] : [0, 0]
    if (tool === 'select' && (d[0] || d[1])) { e.preventDefault(); onChange(moveItemShape(pic, selectedShape, d[0], d[1], snap)) }
  }

  const path = (si: number) => {
    const s = shown.shapes[si]
    return s && s.points.length >= 3 ? outline(s.points.map(p => (p[2] ? [p[0] * S, p[1] * S, 1] : [p[0] * S, p[1] * S]) as OutlinePoint)) : ''
  }
  const picked = selectedShape !== null ? shown.shapes[selectedShape] : undefined
  const own = picked ? picked.points.map((p, i) => ({ at: [p[0] * S, p[1] * S] as SquarePt, index: i })) : []
  const mids = tool === 'points' && picked ? own.map((p, i) => { const q = own[(i + 1) % own.length]; return { at: [(p.at[0] + q.at[0]) / 2, (p.at[1] + q.at[1]) / 2] as SquarePt, after: p.index } }) : []
  const tenths = Array.from({ length: 11 }, (_, i) => (i * S) / 10)
  return (
    <svg
      ref={svg} className={`crEdStageSvg crEdStageSvg--${tool}`} viewBox={`${-PAD} ${-PAD} ${S + 2 * PAD} ${S + 2 * PAD}`} preserveAspectRatio="xMidYMid meet"
      role="img" aria-label={`${pic.name} on its square`} tabIndex={0}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey} onDoubleClick={() => { if (drawing) close() }}
    >
      <rect className="crEdSquare" x={0} y={0} width={S} height={S} />
      {grid && (
        <g className="crEdGrid" aria-hidden="true">
          {tenths.map((t, i) => (
            <g key={i} className={i === 5 ? 'crEdGridMid' : undefined}>
              <line x1={t} y1={0} x2={t} y2={S} strokeWidth={unit * (i === 5 ? 0.8 : 0.5)} />
              <line x1={0} y1={t} x2={S} y2={t} strokeWidth={unit * (i === 5 ? 0.8 : 0.5)} />
            </g>
          ))}
        </g>
      )}
      {drawn.shapes.map((s, i) => <path key={i} d={s.d} fill={s.fill} />)}
      {picked && <path d={path(selectedShape!)} className="crEdPicked" strokeWidth={unit * 2} />}
      {!drawing && shown.shapes.map((s, si) => (
        <path
          key={si} className="crEdHit" d={path(si)}
          onPointerDown={e => {
            e.stopPropagation()
            svg.current?.focus({ preventScroll: true })
            onSelectShape(si)
            if (tool === 'select') { drag.current = { kind: 'shape', shape: si, from: at(e), moved: false }; svg.current?.setPointerCapture?.(e.pointerId) }
          }}
        ><title>{shapeName(s, si)}</title></path>
      ))}
      <g className="crEdPoints" aria-hidden="true">
        {own.map(p => (
          <circle
            key={p.index} cx={p.at[0]} cy={p.at[1]} r={unit * 2.4} strokeWidth={unit * 0.9}
            className={`crEdPoint crEdPoint--picked${p.index === selectedPoint && tool === 'points' ? ' crEdPoint--on' : ''}`}
          />
        ))}
      </g>
      {tool === 'points' && picked && selectedShape !== null && (
        <g className="crEdHandles">
          {mids.map((m, i) => (
            <g
              key={`m${i}`} className="crEdMid" role="button" aria-label={`Put a point in after point ${m.after + 1}`}
              onPointerDown={e => { e.stopPropagation(); onChange(insertItemPoint(shown, selectedShape, m.after)); onSelectPoint(m.after + 1) }}
            >
              <circle cx={m.at[0]} cy={m.at[1]} r={unit * 2} strokeWidth={unit * 0.8} />
              <path d={`M${m.at[0] - unit * 1.1} ${m.at[1]}h${unit * 2.2}M${m.at[0]} ${m.at[1] - unit * 1.1}v${unit * 2.2}`} strokeWidth={unit * 0.6} />
            </g>
          ))}
          {own.map(p => (
            <circle
              key={`h${p.index}`} className="crEdGrab" role="button" aria-label={`Point ${p.index + 1}`} cx={p.at[0]} cy={p.at[1]} r={unit * 4.5}
              onPointerDown={e => {
                e.stopPropagation()
                svg.current?.focus({ preventScroll: true })
                onSelectPoint(p.index)
                drag.current = { kind: 'point', shape: selectedShape, index: p.index, moved: false }
                svg.current?.setPointerCapture?.(e.pointerId)
              }}
              onDoubleClick={e => { e.stopPropagation(); onChange(toggleItemCorner(shown, selectedShape, p.index)) }}
            />
          ))}
        </g>
      )}
      {pending.length > 0 && (
        <g className="crEdPending" aria-hidden="true">
          {pending.length >= 3 && <path d={outline(pending.map(p => (p.corner ? [p.at[0] * S, p.at[1] * S, 1] : [p.at[0] * S, p.at[1] * S]) as OutlinePoint))} className="crEdPendingFill" />}
          <polyline points={pending.map(p => `${p.at[0] * S},${p.at[1] * S}`).join(' ')} strokeWidth={unit * 1} />
          {pending.map((p, i) => <circle key={i} cx={p.at[0] * S} cy={p.at[1] * S} r={unit * (i === 0 ? 3.2 : 2.2)} strokeWidth={unit * 0.9} className={p.corner ? 'crEdPendingCorner' : undefined} />)}
        </g>
      )}
    </svg>
  )
})
