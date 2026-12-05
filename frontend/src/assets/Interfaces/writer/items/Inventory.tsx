import { useState } from 'react'
import type { ItemDoc, OutlineNode } from '../../../../api/types'
import { BagIcon, EyeOffIcon, ExportIcon, ForwardIcon, PinIcon } from '../../../icons'
import { useCast } from '../characters/castStore'
import { nearestOfKind } from '../outlineTree'
import { handOver } from './handOver'
import { ActionStatus, CONSOLE_LOOK, HandOverForm, QuickAdd, useItemActions } from './ItemHandOver'
import { contentsAt, holdingsAt, itemsHeldBy, lookAt } from './itemModel'
import { ItemPicture } from './ItemPicture'
import { openItem } from './openItem'
import { useItemWorld } from './useItemWorld'
import './items.scss'

// A character's inventory at a point of the story (the last scene they are tagged in, to start with): what they have then, alone or with others, and what is inside it. Each
// item can be handed over from that point as one action: given (to characters, or a share of a counted item), dropped at the scene's place, lost (nobody known) or put
// into another item they have; what is inside can be taken out. A name typed under the list takes an item from the library or makes a new one, held by them from then.
// `start` is the point it opens at instead (the Look section's point of the story).
export function Inventory({ projectId, characterId, outline, start }: { projectId: string; characterId: string; outline: OutlineNode[]; start?: string }) {
  const world = useItemWorld(projectId, outline)
  const { cast } = useCast(projectId)
  const me = `char:${characterId}`
  const name = cast.find(c => c.id === characterId)?.name ?? 'them'
  const tagged = cast.find(c => c.id === characterId)?.appearances ?? []
  const lastTagged = [...world.points].reverse().find(p => tagged.includes(p.id))?.id ?? ''
  const [chosen, setChosen] = useState<string | null>(start ?? null)
  const at = chosen ?? lastTagged
  const actions = useItemActions(projectId)
  const [form, setForm] = useState<{ id: string; mode: 'give' | 'putIn' } | null>(null)

  const pointId = at || null
  const held = itemsHeldBy(world.items, me, world.points, pointId)
  const pointName = at ? world.points.find(p => p.id === at)?.title ?? 'a part that is gone' : ''
  // The place of the point: a scene's own Location, else the one it takes from the scenes before it in its chapter (a chapter has none).
  const place = (() => {
    const node = outline.find(n => n.id === at)
    if (!node || node.kind !== 'scene') return null
    const chapter = nearestOfKind(outline, at, 'chapter')
    const scenes = world.points.filter(p => p.kind === 'scene' && nearestOfKind(outline, p.id, 'chapter')?.id === chapter?.id).map(p => outline.find(n => n.id === p.id)!).filter(Boolean)
    return world.settingOf(node, scenes).place
  })()
  const mine = (item: ItemDoc) => holdingsAt(item, world.points, at).find(h => h.holders.includes(me))?.holders ?? [me]
  const amountOf = (item: ItemDoc, holder: string) => (item.counted ? holdingsAt(item, world.points, pointId).filter(h => h.holders.includes(holder)).reduce((n, h) => n + (h.amount ?? 0), 0) : null)
  const act = (item: ItemDoc, from: string[], to: string[], words: string) => {
    setForm(null)
    void actions.apply(item.id, fresh => handOver(fresh, world.points, { at, from, to }), `${words}, from ${pointName}.`)
  }
  const tools = (item: ItemDoc) => (
    <span className="charTools">
      <button type="button" className="charIconBtn" aria-label={`Give ${item.name}`} title={item.counted ? 'Give or split…' : 'Give to…'} aria-pressed={form?.id === item.id && form.mode === 'give'} onClick={() => setForm(f => (f?.id === item.id && f.mode === 'give' ? null : { id: item.id, mode: 'give' }))}><ForwardIcon size={14} /></button>
      <button type="button" className="charIconBtn" aria-label={`Drop ${item.name} here`} title={place ? `Drop it here (left at ${world.label(place)})` : 'This scene has no place to leave it at'} disabled={!place} onClick={() => place && act(item, mine(item), [place], `Left ${item.name} at ${world.label(place)}`)}><PinIcon size={14} /></button>
      <button type="button" className="charIconBtn" aria-label={`Lose ${item.name}`} title="Lose it (nobody known has it then)" onClick={() => act(item, mine(item), [], `Lost ${item.name}`)}><EyeOffIcon size={14} /></button>
      <button type="button" className="charIconBtn" aria-label={`Put ${item.name} in another item`} title="Put it in…" aria-pressed={form?.id === item.id && form.mode === 'putIn'} onClick={() => setForm(f => (f?.id === item.id && f.mode === 'putIn' ? null : { id: item.id, mode: 'putIn' }))}><BagIcon size={14} /></button>
    </span>
  )
  const amount = (item: ItemDoc, holder: string) => { const n = amountOf(item, holder); return n === null ? '' : ` · ${n.toLocaleString()}` }

  return (
    <section className="itemCarried itemInventory" aria-label="Inventory">
      <h4 className="itemCarriedTitle"><BagIcon size={14} />Inventory</h4>
      <select className="charSelect" aria-label="Inventory at" value={at} onChange={e => { setChosen(e.target.value); setForm(null); actions.clear() }}>
        <option value="">At the end of the story</option>
        {world.points.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      {held.length === 0 && <p className="charHint">{pointId ? `${name} has nothing at ${pointName}.` : `${name} has nothing at the end of the story.`}</p>}
      <ul className="itemCarriedList">
        {held.map(item => {
          const contents = contentsAt(world.items, item.id, world.points, pointId)
          return (
            <li key={item.id} className="itemInvItem">
              <div className="itemInvRow">
                <button type="button" className="itemCarriedOpen" aria-label={`Open ${item.name}`} title={`Open ${item.name} in Items`} onClick={() => openItem(item.id)}>
                  <ItemPicture {...lookAt(item, world.points, pointId)} size={20} />
                  <span>{item.name}{amount(item, me)}</span>
                  {item.wornAs && <span className="itemKind" title="Worn: drawn on the figure while they have it">Worn</span>}
                </button>
                {pointId && tools(item)}
              </div>
              {form?.id === item.id && pointId && (
                <HandOverForm
                  key={`${form.id}.${form.mode}`} projectId={projectId} outline={outline} itemId={item.id} at={at} from={mine(item)} mode={form.mode}
                  look={CONSOLE_LOOK} actions={actions} onDone={() => setForm(null)} onCancel={() => setForm(null)}
                />
              )}
              {contents.length > 0 && (
                <ul className="itemCarriedList itemCarriedInside" aria-label={`Inside ${item.name}`}>
                  {contents.map(c => (
                    <li key={c.id} className="itemInvRow">
                      <button type="button" className="itemCarriedOpen itemCarriedOpen--inside" aria-label={`Open ${c.name}`} title={`Open ${c.name} in Items`} onClick={() => openItem(c.id)}>
                        <ItemPicture {...lookAt(c, world.points, pointId)} size={20} />
                        <span>{c.name}{amount(c, `item:${item.id}`)}</span>
                        <span className="itemCarriedWhen">inside {item.name}</span>
                      </button>
                      {pointId && (
                        <button type="button" className="charIconBtn" aria-label={`Take ${c.name} out of ${item.name}`} title={`Take it out (${name} has it then)`} onClick={() => act(c, [`item:${item.id}`], [me], `Took ${c.name} out of ${item.name}`)}><ExportIcon size={14} /></button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
      {pointId
        ? <QuickAdd projectId={projectId} outline={outline} target={[me]} targetName={`with ${name}`} at={at} look={CONSOLE_LOOK} actions={actions} label={`Add an item to ${name}'s inventory`} />
        : <p className="charHint">Choose a chapter or scene to hand things over or add them from there.</p>}
      <ActionStatus actions={actions} look={CONSOLE_LOOK} />
    </section>
  )
}
