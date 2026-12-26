import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { FlagType } from '../../../../../api/types'
import { passDone } from '../../../../../lib/desk/whatIsLeft'
import { kindsList, type NotePhase, type RevisionPass } from '../../../../../lib/revisionPasses'
import { CheckIcon, ChevronDownIcon, ChevronRightIcon, CloseIcon, PlusIcon, RestoreIcon, SwapIcon, TrashIcon } from '../../../../icons'
import { FLAG_HINT, FLAG_TYPES, flagLabel } from '../../review/flagKinds'
import { localToday } from '../../schedule/useSchedule'
import { isLine } from '../../settingLevels'
import { AutoTextarea } from '../../shared'
import { useStoredState } from '../../storage'
import { newId, type WriterWorkspace } from '../../useWriterWorkspace'
import { useNotesHere, useShelfMarks } from '../../bookcase/draft/DraftsProvider'
import { placeName, useAssigning } from '../../bookcase/plot/assignTool'
import MakeInto from '../../bookcase/scratch/MakeInto'
import { ownerOf } from '../../bookcase/scratch/revisions'
import MenuButton, { MenuRoot, type MenuItem } from '../draft/DeskMenu'
import { NO_FILTER, PHASES, filterNotes, filterOfPass, notesOf, passOfFilter, passUnits, phaseLabel, plotOf, type DeskNote, type NoteFilter } from './notes'
import { usePasses } from './usePasses'
import '../../bookcase/scratch/scratch.scss'
import './notesTab.scss'

// What a note is opened by: the words it is on, its plot node, or its outline node.
export type NoteAt = Pick<DeskNote, 'phase' | 'words' | 'plotId' | 'outlineId'>

// A note's message: typed in place, kept when the box is left.
function Message({ note, onSay }: { note: DeskNote; onSay: (text: string) => void }) {
  const [text, setText] = useState(note.message)
  const kept = useRef(note.message)
  useEffect(() => { if (note.message !== kept.current) { kept.current = note.message; setText(note.message) } }, [note.message])
  const keep = () => { if (text !== kept.current) { kept.current = text; onSay(text) } }
  return <div onBlur={keep}><AutoTextarea className="bkSerif dkNSay" rows={1} maxLength={1000} aria-label={`The message of this note on ${note.where}`} placeholder="A message, if any" value={text} onChange={setText} /></div>
}

// The desk's Notes tab (the Writer as a desk, D8): every note of the project in one list, narrowed by phase, flag type and place; a box to jot a note
// on the project, which can be made into something else; the placeholders still to fill; and the passes, each a named filter with a done mark for
// each scene. A note is opened where it is: its words in the Draft, its node in the Plot or the Outline.
export default function NotesTab({ w, onOpen, show }: {
  w: WriterWorkspace
  onOpen: (at: NoteAt) => void
  // A note asked for from elsewhere (the search); `n` goes up with each asking.
  show: { tab: 'notes' | 'revisions'; id?: string; n: number } | null
}) {
  const jots = useNotesHere(), { passages, flags, marks } = useShelfMarks()
  const ix = useAssigning()!.index
  const projectId = w.activeProjectId
  const passes = usePasses(projectId)
  const passesNow = useRef(passes.list)
  passesNow.current = passes.list
  const box = useRef<HTMLDivElement>(null)
  const [fresh, setFresh] = useState('')
  const [filter, setFilter] = useState<NoteFilter>(NO_FILTER)
  const [passId, setPassId] = useState<string | null>(null)
  const [naming, setNaming] = useState<string | null>(null)
  const [scenes, setScenes] = useStoredState<boolean>('scriblr.writer.desk.notes.scenes', true)
  const [fillShut, setFillShut] = useStoredState<boolean>('scriblr.writer.desk.notes.fillShut', false)
  const [making, setMaking] = useState<string | null>(null)
  const [gone, setGone] = useState<{ label: string; back: () => void } | null>(null)
  useEffect(() => { if (!gone) return undefined; const t = setTimeout(() => setGone(null), 12_000); return () => clearTimeout(t) }, [gone])
  useEffect(() => { setPassId(null); setFilter(NO_FILTER) }, [projectId])

  const list = useMemo(() => notesOf(ix, w.plotNodeById, passages, flags.flags, jots.list), [ix, w.plotNodeById, passages, flags.flags, jots.list])
  const shown = filterNotes(list, filter, { ix, plot: w.plotNodeById, pickedId: w.pickedId })
  const open = list.filter(n => !n.resolved).length
  const toFill = marks.list.filter(m => m.kind === 'placeholder' && !m.stale && !m.resolvedAt)
  const lines = useMemo(() => w.plotNodes.filter(n => isLine(n) && n.title.trim()).sort((a, b) => a.title.localeCompare(b.title)), [w.plotNodes])
  const picked = w.pickedId ? ix.byId.get(w.pickedId) : undefined
  const pass = passes.list.find(p => p.id === passId)
  const units = useMemo(() => (pass ? passUnits(ix, pass.plotIds ?? []) : []), [ix, pass])
  const place = (momentId: string) => { const n = ix.byId.get(ownerOf(ix, momentId) ?? ''); return n ? placeName(ix, n) : 'The project\u2019s draft' }

  // A note asked for from elsewhere: nothing narrows the list, and it comes into view.
  useEffect(() => {
    if (!show) return undefined
    const note = show.id ? list.find(n => n.id === show.id) : undefined
    setPassId(null)
    setFilter({ ...NO_FILTER, resolved: !!note?.resolved })
    const t = setTimeout(() => { const el = show.id ? box.current?.querySelector<HTMLElement>(`[data-note="${show.id}"]`) : null; el?.scrollIntoView?.({ block: 'center' }); el?.querySelector<HTMLElement>('textarea, button')?.focus({ preventScroll: true }) }, 0)
    return () => clearTimeout(t)
  }, [show]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- the filter (a pass that is chosen is its filter: changing one changes the other)
  const narrow = (next: NoteFilter) => { setFilter(next); if (pass) passes.change(pass.id, passOfFilter(next)) }
  const toggle = <T,>(all: T[], one: T): T[] => (all.includes(one) ? all.filter(x => x !== one) : [...all, one])
  const says = (f: NoteFilter): string => {
    const line = plotOf(f.where) ? w.plotNodeById.get(plotOf(f.where) as string) : undefined
    return [
      f.phases.length ? f.phases.map(phaseLabel).join(', ') : 'every phase', f.types.length ? kindsList(f.types) : 'every flag type',
      ...(line ? [`about ${line.title.trim() || 'a plotline'}`] : f.where === 'here' && picked ? [`in ${placeName(ix, picked)}`] : []),
    ].join(' \u00b7 ')
  }
  const typeMenu: MenuItem[] = [
    { head: true, label: 'Flag type' }, { label: 'Every type', checked: filter.types.length === 0, onPick: () => narrow({ ...filter, types: [] }) }, { rule: true },
    ...FLAG_TYPES.map((t): MenuItem => ({ label: t.label, checked: filter.types.includes(t.key), onPick: () => narrow({ ...filter, types: toggle(filter.types, t.key) }) })),
  ]

  // ---- notes
  const jot = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key !== 'Enter' || !fresh.trim()) return; e.preventDefault(); void flags.add({ scope: 'project', type: 'review', note: fresh.trim() }); setFresh('') }
  const settle = (n: DeskNote) => { if (n.from === 'mark') void marks.patch(n.id, { resolved: !n.resolved }); else if (n.from === 'flag') void (n.resolved ? flags.reopen(n.id) : flags.resolve(n.id, '')) }
  const retype = (n: DeskNote, type: FlagType) => { if (n.from === 'flag') void flags.update(n.id, { type }) }
  const say = (n: DeskNote, text: string) => { if (n.from === 'flag') void flags.update(n.id, { note: text }); else if (n.from === 'mark') void marks.patch(n.id, { text }); else jots.edit(n.id, n.title || jots.list.find(j => j.id === n.id)?.body.trim() ? { body: text } : { title: text.slice(0, 300) }) }
  const drop = (n: DeskNote) => {
    const label = `the note on ${n.where.toLowerCase()}`
    if (n.from === 'jot') { const note = jots.list.find(j => j.id === n.id), at = jots.list.findIndex(j => j.id === n.id); jots.remove(n.id); if (note) setGone({ label, back: () => jots.restore(note, at) }); return }
    if (n.from === 'mark') { void marks.remove(n.id); const at = n.words; if (at) setGone({ label, back: () => { void marks.add({ kind: 'note', ...at, text: n.message }) } }); return }
    const f = flags.flags.find(x => x.id === n.id)
    void flags.remove(n.id)
    if (f && !f.stale) setGone({ label, back: () => { void flags.add(f.scope === 'passage' ? { scope: 'passage', type: f.type, note: f.note, chapterId: f.chapterId ?? undefined, momentId: f.momentId ?? undefined, start: f.start, end: f.end } : f.scope === 'node' ? { scope: 'node', type: f.type, note: f.note, tree: f.tree ?? 'outline', nodeId: f.nodeId ?? undefined } : { scope: 'project', type: f.type, note: f.note, title: f.title }) } })
  }
  const became = (n: DeskNote, what: string, keep: boolean) => {
    setMaking(null)
    if (!keep) { drop(n); return }
    if (n.from === 'flag') void flags.update(n.id, { became: what }); else if (n.from === 'jot') jots.edit(n.id, { became: what })
  }

  // ---- passes
  const addPass = () => {
    const name = (naming ?? '').trim()
    if (!name) return
    const made: RevisionPass = { id: newId('pass'), name: name.slice(0, 100), start: localToday(), end: null, goals: [], doneIds: [], ...passOfFilter(filter) }
    passes.set([...passes.list, made])
    setPassId(made.id)
    setNaming(null)
  }
  const choose = (p: RevisionPass) => { if (passId === p.id) { setPassId(null); return } setPassId(p.id); setFilter(filterOfPass(p)) }
  const dropPass = (p: RevisionPass) => {
    const at = passes.list.findIndex(x => x.id === p.id)
    passes.set(passes.list.filter(x => x.id !== p.id))
    setPassId(null)
    // (Put back among the passes as they are by then.)
    setGone({ label: `the pass ${p.name.trim() || 'with no name'}`, back: () => { const rest = passesNow.current.filter(x => x.id !== p.id); passes.set([...rest.slice(0, at), p, ...rest.slice(at)]) } })
  }
  const tick = (p: RevisionPass, id: string) => passes.change(p.id, { doneIds: toggle(p.doneIds ?? [], id) })
  const doneOf = (p: RevisionPass) => passDone(p, passUnits(ix, p.plotIds ?? []).map(u => u.node.id))

  const phases = (
    <div className="bkSeg bkSeg--wrap" role="group" aria-label="Phase">
      <button type="button" aria-pressed={filter.phases.length === 0} onClick={() => narrow({ ...filter, phases: [] })}>All</button>
      {PHASES.map(p => <button key={p.key} type="button" aria-pressed={filter.phases.includes(p.key)} onClick={() => narrow({ ...filter, phases: toggle<NotePhase>(filter.phases, p.key) })}>{p.label}</button>)}
    </div>
  )
  const card = (n: DeskNote) => {
    const type = flagLabel(n.type), project = n.phase === 'project'
    return (
      <div key={n.id} className={`bkCard dkNote${n.resolved ? ' dkNote--done' : ''}`} data-note={n.id} role="listitem">
        <div className="bkRow dkNoteTop">
          {n.from === 'flag' && !n.resolved
            ? <MenuButton className="dkNType" label={`${type}: the flag type of this note on ${n.where}`} title={`${type}: ${FLAG_HINT[n.type]} Press to change it`} wide={190} items={FLAG_TYPES.map((t): MenuItem => ({ label: t.label, checked: n.type === t.key, onPick: () => retype(n, t.key) }))}>{type} <ChevronDownIcon size={11} /></MenuButton>
            : <b className="dkNType" title={FLAG_HINT[n.type]}>{type}</b>}
          <span className="dkNPhase">{phaseLabel(n.phase)}</span>
          <button type="button" className="bkGrow bkClip bkWhere" disabled={project} title={project ? undefined : `Open it: ${n.where}`} onClick={() => onOpen(n)}>{n.where}</button>
          {n.from !== 'jot' && <button type="button" className="bkIcon" aria-label={`${n.resolved ? 'Reopen' : 'Resolve'}: ${n.message || `${type} on ${n.where}`}`} title={n.resolved ? 'Reopen' : 'Resolved'} onClick={() => settle(n)}>{n.resolved ? <RestoreIcon size={14} /> : <CheckIcon size={14} />}</button>}
          <button type="button" className="bkIcon" aria-label={`Delete: ${n.message || `${type} on ${n.where}`}`} title="Delete" onClick={() => drop(n)}><TrashIcon size={13} /></button>
        </div>
        {n.title && <b className="bkSerif">{n.title}</b>}
        {n.quote && <q className="bkSerif">{n.quote.length > 140 ? `${n.quote.slice(0, 140).trimEnd()}\u2026` : n.quote}</q>}
        {n.resolved ? n.message && <p className="bkSerif">{n.message}</p> : <Message note={n} onSay={text => say(n, text)} />}
        {n.became && <p className="bkSoft">Became: {n.became}</p>}
        {project && !n.resolved && (making === n.id
          ? <MakeInto w={w} note={{ id: n.id, title: n.title, body: n.message, order: 0, createdAt: n.createdAt, updatedAt: n.createdAt, became: n.became }} desk onClose={() => setMaking(null)} onDone={(what, keep) => became(n, what, keep)} />
          : <div><button type="button" className="bkBtn" disabled={!n.message.trim() && !n.title.trim()} aria-label={`Make this note into something else: ${n.message || n.title}`} onClick={() => setMaking(n.id)}><SwapIcon size={13} /> Make it into{'\u2026'}</button></div>)}
      </div>
    )
  }

  return (
    <MenuRoot.Provider value={box}>
      <div ref={box} className="bkScratch dkNotes">
        <input aria-label="A new note" placeholder="Jot a note, then Enter" maxLength={1000} value={fresh} onChange={e => setFresh(e.target.value)} onKeyDown={jot} />

        <div className="dkNPasses" role="group" aria-label="Passes">
          <span className="bkLab">Passes</span>
          {passes.list.map(p => { const d = doneOf(p), name = p.name.trim() || 'A pass'; return <button key={p.id} type="button" className="bkBtn dkNChip" aria-pressed={passId === p.id} aria-label={`${name}: ${d.done} of ${d.of} scenes done`} title={`${name}: ${says(filterOfPass(p))}`} onClick={() => choose(p)}>{name} <span className="bkNum">{d.done}/{d.of}</span></button> })}
          <button type="button" className="bkIcon" aria-label="A new pass" title="A new pass: the filter as it is now, with a name, and a done mark for each scene" aria-expanded={naming !== null} onClick={() => setNaming(naming === null ? '' : null)}><PlusIcon size={14} /></button>
        </div>
        {naming !== null && (
          <form className="dkNForm" aria-label="A new pass" onSubmit={e => { e.preventDefault(); addPass() }} onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setNaming(null) } }}>
            <span className="dkNSmall"><b>A new pass</b> through {says(filter)}</span>
            <div className="bkRow">
              <input autoFocus className="bkGrow" maxLength={100} aria-label={'The pass\u2019s name'} placeholder={'Its name: Voice, Continuity\u2026'} value={naming} onChange={e => setNaming(e.target.value)} />
              <button type="submit" className="bkBtn bkBtn--main" disabled={!naming.trim()}>Add</button>
              <button type="button" className="bkIcon" aria-label="Close" title="Close (Escape)" onClick={() => setNaming(null)}><CloseIcon size={14} /></button>
            </div>
          </form>
        )}
        {passes.error && <p role="alert">{passes.error}</p>}
        {pass && (
          <section className="bkCard dkPass" aria-label={`The pass ${pass.name.trim() || 'with no name'}`}>
            <div className="bkRow">
              <input className="bkGrow" maxLength={100} aria-label="The name of this pass" placeholder="Its name" value={pass.name} onChange={e => passes.change(pass.id, { name: e.target.value })} />
              <button type="button" className="bkIcon" aria-label={`Delete the pass ${pass.name.trim() || 'with no name'}`} title="Delete the pass (its notes stay)" onClick={() => dropPass(pass)}><TrashIcon size={13} /></button>
            </div>
            <p className="dkNSmall">It goes through {says(filterOfPass(pass))}. The filter below is its own.</p>
            <button type="button" className="dkNFold" aria-expanded={scenes} onClick={() => setScenes(!scenes)}>{scenes ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />} Scenes: {doneOf(pass).done} of {units.length} done</button>
            {scenes && (units.length === 0 ? <p className="bkSoft">{(pass.plotIds ?? []).length ? 'Its plotline is assigned to no chapter yet.' : 'Nothing to go through yet: the book has no chapters.'}</p> : (
              <div className="dkPassScenes" role="list" aria-label="Scenes of the pass">
                {units.map(u => { const name = placeName(ix, u.node), done = (pass.doneIds ?? []).includes(u.node.id); return (
                  <div key={u.node.id} role="listitem" className={`dkPassScene${done ? ' dkPassScene--done' : ''}`}>
                    <input type="checkbox" aria-label={`Done in this pass: ${name}`} checked={done} onChange={() => tick(pass, u.node.id)} />
                    <button type="button" className="bkClip" title={`Show ${name} in the Draft`} onClick={() => w.openChapter(u.node.id)}>{name}</button>
                  </div>
                ) })}
              </div>
            ))}
          </section>
        )}

        <div className="dkNFilter" role="group" aria-label="Which notes">
          {phases}
          <div className="bkRow">
            <MenuButton className="bkBtn" label="Flag types" title="Which flag types" items={typeMenu} wide={190}>{filter.types.length ? kindsList(filter.types) : 'Every type'} <ChevronDownIcon size={12} /></MenuButton>
            <select className="bkGrow dkNWhere" aria-label="Where" value={filter.where === 'here' && !picked ? '' : filter.where} onChange={e => narrow({ ...filter, where: e.target.value })}>
              <option value="">Everywhere</option>
              {picked && <option value="here">In {placeName(ix, picked)}</option>}
              {lines.length > 0 && <optgroup label="About a plotline">{lines.map(l => <option key={l.id} value={`plot:${l.id}`}>{l.title.trim()}</option>)}</optgroup>}
            </select>
            <button type="button" className="bkBtn" aria-pressed={filter.resolved} title="The notes that are resolved" onClick={() => setFilter({ ...filter, resolved: !filter.resolved })}>Resolved</button>
          </div>
        </div>
        {gone && <p className="bkRow" role="status"><span className="bkGrow">Deleted {gone.label}.</span><button type="button" className="bkBtn" onClick={() => { gone.back(); setGone(null) }}><RestoreIcon size={13} /> Put it back</button></p>}
        {(flags.error ?? marks.error) && <p role="alert">{flags.error ?? marks.error}</p>}
        <span className="bkLab dkNCount">{filter.resolved ? 'Resolved' : 'Notes'} <span className="bkNum">{shown.length}{!filter.resolved && shown.length !== open ? ` of ${open}` : ''}</span></span>
        {shown.length === 0 && (list.some(n => n.resolved === filter.resolved)
          ? <p className="bkSoft">Nothing here. <button type="button" className="bkWhere" onClick={() => { setPassId(null); setFilter({ ...NO_FILTER, resolved: filter.resolved }) }}>Show every note</button></p>
          : <p className="bkSoft">{filter.resolved ? 'Nothing is resolved yet.' : 'No notes yet. Jot one above; for a note on words, highlight them in the Draft and open their menu; a node of the plot or the outline is noted in its editor.'}</p>)}
        {shown.length > 0 && <div className="dkNList" role="list" aria-label={filter.resolved ? 'Resolved notes' : 'Notes'}>{shown.map(card)}</div>}

        <h4 className="bkLab dkNHead"><button type="button" aria-expanded={!fillShut} onClick={() => setFillShut(!fillShut)}>{fillShut ? <ChevronRightIcon size={12} /> : <ChevronDownIcon size={12} />} To fill</button> <span className="bkNum">{toFill.length}</span></h4>
        {!fillShut && (toFill.length === 0 ? <p className="bkSoft">No placeholders. Ctrl+K in the Draft leaves one where something is still to come.</p> : (
          <div className="dkNList" role="list" aria-label="Placeholders to fill">
            {toFill.map(m => (
              <div key={m.id} role="listitem" className="dkNFill">
                <button type="button" className="bkGrow dkNFillAt" title="Go to it" onClick={() => onOpen({ phase: 'draft', words: { chapterId: m.chapterId, momentId: m.momentId, start: m.start, end: m.end }, plotId: null, outlineId: ownerOf(ix, m.momentId) })}><q className="bkSerif">{m.snippet.length > 60 ? `${m.snippet.slice(0, 60).trimEnd()}\u2026` : m.snippet}</q><span className="bkSoft bkClip">{place(m.momentId)}</span></button>
                <button type="button" className="bkIcon" aria-label={`Filled: ${m.snippet}, in ${place(m.momentId)}`} title="Filled: the mark goes, the words stay" onClick={() => void marks.remove(m.id)}><CheckIcon size={14} /></button>
              </div>
            ))}
          </div>
        ))}
      </div>
    </MenuRoot.Provider>
  )
}
