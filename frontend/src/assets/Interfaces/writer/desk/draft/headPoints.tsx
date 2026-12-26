import type { DraftMark } from '../../../../../api/marksApi'
import { knows } from '../../../../../lib/desk/knows'
import { PlusIcon } from '../../../../icons'
import { elementOf } from '../../plotElements'
import { fieldIndex, textOf } from '../../plotFields'
import { isChoice } from '../../plotKinds'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import type { RowPoint } from '../../bookcase/draft/DraftRow'
import { relevantLines, type OutlineIndex } from '../../bookcase/plot/assigning'
import { addPoint } from '../plot/addEntry'
import type { HeadNamed, HeadPoint } from './Container'
import type { MenuItem } from './DeskMenu'

// The plotpoints of a head (the Writer as a desk, D7): one added from the head, starting with its plotline (one of those assigned to the chapter), and
// who knows of one that is placed there: the reader, the characters, and which of the characters named in the text.

export function headPoint(p: RowPoint, pin: DraftMark | null): HeadPoint {
  const k = knows(p.placement)
  return { id: p.point.id, title: p.title, look: p.look, pin, placementId: p.placement.id, reader: k.reader, characters: k.characters, knownBy: p.placement.knownBy ?? [] }
}

export interface PointActs {
  // What the plus of a head's plotpoints offers: for each plotline of the chapter, a new plotpoint (`onNew`: its words are asked for in the head)
  // and its plotpoints that are not placed anywhere yet.
  pointMenu: (nodeId: string, onNew: (lineId: string, lineTitle: string) => void) => MenuItem[]
  newPoint: (nodeId: string, lineId: string, text: string) => void
  knowsMenu: (nodeId: string, point: HeadPoint) => MenuItem[]
}

const SHOWN = 8

export function pointActs(now: () => { w: WriterWorkspace; ix: OutlineIndex; named: (nodeId: string) => HeadNamed[]; onEdit?: (id: string) => void }): PointActs {
  return {
    pointMenu: (nodeId, onNew) => {
      const { w, ix, onEdit } = now()
      const chapter = ix.chain(nodeId).find(n => n.kind === 'chapter')
      if (!chapter) return [{ head: true, label: 'A loose scene has no chapter yet' }, { label: 'Its plotpoints are added once it is in a chapter', disabled: true }]
      const lines = relevantLines(ix, chapter.id).map(id => w.plotNodeById.get(id)).filter((n): n is NonNullable<typeof n> => !!n && !n.locked)
      if (lines.length === 0) return [{ head: true, label: 'No plotline is assigned to this chapter yet' }, { label: 'Open the chapter\u2019s editor: the Plot is ticked there', disabled: !onEdit, onPick: () => onEdit?.(chapter.id) }]
      const fields = fieldIndex(w.plotNodes)
      return lines.flatMap((line): MenuItem[] => {
        const title = textOf(line, w.plotNodeById).title.trim() || 'Untitled'
        const loose = (w.plotChildrenByParentId.get(line.id) ?? []).filter(p => p.kind === 'plotpoint' && !(p.placements ?? []).length && !(p.fieldId && isChoice(fields.get(p.fieldId)?.def ?? {})) && textOf(p, w.plotNodeById).title.trim())
        return [
          { head: true, label: title }, { label: 'A new plotpoint\u2026', icon: <PlusIcon size={12} />, onPick: () => onNew(line.id, title) },
          ...loose.slice(0, SHOWN).map((p): MenuItem => ({ label: textOf(p, w.plotNodeById).title.trim(), onPick: () => w.assignPlot(p.id, nodeId) })),
          ...(loose.length > SHOWN ? [{ label: `and ${loose.length - SHOWN} more, in the Plot`, disabled: true }] : []),
        ]
      })
    },
    newPoint: (nodeId, lineId, text) => {
      const { w } = now(), line = w.plotNodeById.get(lineId)
      const id = line && text.trim() ? addPoint(w, line, text) : null
      if (id) w.assignPlot(id, nodeId)
    },
    knowsMenu: (nodeId, point) => {
      const { w, named } = now()
      const set = (to: { reader?: boolean; characters?: boolean; knownBy?: string[] }) => w.setPlotKnows(point.id, point.placementId, to)
      const here = named(nodeId).filter(x => { const n = w.plotNodeById.get(x.id); return !!n && elementOf(n, w.plotNodeById) === 'character' })
      // (One picked before and no longer named can still be let go.)
      const gone = point.knownBy.filter(id => !here.some(x => x.id === id)).map(id => ({ id, title: w.plotNodeById.get(id)?.title.trim() || 'Someone removed' }))
      const all = [...here.map(x => ({ id: x.id, title: x.title })), ...gone], everyone = point.knownBy.length === 0
      const toggle = (id: string) => {
        const now1 = everyone ? here.map(x => x.id) : point.knownBy
        const next = now1.includes(id) ? now1.filter(x => x !== id) : [...now1, id]
        // The last one unticked: the characters do not know. Everyone named is the same as nobody picked: it then follows who is named.
        if (next.length === 0) { set({ characters: false }); return }
        set({ knownBy: here.length > 0 && here.every(x => next.includes(x.id)) && next.length === here.length ? [] : next })
      }
      return [
        { label: 'The reader knows', checked: point.reader, onPick: () => set({ reader: !point.reader }) },
        { label: 'The characters know', checked: point.characters, onPick: () => set({ characters: !point.characters }) },
        ...(point.characters ? [
          { rule: true }, { head: true, label: everyone ? 'Which characters: everyone named here' : 'Which characters' },
          ...(all.length ? all.map((c): MenuItem => ({ label: c.title, checked: everyone ? here.some(x => x.id === c.id) : point.knownBy.includes(c.id), onPick: () => toggle(c.id) })) : [{ label: 'No character is named in this text yet', disabled: true }]),
        ] : []),
        { rule: true }, { label: 'Show it in the Plot', onPick: () => w.focusPlotNode(w.plotNodeById.get(point.id)?.parentId ?? point.id) },
      ]
    },
  }
}
