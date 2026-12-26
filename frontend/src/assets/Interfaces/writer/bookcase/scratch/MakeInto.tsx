import { useEffect, useMemo, useState } from 'react'
import type { ProjectNote } from '../../../../../api/notesApi'
import type { FlagType, OutlineNodeKind } from '../../../../../api/types'
import { ONGOING_LANE, emptyItem, getPlan, putPlan, type SchedulePlan } from '../../../../../api/scheduleApi'
import { freshId } from '../../../../../schedule/global/edits'
import { SCHEDULE_SAVED } from '../../../../../schedule/global/useScheduleData'
import { localToday } from '../../schedule/useSchedule'
import { FLAG_TYPES } from '../../review/flagKinds'
import { BODY_MAX, TITLE_MAX } from '../../plotFields'
import { fieldsOf, noteParagraph, noteParts } from '../../scratchpad/noteConversion'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { useDraftsHold, useShelfMarks } from '../draft/DraftsProvider'
import { projectText, textKey, textOf, type TextAt } from '../draft/pages'
import { KIND_NAME, addable, usedLevels } from '../outline/levels'
import { placeName, useAssigning } from '../plot/assignTool'
import type { OutlineIndex } from '../plot/assigning'

// What a Scratchpad note can be made into: a task of the project's plan (on its own, or in a checklist or process; the global Schedule's, GS12), a node
// of the outline, a plotpoint, text of the draft, or a revision. The note then goes, or stays with a line saying what it became.
type Target = 'item' | 'node' | 'point' | 'text' | 'revision'
const TARGETS: Array<[Target, string]> = [['item', 'Task'], ['node', 'Outline node'], ['point', 'Plotpoint'], ['text', 'Draft text'], ['revision', 'Revision']]
const NAME_MAX = 120

// Every text of the project's draft, by name: the project's own, or what is in the lowest level of each chapter, in order.
export function textsOf(ix: OutlineIndex): Array<{ key: string; name: string; at: TextAt }> {
  const out: Array<{ key: string; name: string; at: TextAt }> = []
  const walk = (id: string | null) => {
    for (const n of ix.kids(id)) {
      if (ix.kids(n.id).length) { walk(n.id); continue }
      if (n.kind === 'series') continue
      const at = textOf(ix, n)
      out.push({ key: textKey(at), name: placeName(ix, n), at })
    }
  }
  walk(null)
  if (!ix.nodes.some(n => n.kind === 'book')) { const at = projectText(ix); out.unshift({ key: textKey(at), name: 'The project\u2019s draft', at }) }
  return out
}

export default function MakeInto({ w, note, desk = false, onDone, onClose }: {
  w: WriterWorkspace; note: ProjectNote
  // The desk's Notes tab (D8): the note is a note on the project already, so its last choice is a note on what the Outline has chosen.
  desk?: boolean
  onDone: (became: string, keep: boolean) => void; onClose: () => void
}) {
  const ix = useAssigning()!.index
  const drafts = useDraftsHold(), { flags } = useShelfMarks()
  const [to, setTo] = useState<Target>('item')
  const [keep, setKeep] = useState(false)
  const projectId = w.activeProjectId!
  const [plan, setPlan] = useState<SchedulePlan | null>(null)
  useEffect(() => { let live = true; getPlan(projectId).then(p => { if (live && p && Array.isArray(p.items)) setPlan(p) }, () => {}); return () => { live = false } }, [projectId])
  const parts = noteParts(note), title = parts.title || 'Untitled'
  const name = title.slice(0, NAME_MAX)
  // (A long first line is said again in full with the rest, so no words are lost.)
  const rest = title.length > NAME_MAX ? [title, parts.rest].filter(Boolean).join('\n') : parts.rest

  // A task of its own, or a task of one of the plan's checklists or processes.
  const lists = plan ? plan.items.filter(i => (i.kind === 'checklist' || i.kind === 'process') && !i.done) : []
  const [list, setList] = useState<string>('')
  // ---- the outline: what can go in, or beside, what is chosen
  const used = useMemo(() => usedLevels(w.activeProject?.settings.outlineLevels, w.outlineNodes), [w.activeProject, w.outlineNodes])
  const spots = useMemo(() => {
    const out: Array<{ key: string; parentId: string | null; kind: OutlineNodeKind; label: string }> = []
    const walk = (id: string | null) => { for (const n of ix.kids(id)) { for (const kind of addable(n.kind, used)) out.push({ key: `${n.id}:${kind}`, parentId: n.id, kind, label: `${KIND_NAME[kind]} in ${placeName(ix, n)}` }); walk(n.id) } }
    walk(null)
    return [...out, { key: ':book', parentId: null, kind: 'book' as const, label: 'A new book' }]
  }, [ix, used])
  const [spot, setSpot] = useState(() => spots.find(s => s.parentId === w.pickedId)?.key ?? spots[0].key)
  const fields = useMemo(() => fieldsOf(w.plotNodes), [w.plotNodes])
  const [field, setField] = useState('')
  const texts = useMemo(() => textsOf(ix), [ix])
  const [text, setText] = useState(() => (texts.find(t => t.key === w.pickedId) ?? texts[0])?.key ?? '')
  const [kind, setKind] = useState<FlagType>('review')
  const picked = w.pickedId ? ix.byId.get(w.pickedId) : undefined
  const [onWhat, setOnWhat] = useState<'node' | 'project'>(picked ? 'node' : 'project')
  // Does what it is made into have room for all of it? If not, the note stays too.
  const at = spots.find(s => s.key === spot) ?? spots[0]
  const whole = to === 'point' ? title.length <= TITLE_MAX && rest.length <= BODY_MAX : to === 'node' ? !rest || (at.kind !== 'scene' && at.kind !== 'moment') : true
  const stays = keep || !whole
  const ready = to === 'item' ? !!plan : to === 'point' ? field !== '' : to === 'text' ? text !== '' : true

  const make = () => {
    if (!ready) return
    if (to === 'item' && plan) {
      const into = lists.find(l => l.id === list)
      const next: SchedulePlan = into
        ? { ...plan, items: plan.items.map(i => (i.id === into.id ? { ...i, steps: [...i.steps, { id: freshId('st'), text: name, done: false, doneOn: null, date: null, time: null, estimateMinutes: null }] } : i)) }
        : { ...plan, items: [...plan.items, { ...emptyItem(freshId('task'), 'task', name), notes: rest, laneId: plan.lanes.some(l => l.id === ONGOING_LANE) ? ONGOING_LANE : null, addedOn: localToday() }] }
      void putPlan(projectId, next).then(() => window.dispatchEvent(new CustomEvent(SCHEDULE_SAVED, { detail: { from: 'scratchpad' } })))
      onDone(into ? `A task of ${into.title}` : 'A task in the plan', stays)
    } else if (to === 'node') {
      w.addOutlineNode(at.parentId, at.kind, { title: name, synopsis: at.kind === 'scene' || at.kind === 'moment' ? '' : rest })
      onDone(at.label.replace(' in ', ' of '), stays)
    } else if (to === 'point') {
      const into = fields.find(f => `${f.holderId}:${f.fieldId}` === field)
      const id = into && w.addPlotValue(into.holderId, into.fieldId)
      if (!into || !id) return
      w.updatePlotValue(id, { title: title.slice(0, TITLE_MAX), body: rest.slice(0, BODY_MAX) })
      onDone(`A plotpoint: ${into.label}`, stays)
    } else if (to === 'text') {
      const into = texts.find(t => t.key === text)
      if (!into) return
      const words = noteParagraph(note)
      // (A text not read yet is read first, so what is in it is kept.)
      const put = () => { const body = drafts.current.body(into.at.momentId); drafts.current.put(into.at, body.trim() ? `${body.trimEnd()}\n\n${words}` : words); onDone(`Text of ${into.name}`, stays) }
      if (!into.at.momentId || drafts.current.status(into.at.chapterId) === 'ready') { put(); return }
      drafts.current.need([into.at.chapterId])
      const until = Date.now() + 8000
      const wait = () => { if (drafts.current.status(into.at.chapterId) === 'ready') put(); else if (Date.now() < until && drafts.current.status(into.at.chapterId) !== 'error') setTimeout(wait, 60) }
      wait()
    } else {
      const words = [parts.title, parts.rest].filter(Boolean).join('\n')
      void flags.add(onWhat === 'node' && picked ? { scope: 'node', tree: 'outline', nodeId: picked.id, type: kind, note: words } : { scope: 'project', type: kind, note: words })
      onDone(`${desk ? 'A note on' : 'A revision of'} ${onWhat === 'node' && picked ? placeName(ix, picked) : 'the project'}`, stays)
    }
  }
  return (
    <form className="bkStack bkMake" aria-label={`Make ${name} into something else`} onSubmit={e => { e.preventDefault(); make() }}>
      <div className="bkChips" role="group" aria-label="Make it into">{TARGETS.filter(([key]) => !desk || key !== 'revision' || !!picked).map(([key, label]) => <button key={key} type="button" className="bkBtn" aria-pressed={to === key} onClick={() => setTo(key)}>{desk && key === 'revision' ? 'Note on a node' : label}</button>)}</div>
      {to === 'item' && <select aria-label="Where in the plan" value={list} onChange={e => setList(e.target.value)}><option value="">A task of its own</option>{lists.map(l => <option key={l.id} value={l.id}>A task of {l.title}</option>)}</select>}
      {to === 'node' && <select aria-label="Where in the outline" value={spot} onChange={e => setSpot(e.target.value)}>{spots.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select>}
      {to === 'point' && (fields.length ? <select aria-label="Which field of the plot" value={field} onChange={e => setField(e.target.value)}><option value="">Choose a field{'\u2026'}</option>{fields.map(f => <option key={`${f.holderId}:${f.fieldId}`} value={`${f.holderId}:${f.fieldId}`}>{f.label}</option>)}</select> : <p>The plot has no fields to put it in yet. Give a plotline one first.</p>)}
      {to === 'text' && (texts.length ? <select aria-label="At the end of which text" value={text} onChange={e => setText(e.target.value)}>{texts.map(t => <option key={t.key} value={t.key}>At the end of {t.name}</option>)}</select> : <p>There is nothing to write in yet.</p>)}
      {to === 'revision' && (
        <div className="bkRow bkRow--wrap"><select className="bkShort" aria-label="What to do" value={kind} onChange={e => setKind(e.target.value as FlagType)}>{FLAG_TYPES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
          <select className="bkGrow" aria-label="Of what" value={onWhat} onChange={e => setOnWhat(e.target.value as 'node' | 'project')}>{picked && <option value="node">{placeName(ix, picked)}</option>}{!desk && <option value="project">The whole project</option>}</select></div>
      )}
      <div className="bkRow bkRow--wrap">
        <label className="bkRow bkGrow"><input type="checkbox" checked={stays} disabled={!whole} onChange={e => setKeep(e.target.checked)} /> {whole ? 'Keep the note too' : 'The note stays: not all of it fits there'}</label>
        <button type="submit" className="bkBtn bkBtn--main" disabled={!ready}>Make it</button><button type="button" className="bkBtn" onClick={onClose}>Cancel</button>
      </div>
    </form>
  )
}
