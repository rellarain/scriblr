import { useState } from 'react'
import type { MapLevel, PlotNode } from '../../../../../api/types'
import { hollow, knows } from '../../../../../lib/desk/knows'
import { ChevronRightIcon, PeopleIcon, PlusIcon } from '../../../../icons'
import { CharacterArt } from '../../characters/CharacterArt'
import { useCast } from '../../characters/castStore'
import { ELEMENT_LABEL, elementNodeOf, elementOfCategory } from '../../plotElements'
import { fieldIndex, textOf } from '../../plotFields'
import { isChoice } from '../../plotKinds'
import { nodeLabel, plotTrail, shownKeywords } from '../../plotTree'
import { MAP_LEVELS } from '../../maps/mapLevels'
import { refreshOutlines, thumbPath, type useOutlines } from '../../maps/placeOutlines'
import { isLine as takesLines, levelsInUse, levelsUnder } from '../../settingLevels'
import { AutoTextarea } from '../../shared'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import type { OutlineIndex } from '../../bookcase/plot/assigning'
import { AssignSquare, placeName } from '../../bookcase/plot/assignTool'
import { placementsOf } from '../../plotPlacement'
import MenuButton, { type MenuItem } from '../draft/DeskMenu'
import { hasTools, whereSay } from '../../bookcase/plot/NodePane'
import { nodeLook } from '../../bookcase/plot/plotLook'
import LevelChips from './LevelChips'

// (What a place is, its level, is said by the chips under this line.)
const kindOf = (n: PlotNode): string => (n.kind === 'place' ? 'Place' : n.kind === 'element' ? 'Element' : n.characterId ? 'Character' : n.itemId ? 'Item' : `${n.kind[0].toUpperCase()}${n.kind.slice(1)}`)

// A node of the plot as a short card, under its own row in the Plot tab (the Writer as a desk, D6): what it is and where it is filed, its picture, its
// name and its description (typed here), its keywords, its plotpoints with where each is, and Edit, which opens everything else about it in the
// widened side. A character's, an item's and a place's name is its own thing's (given in its tools), so it is not typed here.
export default function ShortCard({ w, ix, node, depth = 0, outlines, onEdit, onAddPoint }: {
  w: WriterWorkspace
  ix: OutlineIndex
  node: PlotNode
  // How far in its row is, in the tree.
  depth?: number
  outlines?: ReturnType<typeof useOutlines>
  // Its whole editor (`pointId`: with that plotpoint pointed at).
  onEdit: (pointId?: string) => void
  onAddPoint: () => void
}) {
  const byId = w.plotNodeById
  const cast = useCast(node.characterId ? w.activeProjectId : null)
  const them = node.characterId ? cast.cast.find(c => c.id === node.characterId) : undefined
  const isLine = takesLines(node), isElement = node.kind === 'element', thing = hasTools(node)
  const label = isElement ? ELEMENT_LABEL[elementOfCategory(node)] : nodeLabel(node)
  const top = node.kind === 'category' || (node.kind === 'place' && !node.parentId) ? node : plotTrail(node, byId)[0]
  const element = top && !isElement && elementOfCategory(top) !== 'custom' ? elementNodeOf(top, byId) : undefined
  // (A character, an item or a place says its element by what it is.)
  const trail = [...(element && !(thing && isLine) ? [ELEMENT_LABEL[elementOfCategory(element)]] : []), ...plotTrail(node, byId).map(nodeLabel)]
  const fields = fieldIndex(w.plotNodes)
  // (An answer to a choice or a short-text field describes its plotline; it is not a beat.)
  const beats = isLine ? (w.plotChildrenByParentId.get(node.id) ?? []).filter(p => p.kind === 'plotpoint' && !(p.fieldId && isChoice(fields.get(p.fieldId)?.def ?? {}))).sort((a, b) => a.order - b.order) : []
  const ownWords = shownKeywords(node).own
  const admin = node.adminBody?.trim()
  const outline = node.kind === 'place' && node.mapId ? outlines?.ofPlace.get(node.mapId) : undefined
  const thumb = outline ? thumbPath(outline, 44) : ''
  // A place's level, changed in one press (R0 FX3): the levels a place can be at where it is (those in use, deeper than the place it is inside),
  // and its own. Its map is set at that level first (one with nothing on it yet starts over as a map of that level): useWriterWorkspace.ts
  // `setPlaceLevel`.
  const [levelBusy, setLevelBusy] = useState(false)
  const [levelFailed, setLevelFailed] = useState(false)
  const parentPlace = node.kind === 'place' && node.parentId ? byId.get(node.parentId) : undefined
  const own: MapLevel = node.level ?? 'local'
  const levels = node.kind === 'place' ? MAP_LEVELS.filter(l => l === own || levelsUnder(parentPlace, levelsInUse(w.activeProject?.settings)).includes(l)) : []
  const setLevel = async (level: MapLevel) => {
    setLevelBusy(true); setLevelFailed(false)
    try {
      // (The map's picture in the tree and on the map pane is read again: it is another map now.)
      if (await w.setPlaceLevel(node.id, level) && node.mapId) void refreshOutlines(w.activeProjectId)
    } catch { setLevelFailed(true) } finally { setLevelBusy(false) }
  }
  return (
    <div className="dkPCard" role="group" aria-label={`${label}: its card`} data-card={node.id} style={{ ...nodeLook(node, byId, w.projectHue), marginLeft: depth * 12 }}>
      <span className="dkPCardIn"><b>{kindOf(node)}</b>{trail.length > 0 && <> in {trail.join(' \u203a ')}</>}</span>
      {node.kind === 'place' && levels.length > 1 && <LevelChips levels={levels} value={own} label={`What ${label} is`} busy={levelBusy} onPick={l => { void setLevel(l) }} />}
      {levelFailed && <p className="bkSoft" role="alert">Its level could not be changed. Try again.</p>}
      <div className="dkPCardTop">
        {them && <CharacterArt portrait={them.portrait} look={them.creatorLook} crop="bust" label={`${label}, portrait`} className="dkPArt" />}
        {thumb && <svg className="dkPArt dkPArt--map" viewBox="0 0 44 44" role="img" aria-label={`The outline of ${label}`}><path d={thumb} /></svg>}
        <div className="dkPCardText">
          {!node.locked && !isElement && !thing && (
            <input data-kf="" value={node.title} maxLength={200} placeholder={`${node.kind[0].toUpperCase()}${node.kind.slice(1)} title`} aria-label={`Title of ${label}`} onChange={e => w.updatePlotNodeField(node.id, 'title', e.target.value)} />
          )}
          {admin && !node.locked && <p className="bkSerif">{admin}</p>}
          {node.locked
            ? (textOf(node, byId).body.trim() !== '' ? <p className="bkSerif">{textOf(node, byId).body}</p> : <p className="bkSoft">The admin&rsquo;s: it is read, not changed.</p>)
            : <AutoTextarea className="bkSerif" rows={2} placeholder={admin ? 'Your notes' : 'A description'} value={node.body} aria-label={`Description of ${label}`} onChange={v => w.updatePlotNodeField(node.id, 'body', v)} />}
        </div>
      </div>
      {ownWords.length > 0 && <div className="bkChips"><span className="bkLab">Keywords</span>{ownWords.map(k => <span key={k} className="bkChip">{k}</span>)}</div>}
      {isLine && (
        <div className="dkPPoints" role="list" aria-label={`Plotpoints of ${label}`}>
          {beats.map(p => {
            const said = textOf(p, byId).title.trim() || 'Untitled'
            // Who knows of it, where it is placed: the two switches for each place (which characters is said in the Draft, where the scene's text is).
            const placed = placementsOf(p).flatMap(pl => { const at = ix.byId.get(pl.targetId); return at ? [{ pl, at }] : [] })
            const who: MenuItem[] = placed.flatMap(({ pl, at }): MenuItem[] => { const k = knows(pl); return [
              { head: true, label: placeName(ix, at) },
              { label: 'The reader knows', checked: k.reader, onPick: () => w.setPlotKnows(p.id, pl.id, { reader: !k.reader }) },
              { label: 'The characters know', checked: k.characters, onPick: () => w.setPlotKnows(p.id, pl.id, { characters: !k.characters }) },
            ] })
            const unknown = placed.length > 0 && placed.every(x => hollow(x.pl))
            return (
              <div key={p.id} role="listitem" className={`dkPPoint${unknown ? ' dkPPoint--hollow' : ''}${p.id === w.highlightedPointId ? ' bkLit' : ''}`} data-point={p.id} title={unknown ? 'The reader does not know this yet' : undefined}>
                <button type="button" className="bkGrow" title="Open it in the editor" onClick={() => onEdit(p.id)}>{said}</button>
                <span className="bkSoft">{whereSay(ix, p)}</span>
                {placed.length > 0 && <MenuButton className="bkIcon dkPWho" label={`Who knows of ${said}`} title="Who knows of it, where it is placed" items={who} wide={250}><PeopleIcon size={12} /></MenuButton>}
                <AssignSquare node={p} title={said} />
              </div>
            )
          })}
          {beats.length === 0 && <span className="bkSoft">No plotpoints yet.</span>}
        </div>
      )}
      <div className="bkRow">
        {isLine && !node.locked && <button type="button" className="bkBtn" onClick={onAddPoint}><PlusIcon size={13} /> Plotpoint</button>}
        <span className="bkGrow" />
        <button type="button" className="bkBtn bkBtn--main" aria-label={`Edit ${label}`} title="Everything about it, in the widened side" onClick={() => onEdit()}>Edit <ChevronRightIcon size={13} /></button>
      </div>
    </div>
  )
}
