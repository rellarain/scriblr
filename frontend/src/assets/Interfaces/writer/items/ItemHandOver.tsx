import { useState } from 'react'
import type { ItemDoc, OutlineNode } from '../../../../api/types'
import { ITEM_MAX_AMOUNT } from '../../../../api/types'
import { ForwardIcon, PlusIcon, UndoIcon } from '../../../icons'
import { taggedOn, useCast } from '../characters/castStore'
import { containersFor, handOver, shareAt, takeHere, undoHandOver, type HandOver } from './handOver'
import { holdingsAt, namesOf, whoHasIt } from './itemModel'
import { changeItem, makeItem } from './itemWrites'
import { useItemWorld } from './useItemWorld'
import './items.scss'

// Hand-overs and quick add, wherever items are near writing: the form that gives an item (or puts it into another), the field that takes an item from the library or
// makes a new one, and the line that says what was done, with Undo. Each writes through itemWrites.ts (the Items console's waiting edits are saved first).

// The classes of the fields and buttons: the consoles' (characters.scss) or the paper's (the Draft's card, _paragraphs.scss).
export interface FormLook { field: string; chip: string; chipOn: string; button: string; main: string; hint: string }
export const CONSOLE_LOOK: FormLook = { field: 'charSelect charSelect--auto', chip: 'charChip', chipOn: 'charChip', button: 'charChip', main: 'charChip itemFormMain', hint: 'charHint' }
export const PAPER_LOOK: FormLook = { field: 'wrParaPinSelect', chip: 'wrParaDest', chipOn: 'wrParaDest wrParaDest--on', button: 'wrParaBtn', main: 'wrParaBtn wrParaBtn--main', hint: 'wrParaMoveHint' }

const message = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback)

// What was done last, with a way to undo it, and what went wrong.
export function useItemActions(projectId: string) {
  const [last, setLast] = useState<{ text: string; undo?: () => Promise<unknown> } | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Change an item by a hand-over (`make` gets it fresh); false when it could not be done.
  async function apply(itemId: string, make: (fresh: ItemDoc) => { item: ItemDoc; added: string[] } | null, text: string): Promise<boolean> {
    setError(null)
    let added: string[] = []
    try {
      const saved = await changeItem(projectId, itemId, fresh => { const r = make(fresh); if (!r) return null; added = r.added; return r.item })
      if (!saved) { setError('That cannot be done here: nothing to hand over, or the item would go inside itself.'); return false }
      setLast({ text, undo: async () => { setLast(null); await changeItem(projectId, itemId, f => undoHandOver(f, added)) } })
      return true
    } catch (err) {
      setError(message(err, 'That could not be saved.'))
      return false
    }
  }
  // Any other change of an item (set a word aside), with its own undo.
  async function change(itemId: string, edit: (fresh: ItemDoc) => ItemDoc | null, text: string, undo?: (fresh: ItemDoc) => ItemDoc): Promise<boolean> {
    setError(null)
    try {
      const saved = await changeItem(projectId, itemId, edit)
      if (!saved) return false
      setLast({ text, undo: undo && (async () => { setLast(null); await changeItem(projectId, itemId, undo) }) })
      return true
    } catch (err) {
      setError(message(err, 'That could not be saved.'))
      return false
    }
  }
  async function make(name: string, place: (made: ItemDoc) => ItemDoc | null, text: string): Promise<boolean> {
    setError(null)
    try {
      await makeItem(projectId, name, place)
      setLast({ text })
      return true
    } catch (err) {
      setError(message(err, 'The item could not be made.'))
      return false
    }
  }
  return { last, error, apply, change, make, clear: () => { setLast(null); setError(null) } }
}
export type ItemActions = ReturnType<typeof useItemActions>

export function ActionStatus({ actions, look }: { actions: ItemActions; look: FormLook }) {
  if (actions.error) return <p className={look.hint} role="alert">{actions.error}</p>
  if (!actions.last) return null
  return (
    <p className={`${look.hint} itemDone`} role="status">
      {actions.last.text}
      {actions.last.undo && <button type="button" className={look.button} onClick={() => { void actions.last?.undo?.() }}><UndoIcon size={12} />Undo</button>}
    </p>
  )
}

// Give an item (to characters, together if more than one) or put it into another item, from a point of the story on. `from` is who has it now (null: choose among the
// shares of a counted item). It says what will be true then before it is saved.
export function HandOverForm({ projectId, outline, itemId, at, from, mode, look, actions, onDone, onCancel }: {
  projectId: string
  outline: OutlineNode[]
  itemId: string
  at: string
  from: string[] | null
  mode: 'give' | 'putIn'
  look: FormLook
  actions: ItemActions
  onDone: () => void
  onCancel: () => void
}) {
  const world = useItemWorld(projectId, outline)
  const { cast } = useCast(projectId)
  const item = world.items.find(i => i.id === itemId)
  const [when, setWhen] = useState(at)
  const shares = item ? holdingsAt(item, world.points, when) : []
  const [share, setShare] = useState(0)
  const giver = from ?? shares[Math.min(share, Math.max(0, shares.length - 1))]?.holders ?? []
  const [to, setTo] = useState<string[]>([])
  const [into, setInto] = useState('')
  const has = item?.counted ? shareAt(item, world.points, giver, when) : 0
  const [amount, setAmount] = useState<number | null>(null)
  const [note, setNote] = useState('')
  if (!item) return null

  const inScene = taggedOn(cast, when).map(c => `char:${c.id}`).filter(r => !giver.includes(r))
  const others = cast.map(c => `char:${c.id}`).filter(r => !giver.includes(r) && !inScene.includes(r) && !to.includes(r))
  const containers = mode === 'putIn' ? containersFor(item, world.items, world.points, when, giver) : []
  const target = mode === 'give' ? to : into ? [into] : (containers[0] ? [`item:${containers[0].id}`] : [])
  const plan: HandOver = { at: when, from: giver, to: target, amount: item.counted ? amount ?? has : null, note }
  const result = target.length > 0 ? handOver(item, world.points, plan) : null
  const after = result ? whoHasIt(result.item, world.items.map(i => (i.id === item.id ? result.item : i)), world.points, when, world.label) : ''
  const pointName = world.points.find(p => p.id === when)?.label ?? 'a part of the book that is gone'
  const pointTitle = world.points.find(p => p.id === when)?.title ?? 'a part that is gone'
  const verb = mode === 'give' ? 'Give' : 'Put in'
  const toggle = (ref: string) => setTo(list => (list.includes(ref) ? list.filter(r => r !== ref) : [...list, ref]))

  async function submit() {
    if (!result) return
    const words = mode === 'give' ? `Gave ${item!.name} to ${namesOf(target.map(world.label))}` : `Put ${item!.name} in ${world.label(target[0])}`
    if (await actions.apply(item!.id, fresh => handOver(fresh, world.points, plan), `${words}, from ${pointTitle}.`)) onDone()
  }

  return (
    <div className="itemForm" role="group" aria-label={`${verb} ${item.name}`} onKeyDown={e => { if (e.key === 'Escape') onCancel() }}>
      <span className="itemFormHead">{mode === 'give' ? `Give ${item.name}` : `Put ${item.name} in…`}</span>
      {from === null && item.counted && shares.length > 1 && (
        <select className={look.field} aria-label="From whose share" value={share} onChange={e => setShare(Number(e.target.value))}>
          {shares.map((h, i) => <option key={h.id} value={i}>{`${h.holders.length ? namesOf(h.holders.map(world.label)) : 'Nobody known'} (${h.amount ?? 0})`}</option>)}
        </select>
      )}
      {mode === 'give' ? (
        <div className="itemFormTo" role="group" aria-label="To">
          {[...inScene, ...to.filter(r => !inScene.includes(r))].map(ref => (
            <button key={ref} type="button" className={to.includes(ref) ? look.chipOn : look.chip} aria-pressed={to.includes(ref)} onClick={() => toggle(ref)}>{world.label(ref)}</button>
          ))}
          {others.length > 0 && (
            <select className={look.field} aria-label={inScene.length ? 'Someone else' : 'To whom'} value="" onChange={e => { if (e.target.value) toggle(e.target.value) }}>
              <option value="">{inScene.length ? 'Someone else…' : 'To whom…'}</option>
              {others.map(ref => <option key={ref} value={ref}>{world.label(ref)}</option>)}
            </select>
          )}
        </div>
      ) : containers.length === 0
        ? <span className={look.hint}>Nothing here that it could go into.</span>
        : (
          <select className={look.field} aria-label="Into" value={target[0] ?? ''} onChange={e => setInto(e.target.value)}>
            {containers.map(c => <option key={c.id} value={`item:${c.id}`}>{c.name}</option>)}
          </select>
        )}
      {item.counted && (
        <label className="itemFormRow">
          <span>How many of {has.toLocaleString()}</span>
          <input
            className={look.field} type="number" min={1} max={Math.min(has, ITEM_MAX_AMOUNT)} aria-label="How many" value={amount ?? has}
            onChange={e => { const n = Math.floor(Number(e.target.value)); setAmount(Number.isFinite(n) ? Math.max(0, Math.min(has, n)) : null) }}
          />
        </label>
      )}
      <select className={look.field} aria-label="From when" value={when} onChange={e => setWhen(e.target.value)}>
        {world.points.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      <input className={look.field} aria-label="Note" placeholder="Note (optional)" value={note} maxLength={500} onChange={e => setNote(e.target.value)} />
      {result && <span className={look.hint}>From {pointName}: {after}.</span>}
      <span className="itemFormActions">
        <button type="button" className={look.button} onClick={onCancel}>Cancel</button>
        <button type="button" className={look.main} disabled={!result} onClick={() => { void submit() }}>{verb}</button>
      </span>
    </div>
  )
}

// The Draft's item card: Hand over… opens the form for the item from the moment's scene on (who has it there gives it; a counted one asks whose share).
export function CardHandOver({ projectId, outline, itemId, at }: { projectId: string; outline: OutlineNode[]; itemId: string; at: string }) {
  const world = useItemWorld(projectId, outline)
  const actions = useItemActions(projectId)
  const [open, setOpen] = useState(false)
  const item = world.items.find(i => i.id === itemId)
  if (!item) return null
  const from = item.counted ? null : holdingsAt(item, world.points, at)[0]?.holders ?? []
  return (
    <>
      {open
        ? <HandOverForm projectId={projectId} outline={outline} itemId={itemId} at={at} from={from} mode="give" look={PAPER_LOOK} actions={actions} onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />
        : <button type="button" className="wrParaBtn wrItemCardOpen" onClick={() => { actions.clear(); setOpen(true) }}><ForwardIcon size={14} />Hand over…</button>}
      <ActionStatus actions={actions} look={PAPER_LOOK} />
    </>
  )
}

// Type a name to take an item from the library here or make a new one: given to `target` (holder refs; none: nobody known) from `at` on. Enter takes the item of that exact
// name, else makes it.
export function QuickAdd({ projectId, outline, target, targetName, at, look, actions, label = 'Add an item here' }: {
  projectId: string
  outline: OutlineNode[]
  target: string[]
  // Who it is with, in words ("Ada", "kept at The vault", "with nobody known").
  targetName: string
  at: string
  look: FormLook
  actions: ItemActions
  label?: string
}) {
  const world = useItemWorld(projectId, outline)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const q = text.trim().toLowerCase()
  const found = q ? world.items.filter(i => i.name.toLowerCase().includes(q)).slice(0, 5) : []
  const exact = world.items.find(i => i.name.trim().toLowerCase() === q)
  const pointName = world.points.find(p => p.id === at)?.title ?? 'here'

  async function take(item: ItemDoc) {
    setBusy(true)
    const done = await actions.apply(item.id, fresh => takeHere(fresh, target, at), `${item.name} is ${targetName} from ${pointName}.`)
    setBusy(false)
    if (done) setText('')
  }
  async function make() {
    const name = text.trim()
    if (!name) return
    setBusy(true)
    const done = await actions.make(name, made => takeHere(made, target, at)?.item ?? null, `Made ${name}, ${targetName} from ${pointName}.`)
    setBusy(false)
    if (done) setText('')
  }

  return (
    <div className="itemQuick">
      <input
        className={look.field} aria-label={label} placeholder={label} value={text} maxLength={120} disabled={busy}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (exact) void take(exact); else void make() } }}
      />
      {q && (
        <div className="itemQuickList" role="group" aria-label="Items to add">
          {found.map(i => (
            <button key={i.id} type="button" className={look.chip} disabled={busy} onClick={() => { void take(i) }}>
              Take {i.name} here <span className="itemQuickWho">({whoHasIt(i, world.items, world.points, at, world.label)})</span>
            </button>
          ))}
          {!exact && (
            <button type="button" className={look.chip} disabled={busy} onClick={() => { void make() }}>
              <PlusIcon size={12} />Make “{text.trim()}” a new item, {targetName} from here
            </button>
          )}
        </div>
      )}
    </div>
  )
}
