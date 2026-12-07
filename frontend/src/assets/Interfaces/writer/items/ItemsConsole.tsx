import { useEffect, useMemo, useState } from 'react'
import type { CreatorCategory, CreatorItemPicture, ItemDoc, ItemHolding, ItemKind, OutlineNode, PlotNode } from '../../../../api/types'
import { useCharacterLibrary } from '../characters/creator/libraryStore'
import { ITEM_MAX_AMOUNT, ITEM_MAX_HOLDERS, ITEM_MAX_HOLDINGS, ITEM_MAX_STATES } from '../../../../api/types'
import { SaveCluster } from '../../../../components/SaveCluster'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import { CheckIcon, CloseIcon, PlusIcon, RedoIcon, TrashIcon } from '../../../icons'
import { ItemArt } from '../characters/creator/ItemArt'
import { Colour, CommitText, Field, TextField } from '../characters/CharFields'
import { useCast } from '../characters/castStore'
import { nextId, storyPoints, type StoryPoint } from '../characters/story'
import { WorldLinks } from '../links/WorldLinks'
import { hasPending, usePendingOpen } from '../links/worldNav'
import { usePlaces } from '../maps/placesStore'
import { holderKind, holdingsInOrder, kindName, lookAt, nextPointAfter, stateAt, statesInOrder, whoHasIt, type HolderKind } from './itemModel'
import { ItemPicture, useItemPictures } from './ItemPicture'
import { useItemKinds } from './itemKinds'
import { useItemStore } from './itemStore'
import { useItems } from './useItems'
import '../characters/characters.scss'
import './items.scss'

interface Choice { ref: string; label: string }

// Project > Items: the library of things that pass from hand to hand (a sword, a letter, a ring, 30 silver coins). Each item has a name, a kind from the admin's list, a
// picture (from the character creator's library, picked from tiles) and a colour, a description and notes; it may be counted; its states say how it is from a chapter or scene on (broken, mended); its holdings say who has it from when: one or
// more characters together, a place, another item it is inside (it goes wherever that goes) or nobody known, with how many for a counted item. The library lists who has
// each item at a chosen point. Beside it all are the links to the characters, places, plot nodes and scenes it belongs to. Edits save the way the Writer's do: the Save
// button, and autosave when the user has turned it on.
// With `itemId` it is that one item, without the library (the Plot's editor of an item's plotline, SL5b).
export default function ItemsConsole({ projectId, outline = [], plotNodes = [], onOpenPlot, onOpenScene, itemId }: {
  projectId: string; outline?: OutlineNode[]; plotNodes?: PlotNode[]; onOpenPlot?: (nodeId: string) => void; onOpenScene?: (nodeId: string) => void; itemId?: string
}) {
  const it = useItems(projectId)
  const { ui } = useSettings()
  const { doc } = it
  const points = useMemo(() => storyPoints(outline), [outline])
  const { cast } = useCast(projectId)
  const { places } = usePlaces(projectId)
  const { items: library } = useItemStore(projectId)
  const kinds = useItemKinds()
  const [confirming, setConfirming] = useState<string | null>(null)
  const [at, setAt] = useState<string | null>(null)
  const [kindFilter, setKindFilter] = useState('')

  // The first item opens by itself.
  useEffect(() => {
    if (it.status === 'ready' && itemId && it.openId === null) { void it.open(itemId); return }
    if (it.status === 'ready' && it.openId === null && it.list.length > 0 && !hasPending('item')) void it.open(it.list[0].id)
    // Only when the list has loaded (opening is not repeated after an item is closed by deleting it).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [it.status])

  // A link from another console asked for an item.
  usePendingOpen('item', it.status === 'ready' && !itemId, id => { void it.open(id) })

  if (it.status === 'error') {
    return (
      <div className="charNote" role="alert">
        <p>{it.loadError ?? 'The items could not be loaded.'}</p>
        <button type="button" className="charIconBtn" aria-label="Try loading again" title="Try loading again" onClick={() => { void it.reload() }}><RedoIcon size={18} /></button>
      </div>
    )
  }
  if (it.status === 'loading') return <p className="charNote" role="status">Loading the items…</p>

  // The items whole: the open one as it is being edited, the others as last saved.
  const whole = doc ? [...library.filter(i => i.id !== doc.id), doc] : library
  const holderLabel = (ref: string): string => {
    if (ref === '') return 'Nobody known'
    if (ref.startsWith('char:')) return cast.find(c => `char:${c.id}` === ref)?.name ?? 'A character who is gone'
    if (ref.startsWith('item:')) return whole.find(i => `item:${i.id}` === ref)?.name ?? 'An item that is gone'
    return places.find(p => `place:${p.key}` === ref)?.path ?? 'A place that is gone'
  }
  const pointName = (id: string) => (id === '' ? 'From the start' : points.find(p => p.id === id)?.label ?? 'A part of the book that is gone')
  const atName = at === null ? 'the end of the story' : points.find(p => p.id === at)?.label ?? 'a part of the book that is gone'
  const shown = it.list.filter(i => kindFilter === '' || i.kind === kindFilter)
  const usedKinds = kinds.filter(k => it.list.some(i => i.kind === k.id))

  return (
    <div className="charPage">
      <div className="charBar">
        {!itemId && <h2 className="charBarTitle">Items</h2>}
        <SaveCluster
          status={it.saveStatus} onSave={() => { void it.saveNow() }} scope=".charPage"
          history={{ canUndo: it.canUndo, canRedo: it.canRedo, onUndo: it.undo, onRedo: it.redo }}
          autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: it.saveCountdown.nextSaveAt, wait: it.saveCountdown.wait }}
        />
      </div>
      {it.saveStatus.error && <p className="charNote charNote--error" role="alert">{it.saveStatus.error}</p>}
      {it.notice && <p className="charNote charNote--error" role="alert">{it.notice}</p>}
      <div className="charSplit">
        {!itemId && <nav className="charList" aria-label="Items">
          <header className="charPanelHead">
            <h3 className="charPanelTitle">Library</h3>
            <button type="button" className="charIconBtn" aria-label="New item" title="New item" onClick={() => { void it.create() }}><PlusIcon size={16} /></button>
          </header>
          {it.list.length > 0 && (
            <div className="itemFilters">
              <select className="charSelect" aria-label="Who has what at" title="Who has what at a point of the story" value={at ?? ''} onChange={e => setAt(e.target.value === '' ? null : e.target.value)}>
                <option value="">At the end of the story</option>
                {points.map(p => <option key={p.id} value={p.id}>At {p.label}</option>)}
              </select>
              {usedKinds.length > 1 && (
                <select className="charSelect" aria-label="Show a kind" value={kindFilter} onChange={e => setKindFilter(e.target.value)}>
                  <option value="">Every kind</option>
                  {usedKinds.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
                </select>
              )}
            </div>
          )}
          {it.list.length === 0 && <p className="charHint">No items yet. Make the first one with the plus.</p>}
          <ul className="charRows">
            {shown.map(i => {
              const full = whole.find(w => w.id === i.id)
              const who = full && full.holdings.length > 0 ? whoHasIt(full, whole, points, at, holderLabel) : ''
              return (
                <li key={i.id} className={`charRowItem${i.id === it.openId ? ' charRowItem--on' : ''}`}>
                  <button type="button" className="charRowMain itemRowMain" aria-label={`Open ${i.name}`} aria-current={i.id === it.openId ? 'true' : undefined} title={`Open ${i.name}`} onClick={() => { void it.open(i.id) }}>
                    <ItemPicture {...(full ? lookAt(full, points, at) : { picture: '', colour: '' })} size={40} />
                    <span className="itemRowText">
                      <span className="charRowName">{i.name}</span>
                      <span className="itemRowWho">
                        <span className="itemKind">{kindName(kinds, i.kind)}</span>
                        {who && <span className="itemRowHolder">{who}</span>}
                      </span>
                    </span>
                  </button>
                  {confirming === i.id ? (
                    <span className="charConfirm" role="group" aria-label={`Delete ${i.name}?`}>
                      <button type="button" className="charIconBtn" aria-label="Confirm delete" title="Confirm delete" onClick={() => { setConfirming(null); void it.remove(i.id) }}><CheckIcon size={16} /></button>
                      <button type="button" className="charIconBtn" aria-label="Cancel delete" title="Cancel" onClick={() => setConfirming(null)}><CloseIcon size={16} /></button>
                    </span>
                  ) : (
                    <button type="button" className="charIconBtn charRowTool" aria-label={`Delete ${i.name}`} title={`Delete ${i.name}`} onClick={() => setConfirming(i.id)}><TrashIcon size={16} /></button>
                  )}
                </li>
              )
            })}
          </ul>
        </nav>}
        {doc ? (
          <div className="charSheet">
            <ItemPanel doc={doc} edit={it.edit} rename={it.rename} kinds={kinds} />
            <StatesPanel doc={doc} edit={it.edit} points={points} pointName={pointName} />
            <HoldingsPanel
              doc={doc} edit={it.edit} points={points} pointName={pointName} holderLabel={holderLabel}
              now={whoHasIt(doc, whole, points, at, holderLabel)} atName={atName}
              characters={cast.map(c => ({ ref: `char:${c.id}`, label: c.name }))} places={places.map(p => ({ ref: `place:${p.key}`, label: p.path || p.name }))}
              containers={whole.filter(i => i.id !== doc.id).map(i => ({ ref: `item:${i.id}`, label: i.name }))}
            />
            <section className="charPanel" aria-label="Links">
              <WorldLinks projectId={projectId} self={`item:${doc.id}`} plotNodes={plotNodes} onOpenPlot={onOpenPlot} outline={outline} onOpenScene={onOpenScene} heading="Belongs to" />
            </section>
          </div>
        ) : (
          <p className="charNote charEmpty">{it.list.length === 0 ? 'Make an item to start: a sword, a letter, a key, anything that changes hands.' : 'Pick an item in the list to open it.'}</p>
        )}
      </div>
    </div>
  )
}

type Edit = (change: (d: ItemDoc) => ItemDoc, group?: string) => void

// The item itself: its picture, name, kind, whether it is counted, its picture and colour (tiles of the creator's library, its kind's first, and the picture's colours),
// description and notes.
function ItemPanel({ doc, edit, rename, kinds }: { doc: ItemDoc; edit: Edit; rename: (name: string) => void; kinds: ItemKind[] }) {
  const listed = kinds.some(k => k.id === doc.kind)
  const pictures = useItemPictures()
  const [every, setEvery] = useState(false)
  const picture = pictures.find(p => p.id === doc.picture)
  const ofKind = pictures.filter(p => p.kind === doc.kind)
  // The tiles: the item's kind's, then every other when asked (or when its picture is of another kind, or its kind has none).
  const all = every || (picture !== undefined && picture.kind !== doc.kind) || ofKind.length === 0
  const tiles = all ? [...ofKind, ...pictures.filter(p => p.kind !== doc.kind)] : ofKind
  return (
    <section className="charPanel" aria-label="The item">
      <h3 className="charPanelTitle">The item</h3>
      <div className="itemTop">
        <ItemPicture picture={doc.picture ?? ''} colour={doc.color} size={132} />
        <div className="itemTopFields">
          <Field label="Name"><CommitText label="Name of the item" value={doc.name} max={120} onCommit={rename} /></Field>
          <div className="charRow">
            <Field label="Kind" short>
              <select className="charSelect charSelect--auto" aria-label="Kind of item" value={doc.kind} onChange={e => edit(d => ({ ...d, kind: e.target.value }), 'kind')}>
                {kinds.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
                {!listed && <option value={doc.kind}>{kindName(kinds, doc.kind)} (no longer in the list)</option>}
              </select>
            </Field>
            <Field label="Counted" short>
              <select
                className="charSelect charSelect--auto" aria-label="Is it counted" value={doc.counted ? 'yes' : 'no'}
                onChange={e => {
                  const counted = e.target.value === 'yes'
                  edit(d => ({ ...d, counted, holdings: d.holdings.map(h => ({ ...h, amount: counted ? h.amount ?? 1 : null })) }), 'counted')
                }}
              >
                <option value="no">No, one thing</option>
                <option value="yes">Yes, with an amount</option>
              </select>
            </Field>
          </div>
          <WornAs doc={doc} edit={edit} />
        </div>
      </div>
      <div className="itemPicSection">
        <div className="charRow">
          <span className="charLabel">Picture</span>
          <span className="charHint">{pictures.length === 0 ? 'The pictures have not come yet.' : all ? "From the admin's library" : `From the admin's library, ${kindName(kinds, doc.kind)}`}</span>
          {ofKind.length > 0 && pictures.length > ofKind.length && !(picture !== undefined && picture.kind !== doc.kind) && (
            <button type="button" className="charChip" aria-pressed={every} onClick={() => setEvery(e => !e)}>Every picture</button>
          )}
        </div>
        <PictureTiles tiles={tiles} chosen={doc.picture ?? ''} colour={doc.color} none="No picture" onPick={id => edit(d => ({ ...d, picture: id }), 'picture')} />
        <Colour
          label="Colour" value={doc.color || null} swatches={picture?.colors ?? []} none={picture ? "The picture's own colour" : 'No colour'}
          onChange={v => edit(d => ({ ...d, color: v ?? '' }), 'color')}
        />
      </div>
      <TextField label="Description" multiline rows={4} max={4000} value={doc.description} onChange={v => edit(d => ({ ...d, description: v }), 'description')} />
      <TextField label="Notes" multiline rows={3} max={4000} value={doc.notes} onChange={v => edit(d => ({ ...d, notes: v }), 'notes')} />
    </section>
  )
}

// Worn as: an accessory or a garment of the character creator's library this item is (the satchel is the Shoulder bag). A character's figure wears it while they have
// the item; giving it away takes it off from that point.
const WORN_CATEGORIES: Array<[CreatorCategory, string]> = [['accessory', 'Accessories'], ['outer', 'Outer'], ['top', 'Tops'], ['dress', 'Dresses'], ['bottom', 'Bottoms'], ['shoes', 'Shoes']]
function WornAs({ doc, edit }: { doc: ItemDoc; edit: Edit }) {
  const library = useCharacterLibrary()
  const parts = library?.parts ?? []
  const value = doc.wornAs ?? ''
  return (
    <Field label="Worn as">
      <select className="charSelect charSelect--auto" aria-label="Worn as" value={value} onChange={e => edit(d => ({ ...d, wornAs: e.target.value }), 'wornAs')}>
        <option value="">Not worn</option>
        {WORN_CATEGORIES.map(([cat, name]) => (
          <optgroup key={cat} label={name}>{parts.filter(p => p.category === cat).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
        ))}
        {value && !parts.some(p => p.id === value) && <option value={value}>{library ? 'A part that is gone' : 'Loading…'}</option>}
      </select>
    </Field>
  )
}

// Picture tiles: none, then each picture in the item's colour with its name; the chosen one pressed.
function PictureTiles({ tiles, chosen, colour, none, onPick }: { tiles: CreatorItemPicture[]; chosen: string; colour: string; none: string; onPick: (id: string) => void }) {
  return (
    <div className="itemPicTiles" role="group" aria-label="Picture">
      <button type="button" className="itemPicTile" aria-pressed={chosen === ''} onClick={() => onPick('')}>
        <span className="itemPic itemPic--blank" aria-hidden="true" />
        <span className="itemPicCap">{none}</span>
      </button>
      {tiles.map(p => (
        <button key={p.id} type="button" className="itemPicTile" aria-pressed={chosen === p.id} onClick={() => onPick(p.id)}>
          <ItemArt picture={p} colour={colour || null} label="" size={40} />
          <span className="itemPicCap">{p.name}</span>
        </button>
      ))}
    </div>
  )
}

// How the item is over the story: a state from a chapter or scene on (a few words, and if wanted a picture and a colour of its own), until the next.
function StatesPanel({ doc, edit, points, pointName }: { doc: ItemDoc; edit: Edit; points: StoryPoint[]; pointName: (id: string) => string }) {
  const pictures = useItemPictures()
  const states = doc.states ?? []
  const ordered = statesInOrder(doc, points)
  const end = stateAt(doc, points, null)
  const set = (id: string, patch: Partial<ItemDoc['states'][number]>) => edit(d => ({ ...d, states: d.states.map(s => (s.id === id ? { ...s, ...patch } : s)) }), `state.${id}`)
  const add = () => edit(d => ({ ...d, states: [...(d.states ?? []), { id: nextId(d.states ?? [], 's'), at: nextPointAfter(d, points, d.states ?? []), text: '', color: '', picture: '' }] }), 'states')
  return (
    <section className="charPanel charWide" aria-label="States over the story">
      <header className="charPanelHead">
        <h3 className="charPanelTitle">States over the story</h3>
        <button type="button" className="charIconBtn" aria-label="Add a state" title="Add a state (how the item is from a chapter or scene on)" disabled={states.length >= ITEM_MAX_STATES} onClick={add}><PlusIcon size={16} /></button>
      </header>
      <p className="charHint">{end?.text ? `At the end of the story: ${end.text}` : 'A state says how the item is from a chapter or scene on (broken, mended, opened), until the next one.'}</p>
      <ul className="charList2">
        {ordered.map((s, i) => (
          <li key={s.id} className="charItem itemState" aria-label={`State ${i + 1}`}>
            <ItemPicture picture={s.picture || doc.picture || ''} colour={s.color || doc.color} size={52} />
            <div className="itemStateFields">
              <div className="charRow">
                <select className="charSelect charSelect--auto" aria-label={`From when in state ${s.id}`} value={s.at} onChange={e => set(s.id, { at: e.target.value })}>
                  <option value="">From the start</option>
                  {points.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                  {s.at !== '' && !points.some(p => p.id === s.at) && <option value={s.at}>{pointName(s.at)}</option>}
                </select>
                <select className="charSelect charSelect--auto" aria-label={`Picture of state ${s.id}`} value={s.picture ?? ''} onChange={e => set(s.id, { picture: e.target.value })}>
                  <option value="">The item's picture</option>
                  {pictures.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  {s.picture && !pictures.some(p => p.id === s.picture) && <option value={s.picture}>A picture that is gone</option>}
                </select>
                <button type="button" className="charIconBtn" aria-label={`Remove state ${s.id}`} title="Remove this state" onClick={() => edit(d => ({ ...d, states: d.states.filter(x => x.id !== s.id) }), 'states')}><TrashIcon size={16} /></button>
              </div>
              <Colour
                label={`Colour of state ${s.id}`} value={s.color || null} none="The item's colour"
                swatches={pictures.find(p => p.id === (s.picture || doc.picture))?.colors ?? []} onChange={v => set(s.id, { color: v ?? '' })}
              />
              <TextField label={`How it is in state ${s.id}`} value={s.text} max={500} placeholder="Broken, mended, opened…" onChange={v => set(s.id, { text: v })} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

const HOLDER_KINDS: Array<{ id: HolderKind; label: string }> = [
  { id: 'chars', label: 'Characters' }, { id: 'place', label: 'A place' }, { id: 'item', label: 'Inside an item' }, { id: 'nobody', label: 'Nobody known' },
]

// Who has the item, and from when: each holding is one or more characters, a place, another item it is inside or nobody known, from a chapter or scene, with a note
// (and how many, for a counted item).
function HoldingsPanel({ doc, edit, points, pointName, holderLabel, now, atName, characters, places, containers }: {
  doc: ItemDoc
  edit: Edit
  points: StoryPoint[]
  pointName: (id: string) => string
  holderLabel: (ref: string) => string
  now: string
  atName: string
  characters: Choice[]
  places: Choice[]
  containers: Choice[]
}) {
  const ordered = holdingsInOrder(doc, points)
  const setHolding = (id: string, patch: Partial<ItemHolding>) => edit(d => ({ ...d, holdings: d.holdings.map(h => (h.id === id ? { ...h, ...patch } : h)) }), `holding.${id}`)
  const add = () => edit(d => ({ ...d, holdings: [...d.holdings, { id: nextId(d.holdings, 'h'), holders: [], at: nextPointAfter(d, points), note: '', amount: d.counted ? 1 : null }] }), 'holdings')
  // Choosing what kind of holder a holding names starts it with the first one there is.
  const firstOf: Record<HolderKind, string[]> = { chars: characters[0] ? [characters[0].ref] : [], place: places[0] ? [places[0].ref] : [], item: containers[0] ? [containers[0].ref] : [], nobody: [] }
  const choices = (list: Choice[], current: string | undefined) => (
    <>
      {list.map(c => <option key={c.ref} value={c.ref}>{c.label}</option>)}
      {current && !list.some(c => c.ref === current) && <option value={current}>{holderLabel(current)}</option>}
    </>
  )
  return (
    <section className="charPanel charWide" aria-label="Who has it">
      <header className="charPanelHead">
        <h3 className="charPanelTitle">Who has it</h3>
        <button type="button" className="charIconBtn" aria-label="Add a holding" title="Add a holding (who has the item from a chapter or scene on)" disabled={doc.holdings.length >= ITEM_MAX_HOLDINGS} onClick={add}><PlusIcon size={16} /></button>
      </header>
      <p className="charHint" role="status">{now === 'Nobody has said' ? 'Nobody has said who has it yet.' : `At ${atName}: ${now}.`}</p>
      <p className="charHint">A holding is who has the item from a chapter or scene until the next: characters (together, if more than one), a place (a vault, a shelf), another item it is inside (it goes wherever that goes) or nobody known (lost, hidden, not made yet).{doc.counted ? ' A counted item can be shared out: each set of holders keeps its own amount.' : ''}</p>
      <ul className="charList2">
        {ordered.map((h, i) => {
          const kind = holderKind(h)
          const others = characters.filter(c => !h.holders.includes(c.ref))
          return (
            <li key={h.id} className="charItem charItem--col" aria-label={`Holding ${i + 1}`}>
              <div className="charRow">
                <select
                  className="charSelect charSelect--auto" aria-label={`Who has it in holding ${h.id}`} value={kind}
                  onChange={e => { const k = e.target.value as HolderKind; setHolding(h.id, { holders: firstOf[k] }) }}
                >
                  {HOLDER_KINDS.map(k => <option key={k.id} value={k.id} disabled={k.id !== 'nobody' && k.id !== kind && firstOf[k.id].length === 0}>{k.label}</option>)}
                </select>
                <select className="charSelect charSelect--auto" aria-label={`From when in holding ${h.id}`} value={h.at} onChange={e => setHolding(h.id, { at: e.target.value })}>
                  <option value="">From the start</option>
                  {points.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                  {h.at !== '' && !points.some(p => p.id === h.at) && <option value={h.at}>{pointName(h.at)}</option>}
                </select>
                {doc.counted && (
                  <input
                    className="charInput itemAmount" type="number" min={0} max={ITEM_MAX_AMOUNT} aria-label={`How many in holding ${h.id}`} value={h.amount ?? ''}
                    onChange={e => { const n = e.target.value === '' ? null : Math.max(0, Math.min(ITEM_MAX_AMOUNT, Math.floor(Number(e.target.value)))); setHolding(h.id, { amount: Number.isFinite(n) ? n : null }) }}
                  />
                )}
                <button type="button" className="charIconBtn" aria-label={`Remove holding ${h.id}`} title="Remove this holding" onClick={() => edit(d => ({ ...d, holdings: d.holdings.filter(x => x.id !== h.id) }), 'holdings')}><TrashIcon size={16} /></button>
              </div>
              {kind === 'chars' && (
                <div className="itemHolders" role="group" aria-label={`Characters in holding ${h.id}`}>
                  {h.holders.map(ref => (
                    <span key={ref} className="itemHolder">
                      {holderLabel(ref)}
                      {h.holders.length > 1 && (
                        <button type="button" className="itemHolderOff" aria-label={`Take ${holderLabel(ref)} off holding ${h.id}`} title={`Take ${holderLabel(ref)} off`} onClick={() => setHolding(h.id, { holders: h.holders.filter(r => r !== ref) })}><CloseIcon size={12} /></button>
                      )}
                    </span>
                  ))}
                  {others.length > 0 && h.holders.length < ITEM_MAX_HOLDERS && (
                    <select className="charSelect charSelect--auto" aria-label={`Add a character to holding ${h.id}`} value="" onChange={e => { if (e.target.value) setHolding(h.id, { holders: [...h.holders, e.target.value] }) }}>
                      <option value="">With…</option>
                      {others.map(c => <option key={c.ref} value={c.ref}>{c.label}</option>)}
                    </select>
                  )}
                </div>
              )}
              {kind === 'place' && (
                <select className="charSelect charSelect--auto" aria-label={`Place in holding ${h.id}`} value={h.holders[0]} onChange={e => setHolding(h.id, { holders: [e.target.value] })}>
                  {choices(places, h.holders[0])}
                </select>
              )}
              {kind === 'item' && (
                <select className="charSelect charSelect--auto" aria-label={`Item it is inside in holding ${h.id}`} value={h.holders[0]} onChange={e => setHolding(h.id, { holders: [e.target.value] })}>
                  {choices(containers, h.holders[0])}
                </select>
              )}
              <TextField label={`Note on holding ${h.id}`} value={h.note} max={500} onChange={v => setHolding(h.id, { note: v })} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}
