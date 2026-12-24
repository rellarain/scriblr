import { useState } from 'react'
import type { OutlineNode, PlotNode } from '../../../../../api/types'
import { ChevronDownIcon, ChevronRightIcon, MapIcon, SearchIcon } from '../../../../icons'
import { nodeLabel } from '../../plotTree'
import { placeChain, placeLevelName, placesUnder, settingPlaces } from '../../settingLevels'
import { useStoredState } from '../../storage'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import type { OutlineIndex } from '../plot/assigning'
import { nodeLook } from '../plot/plotLook'
import { placesFound, recentPlaces } from './settingsUp'

// Choosing a place for a scene, a chapter or a book (Setting and Timeline ST9): a place at any level of the Setting tree. The places used nearest
// before it in its book come first; then the tree, with a search that finds a place by a word of its name and shows the way down to it, or the
// places level by level, going into one at a time (a trail leads back up).

export default function PlacePicker({ w, ix, node, taken, onPick }: {
  w: WriterWorkspace
  ix: OutlineIndex
  node: OutlineNode
  // The places it has already (they cannot be chosen again).
  taken: string[]
  onPick: (id: string) => void
}) {
  const [view, setView] = useStoredState<'tree' | 'levels'>('scriblr.writer.bookcase.placePicker', 'tree')
  const [query, setQuery] = useState('')
  // A small Setting starts open all the way down; a large one at its top places.
  const [open, setOpen] = useState<Set<string>>(() => new Set(settingPlaces(w.plotNodes).length <= 30 ? settingPlaces(w.plotNodes).map(p => p.id) : []))
  const [inside, setInside] = useState<string | null>(null)
  const byId = w.plotNodeById
  const places = settingPlaces(w.plotNodes)
  const kids = (id: string | null) => placesUnder(w.plotNodes, id)
  const recent = recentPlaces(ix, node).filter(id => !taken.includes(id) && byId.get(id)?.kind === 'place')
  const search = query.trim() ? placesFound(places, query, byId) : null
  const here = inside ? byId.get(inside) : undefined

  const pick = (p: PlotNode) => {
    const has = taken.includes(p.id)
    return (
      <button
        type="button" className="bkChip bkChip--hued bkPlacePick" style={nodeLook(p, byId, w.projectHue)} disabled={has}
        aria-label={nodeLabel(p)} title={has ? 'Here already' : `${placeLevelName(p)}: choose it`} onClick={() => onPick(p.id)}
      >
        {nodeLabel(p)}<span className="bkPlaceLevel">{placeLevelName(p)}</span>
      </button>
    )
  }
  const tree = (parent: string | null, depth: number): JSX.Element | null => {
    const list = kids(parent).filter(p => !search || search.shown.has(p.id))
    if (list.length === 0) return null
    return (
      <ul className="bkPlaceTree" style={depth ? { marginLeft: 14 } : undefined}>
        {list.map(p => {
          const more = kids(p.id).some(k => !search || search.shown.has(k.id))
          const isOpen = !!search || open.has(p.id)
          return (
            <li key={p.id}>
              <span className="bkPlaceRow">
                {more
                  ? <button type="button" className="bkIcon" aria-expanded={isOpen} aria-label={`${isOpen ? 'Fold' : 'Open'} ${nodeLabel(p)}`} title={isOpen ? 'Fold' : 'Show the places in it'} disabled={!!search} onClick={() => setOpen(prev => { const next = new Set(prev); if (next.has(p.id)) next.delete(p.id); else next.add(p.id); return next })}>{isOpen ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}</button>
                  : <span className="bkPlaceGap" />}
                {pick(p)}
              </span>
              {more && isOpen && tree(p.id, depth + 1)}
            </li>
          )
        })}
      </ul>
    )
  }

  if (places.length === 0) {
    return (
      <div className="bkChips">
        <span className="bkSoft">No places yet: they are made in the Plot, under Setting.</span>
      </div>
    )
  }
  return (
    <div className="bkPlacePicker">
      {recent.length > 0 && !search && (
        <div className="bkChips" role="group" aria-label="Used nearest in the book">
          <span className="bkLab">Recent</span>
          {recent.map(id => <span key={id} className="bkPlaceRecent">{pick(byId.get(id)!)}</span>)}
        </div>
      )}
      <div className="bkRow bkRow--wrap">
        <label className="bkPlaceFind"><SearchIcon size={13} /><input type="search" value={query} placeholder="Find a place" aria-label="Find a place" onChange={e => setQuery(e.target.value)} /></label>
        <div className="bkSeg" role="group" aria-label="How the places are shown">
          <button type="button" aria-pressed={view === 'tree'} onClick={() => setView('tree')}>Tree</button>
          <button type="button" aria-pressed={view === 'levels'} onClick={() => setView('levels')}>Level by level</button>
        </div>
      </div>
      {search && search.found.size === 0 && <span className="bkSoft">No place is called that.</span>}
      {view === 'tree' || search
        ? (view === 'tree' ? tree(null, 0) : (
          <ul className="bkPlaceTree">
            {places.filter(p => search!.found.has(p.id)).map(p => (
              <li key={p.id}><span className="bkPlaceRow">{pick(p)}<span className="bkSoft bkPlaceWay">{placeChain(p, byId).slice(0, -1).map(nodeLabel).join(' \u203a ')}</span></span></li>
            ))}
          </ul>
        ))
        : (
          <div className="bkStack">
            <div className="bkChips" role="group" aria-label="Where you are">
              <button type="button" className="bkChip" onClick={() => setInside(null)}><MapIcon size={12} />All places</button>
              {here && placeChain(here, byId).map(p => <button key={p.id} type="button" className="bkChip" onClick={() => setInside(p.id)}>{nodeLabel(p)}</button>)}
            </div>
            <ul className="bkPlaceTree">
              {kids(here?.id ?? null).map(p => (
                <li key={p.id}>
                  <span className="bkPlaceRow">
                    {pick(p)}
                    {kids(p.id).length > 0 && <button type="button" className="bkIcon" aria-label={`Go into ${nodeLabel(p)}`} title={`The places in ${nodeLabel(p)}`} onClick={() => setInside(p.id)}><ChevronRightIcon size={13} /></button>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
    </div>
  )
}
