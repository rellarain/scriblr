import { Fragment, useMemo, useRef, useState } from 'react'
import { MAP_MAX_SIDE, type MapLevel, type MapSummary, type MapUnits } from '../../../../api/types'
import { CheckIcon, ChevronRightIcon, CloseIcon, CopyIcon, ExportIcon, HistoryIcon, MapIcon, PlusIcon, TrashIcon, ImportIcon } from '../../../icons'
import type { StoryPoint } from '../characters/story'
import { appliesLabel, versionsOf } from './mapVersions'
import { CommitNumber, CommitText, Field } from './MapFields'
import { importRows, mapFileName, parseMapFile, type Choice, type MapFile } from './mapFile'
import { saveBlob } from './mapExport'
import { MAP_TITLE_MAX, mapRows } from './mapModel'
import { LEVELS, defaultsFor, heldTo, levelDef, levelSizes, sideCap } from './mapLevels'
import { floorName } from './mapFloors'
import { unitsOf } from './mapUnits'
import type { Maps } from './useMaps'

// The list of maps (each with the maps inside it under it) and the form that makes a new one.
export function MapList({ m, points = [] }: { m: Maps; points?: StoryPoint[] }) {
  const rows = useMemo(() => mapRows(m.maps), [m.maps])
  const [making, setMaking] = useState(false)
  const [confirming, setConfirming] = useState<string | null>(null)
  // The map a version is being made of.
  const [versioning, setVersioning] = useState<string | null>(null)
  const open = m.openId
  const [incoming, setIncoming] = useState<MapFile | null>(null)
  const [problem, setProblem] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  async function exportOne(id: string, title: string) {
    const file = await m.exportFile(id)
    if (file) saveBlob(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }), mapFileName(title))
  }
  async function readFile(f: File | undefined) {
    if (!f) return
    setProblem('')
    const parsed = parseMapFile(await readText(f))
    if (parsed.ok) setIncoming(parsed.file)
    else setProblem(parsed.error)
  }

  return (
    <nav className="mapList" aria-label="Maps">
      <header className="mapPanelHead">
        <h3 className="mapPanelTitle">Maps</h3>
        <span className="mapRow">
          <button type="button" className="mapIconBtn" aria-label="Import maps from a file" title="Import maps from a file" onClick={() => fileInput.current?.click()}><ImportIcon size={16} /></button>
          <button type="button" className="mapIconBtn" aria-label="New map" title="New map" aria-expanded={making} onClick={() => setMaking(v => !v)}><PlusIcon size={16} /></button>
        </span>
        <input ref={fileInput} type="file" accept=".json,application/json" className="mapFileInput" aria-label="Map file" tabIndex={-1} onChange={e => { void readFile(e.target.files?.[0]); e.target.value = '' }} />
      </header>
      {problem && <p className="mapHint" role="alert">{problem}</p>}
      {incoming && <ImportForm m={m} file={incoming} onDone={() => setIncoming(null)} />}
      {making && <NewMapForm m={m} maps={m.maps} onDone={() => setMaking(false)} />}
      {rows.length === 0 && !making && <p className="mapHint">No maps yet. Make the first one with the plus.</p>}
      <ul className="mapRows">
        {rows.map(({ map, depth, hasChildren }) => (
          <Fragment key={map.id}>
          <li className={`mapRowItem${map.id === open ? ' mapRowItem--on' : ''}`} style={{ paddingLeft: `calc(${depth} * var(--space-6))` }}>
            <button type="button" className="mapRowMain" aria-label={`Open ${map.title}`} aria-current={map.id === open ? 'true' : undefined} title={`Open ${map.title}`} onClick={() => { void m.open(map.id) }}>
              {depth > 0 ? <ChevronRightIcon size={14} /> : <MapIcon size={14} />}
              <span className="mapRowTitle">{map.title}</span>
              <span className="mapRowMeta" title={`${map.width} × ${map.height} cells`}>{map.floor ? floorName(map.floor) : levelDef(map.level).name}</span>
            </button>
            <button type="button" className="mapIconBtn mapRowDelete" aria-label={`Make a version of ${map.title}`} title={`Make a version of ${map.title}, to change for a later point of the story`} aria-expanded={versioning === map.id} onClick={() => setVersioning(v => (v === map.id ? null : map.id))}><CopyIcon size={16} /></button>
            <button type="button" className="mapIconBtn mapRowDelete" aria-label={`Export ${map.title} to a file`} title={hasChildren ? `Export ${map.title} and the maps inside it to a file` : `Export ${map.title} to a file`} onClick={() => { void exportOne(map.id, map.title) }}><ExportIcon size={16} /></button>
            {confirming === map.id ? (
              <span className="mapConfirm" role="group" aria-label={`Delete ${map.title}?`}>
                <button type="button" className="mapIconBtn" aria-label="Confirm delete" title="Confirm delete" onClick={() => { setConfirming(null); void m.remove(map.id) }}><CheckIcon size={16} /></button>
                <button type="button" className="mapIconBtn" aria-label="Cancel delete" title="Cancel" onClick={() => setConfirming(null)}><CloseIcon size={16} /></button>
              </span>
            ) : (
              <button type="button" className="mapIconBtn mapRowDelete" aria-label={`Delete ${map.title}`} title={hasChildren ? `Delete ${map.title} (the maps inside it move up)` : `Delete ${map.title}`} onClick={() => setConfirming(map.id)}><TrashIcon size={16} /></button>
            )}
          </li>
          {versionsOf(m.maps, map.id).map(v => (
            <li key={v.id} className={`mapRowItem mapRowItem--version${v.id === open ? ' mapRowItem--on' : ''}`} style={{ paddingLeft: `calc(${depth + 1} * var(--space-6))` }}>
              <button type="button" className="mapRowMain" aria-label={`Open ${v.title}`} aria-current={v.id === open ? 'true' : undefined} title={`Open ${v.title}`} onClick={() => { void m.open(v.id) }}>
                <HistoryIcon size={14} />
                <span className="mapRowTitle">{v.title}</span>
                <span className="mapRowMeta">{appliesLabel(v, points)}</span>
              </button>
              {confirming === v.id ? (
                <span className="mapConfirm" role="group" aria-label={`Delete ${v.title}?`}>
                  <button type="button" className="mapIconBtn" aria-label="Confirm delete" title="Confirm delete" onClick={() => { setConfirming(null); void m.remove(v.id) }}><CheckIcon size={16} /></button>
                  <button type="button" className="mapIconBtn" aria-label="Cancel delete" title="Cancel" onClick={() => setConfirming(null)}><CloseIcon size={16} /></button>
                </span>
              ) : (
                <button type="button" className="mapIconBtn mapRowDelete" aria-label={`Delete ${v.title}`} title={`Delete ${v.title}`} onClick={() => setConfirming(v.id)}><TrashIcon size={16} /></button>
              )}
            </li>
          ))}
          {versioning === map.id && <li className="mapRowItem"><VersionForm m={m} sourceId={map.id} points={points} onDone={() => setVersioning(null)} /></li>}
          </Fragment>
        ))}
      </ul>
    </nav>
  )
}

// The form that makes a version: a title, and the chapter or scene from which it is the map that is true.
function VersionForm({ m, sourceId, points, onDone }: { m: Maps; sourceId: string; points: StoryPoint[]; onDone: () => void }) {
  const [title, setTitle] = useState('')
  const [from, setFrom] = useState('')
  const [busy, setBusy] = useState(false)
  async function make() {
    setBusy(true)
    const id = await m.createVersion(sourceId, title, from || null)
    setBusy(false)
    if (id) onDone()
  }
  return (
    <form className="mapNew" aria-label="New version" noValidate onSubmit={e => { e.preventDefault(); void make() }}>
      <Field label="Title of the version"><CommitText label="Title of the new version" value={title} max={MAP_TITLE_MAX} onCommit={setTitle} live /></Field>
      <Field label="True from">
        <select className="mapSelect" aria-label="The version is true from" value={from} onChange={e => setFrom(e.target.value)}>
          <option value="">Not placed yet</option>
          {points.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </Field>
      <p className="mapHint">A copy of the map as it is now, to change for a later point of the story. Its places stay the first map&apos;s.</p>
      <div className="mapRow">
        <button type="submit" className="mapIconBtn" aria-label="Make the version" title="Make the version" disabled={busy}><CheckIcon size={16} /></button>
        <button type="button" className="mapIconBtn" aria-label="Cancel the version" title="Cancel" onClick={onDone}><CloseIcon size={16} /></button>
      </div>
    </form>
  )
}

// The form that makes a new map: its level (which fills the size of a cell, the unit, the biome under everything and the size from the level's defaults), the unit
// system, the size, and the map it is inside.
function NewMapForm({ m, maps, onDone }: { m: Maps; maps: MapSummary[]; onDone: () => void }) {
  const [title, setTitle] = useState('')
  const [level, setLevel] = useState<MapLevel>('planetary')
  const [units, setUnits] = useState<MapUnits>('metric')
  const first = defaultsFor('planetary', 'metric')
  const [width, setWidth] = useState(first.width)
  const [height, setHeight] = useState(first.height)
  const [cell, setCell] = useState(first.cellSize)
  const [unit, setUnit] = useState(first.unit)
  const [parent, setParent] = useState('')
  const [busy, setBusy] = useState(false)

  // No map is larger than the map it is inside (ST4): the sizes offered and the size fields are held to its longer side.
  const capOf = (parentId: string) => sideCap(maps.find(x => x.id === parentId), MAP_MAX_SIDE)
  const cap = capOf(parent)
  const sizes = levelSizes(level, cap)
  const most = Math.min(cap, levelDef(level).range.max)

  // A new level or unit system fills the scale (and, for a new level, the size) from the level's defaults.
  function refill(nextLevel: MapLevel, nextUnits: MapUnits, size: boolean) {
    const d = defaultsFor(nextLevel, nextUnits === 'custom' ? 'metric' : nextUnits)
    setCell(d.cellSize)
    setUnit(nextUnits === 'custom' ? 'paces' : d.unit)
    if (size) { const held = heldTo(d.width, d.height, cap); setWidth(held.width); setHeight(held.height) }
  }
  function pickLevel(next: MapLevel) { setLevel(next); refill(next, units, true) }
  function pickUnits(next: MapUnits) { setUnits(next); refill(level, next, false) }
  function pickParent(next: string) {
    setParent(next)
    const held = heldTo(width, height, capOf(next))
    setWidth(held.width); setHeight(held.height)
  }
  async function make() {
    setBusy(true)
    const base = defaultsFor(level, units === 'imperial' ? 'imperial' : 'metric').base
    const id = await m.create({ title: title.trim() || undefined, level, units, width, height, cellSize: cell, unit, base, parentId: parent || null })
    setBusy(false)
    if (id) onDone()
  }
  const offeredUnits = unitsOf(units)

  return (
    <form className="mapNew" aria-label="New map" noValidate onSubmit={e => { e.preventDefault(); void make() }}>
      <Field label="Title"><CommitText label="Title of the new map" value={title} max={MAP_TITLE_MAX} onCommit={setTitle} live /></Field>
      <Field label="Level">
        <select className="mapSelect" aria-label="Level of the new map" value={level} onChange={e => pickLevel(e.target.value as MapLevel)}>
          {LEVELS.map(lv => <option key={lv.id} value={lv.id}>{lv.name}</option>)}
        </select>
      </Field>
      <p className="mapHint">{levelDef(level).holds}.</p>
      <Field label="Units">
        <select className="mapSelect" aria-label="Unit system of the new map" value={units} onChange={e => pickUnits(e.target.value as MapUnits)}>
          <option value="metric">Metric</option>
          <option value="imperial">Imperial</option>
          <option value="custom">Custom (paces, leagues ...)</option>
        </select>
      </Field>
      <Field label="Size">
        <div className="mapSizes" role="group" aria-label="Size presets">
          {sizes.map(s => (
            <button
              key={s.name} type="button" className="mapChip" aria-pressed={width === s.width && height === s.height}
              title={`${s.width} × ${s.height} cells`} onClick={() => { setWidth(s.width); setHeight(s.height) }}
            >{s.name}</button>
          ))}
        </div>
      </Field>
      <div className="mapRow">
        <Field label="Width" short><CommitNumber label="Width in cells" value={width} min={1} max={most} onCommit={setWidth} live /></Field>
        <Field label="Height" short><CommitNumber label="Height in cells" value={height} min={1} max={most} onCommit={setHeight} live /></Field>
      </div>
      <div className="mapRow">
        <Field label="One cell is" short><CommitNumber label="Size of one cell" value={cell} min={0.001} max={1_000_000} step="any" onCommit={setCell} live /></Field>
        <Field label="Unit" short>
          {units === 'custom' ? (
            <CommitText label="Unit of a cell" value={unit} max={20} className="mapInput mapInput--unit" onCommit={setUnit} live />
          ) : (
            <select className="mapSelect" aria-label="Unit of a cell" value={unit} onChange={e => setUnit(e.target.value)}>
              {offeredUnits.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          )}
        </Field>
      </div>
      {maps.length > 0 && (
        <Field label="Inside">
          <select className="mapSelect" aria-label="Inside which map" value={parent} onChange={e => pickParent(e.target.value)}>
            <option value="">No map (a top-level map)</option>
            {mapRows(maps).map(({ map, depth }) => <option key={map.id} value={map.id}>{'– '.repeat(depth)}{map.title}</option>)}
          </select>
        </Field>
      )}
      <div className="mapRow">
        <button type="submit" className="mapIconBtn" aria-label="Make the map" title="Make the map" disabled={busy}><CheckIcon size={16} /></button>
        <button type="button" className="mapIconBtn" aria-label="Cancel" title="Cancel" onClick={onDone}><CloseIcon size={16} /></button>
      </div>
    </form>
  )
}

// The text of a file the user chose.
const readText = (f: File) => new Promise<string>((resolve, reject) => {
  const r = new FileReader()
  r.onload = () => resolve(String(r.result ?? ''))
  r.onerror = () => reject(r.error)
  r.readAsText(f)
})

// What an import does: each map of the file, with a choice (bring it new, replace the map that has its id, or leave it out) for those that clash.
function ImportForm({ m, file, onDone }: { m: Maps; file: MapFile; onDone: () => void }) {
  const rows = useMemo(() => importRows(file, m.maps), [file, m.maps])
  const [choices, setChoices] = useState<Map<string, Choice>>(new Map())
  const [parent, setParent] = useState('')
  const [busy, setBusy] = useState(false)

  async function bring() {
    setBusy(true)
    const r = await m.importFile(file, choices, parent || null)
    setBusy(false)
    if (r && !r.error) onDone()
  }

  return (
    <form className="mapNew" aria-label="Import maps" onSubmit={e => { e.preventDefault(); void bring() }}>
      <h4 className="mapSubTitle">Maps in the file</h4>
      <ul className="mapOld">
        {rows.map(({ map, depth, clash }) => (
          <li key={map.id} className="mapRow" style={{ paddingLeft: `calc(${depth} * var(--space-6))` }}>
            <span className="mapRowTitle">{map.title}</span>
            {clash ? (
              <select className="mapSelect" aria-label={`What to do with ${map.title}, which the project has already`} value={choices.get(map.id) ?? 'both'} onChange={e => setChoices(prev => new Map(prev).set(map.id, e.target.value as Choice))}>
                <option value="both">Keep both</option>
                <option value="replace">Replace the one here</option>
                <option value="skip">Leave it out</option>
              </select>
            ) : <span className="mapHint">new</span>}
          </li>
        ))}
      </ul>
      {m.maps.length > 0 && (
        <Field label="Inside">
          <select className="mapSelect" aria-label="Put the imported map inside" value={parent} onChange={e => setParent(e.target.value)}>
            <option value="">No map (a top-level map)</option>
            {mapRows(m.maps).map(({ map, depth }) => <option key={map.id} value={map.id}>{'– '.repeat(depth)}{map.title}</option>)}
          </select>
        </Field>
      )}
      <p className="mapHint">Links to maps that are not in the file are dropped.</p>
      <div className="mapRow">
        <button type="submit" className="mapIconBtn" aria-label="Import the maps" title="Import the maps" disabled={busy}><CheckIcon size={16} /></button>
        <button type="button" className="mapIconBtn" aria-label="Cancel the import" title="Cancel" onClick={onDone}><CloseIcon size={16} /></button>
      </div>
    </form>
  )
}
