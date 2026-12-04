import { useState } from 'react'
import { ITEM_MAX_AMOUNT } from '../../../../api/types'
import { handOver, takeHere } from './handOver'
import { whoHasIt, type Spotted } from './itemModel'
import { PAPER_LOOK, type ItemActions } from './ItemHandOver'
import type { ChapterSpotted } from './useSpotted'
import './items.scss'

// The Draft's Items tile, under the chapter's items: the item names in the text that no holding places in their scene, each to record (who has it there, from when) or
// set aside (the word is not this item; it is kept on the item, so it is not listed again for that scene). Nothing changes until one of them is pressed.
export function SpottedItems({ found, sceneName, actions }: {
  found: ChapterSpotted
  // A scene's name as the tile says it ("Scene 3"; the chapter's for a chapter with no scenes).
  sceneName: (id: string) => string
  actions: ItemActions
}) {
  if (found.spotted.length === 0) return null
  return (
    <div className="itemNear itemSpotted" role="group" aria-label="Mentioned here, not recorded">
      <span className="itemNearTitle">Mentioned here, not recorded <span className="itemSpotCount">{found.spotted.length}</span></span>
      {found.spotted.map(s => <SpottedEntry key={`${s.item.id}.${s.pointId}`} spot={s} found={found} sceneName={sceneName} actions={actions} />)}
      <span className="itemNearWho">Nothing changes until you press Record.</span>
    </div>
  )
}

function SpottedEntry({ spot, found, sceneName, actions }: { spot: Spotted; found: ChapterSpotted; sceneName: (id: string) => string; actions: ItemActions }) {
  const { world } = found
  const setting = found.settings.find(s => s.pointId === spot.pointId)
  const inScene = setting?.cast ?? []
  const others = world.cast.map(c => `char:${c.id}`).filter(r => !inScene.includes(r))
  const [who, setWho] = useState<string>(inScene[0] ?? setting?.place ?? 'nobody')
  const [when, setWhen] = useState(spot.pointId)
  const [many, setMany] = useState(1)
  const item = spot.item
  const to = who === 'nobody' ? [] : [who]
  const pointTitle = world.points.find(p => p.id === when)?.title ?? 'a part that is gone'
  const now = whoHasIt(item, world.items, world.points, spot.pointId, world.label)

  const record = () => {
    void actions.apply(item.id, fresh => (fresh.counted ? takeHere(fresh, to, when, many) : handOver(fresh, world.points, { at: when, from: [], to })), `Recorded ${item.name}: ${to.length ? world.label(to[0]) : 'nobody known'} from ${pointTitle}.`)
  }
  const setAside = () => {
    void actions.change(
      item.id, fresh => ({ ...fresh, setAside: [...(fresh.setAside ?? []).filter(id => id !== spot.pointId), spot.pointId] }),
      `Set aside: the word in ${sceneName(spot.pointId)} is not ${item.name}.`,
      fresh => ({ ...fresh, setAside: (fresh.setAside ?? []).filter(id => id !== spot.pointId) }),
    )
  }

  return (
    <div className="itemSpot" role="group" aria-label={`Record ${item.name}`}>
      <span className="itemNearName">{item.name}</span>
      <span className="itemNearWho">Named in {sceneName(spot.pointId)}: “{spot.quote}”</span>
      <span className="itemNearWho">{now === 'Nobody has said' ? 'No holding has it yet.' : `No holding has it here; then: ${now}.`}</span>
      <select className={PAPER_LOOK.field} aria-label={`Who has ${item.name}`} value={who} onChange={e => setWho(e.target.value)}>
        {inScene.map(r => <option key={r} value={r}>{world.label(r)} (in the scene)</option>)}
        {others.map(r => <option key={r} value={r}>{world.label(r)}</option>)}
        {setting?.place && <option value={setting.place}>{`Kept at ${world.label(setting.place)}`}</option>}
        <option value="nobody">Nobody known</option>
      </select>
      <select className={PAPER_LOOK.field} aria-label={`From when ${item.name} is there`} value={when} onChange={e => setWhen(e.target.value)}>
        {world.points.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      {item.counted && (
        <label className="itemFormRow">
          <span>How many</span>
          <input className={PAPER_LOOK.field} type="number" min={1} max={ITEM_MAX_AMOUNT} aria-label={`How many of ${item.name}`} value={many} onChange={e => setMany(Math.max(1, Math.min(ITEM_MAX_AMOUNT, Math.floor(Number(e.target.value)) || 1)))} />
        </label>
      )}
      <span className="itemFormActions">
        <button type="button" className={PAPER_LOOK.button} onClick={setAside}>Not this item</button>
        <button type="button" className={PAPER_LOOK.main} onClick={record}>Record</button>
      </span>
    </div>
  )
}
