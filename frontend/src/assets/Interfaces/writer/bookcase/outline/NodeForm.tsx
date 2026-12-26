import { useId, useState, type ReactNode } from 'react'
import type { OutlineNode, PlotNode } from '../../../../../api/types'
import { V2_FEATURES } from '../../../../../features'
import { BagIcon, ClockIcon, CloseIcon, MapIcon, PlusIcon, UserIcon } from '../../../../icons'
import HueSlider from '../../HueSlider'
import BookPublish from '../../outline/BookPublish'
import { DraftStats } from '../../outline/DraftStats'
import { PreviewFormatFields } from '../../outline/PreviewFormatFields'
import { nodeLabel } from '../../plotTree'
import { PublishControl } from '../../PublishControl'
import { TimePicker } from '../../TimePicker'
import { AutoTextarea, DeleteControl } from '../../shared'
import { hasTime, sameMoment } from '../../timeSystem'
import { formatMoment } from '../../../../../lib/calendar'
import { usePublications } from '../../usePublications'
import NodeFlags from '../NodeFlags'
import PlacePicker from './PlacePicker'
import { LINE_LEVELS, chaptersOf, linesAt } from '../plot/assigning'
import { placeName } from '../plot/assignTool'
import { nodeLook } from '../plot/plotLook'
import { STATUSES, STATUS_NAME } from './chapterStatus'
import { KIND_NAME } from './levels'
import { useDraftsHold } from '../draft/DraftsProvider'
import { castIn, insideOf, placeLines, placesBelow, pointsIn, timesBelow } from './settingsUp'
import StatusMark from './StatusMark'
import type { OutlineDesk } from './useOutlineDesk'

const HUED = ['series', 'book', 'arc', 'chapter']
const SET = ['book', 'chapter', 'scene']
const nf = (n: number) => n.toLocaleString('en-US')

// A whole number typed into a field, or nothing (with what it would be as its placeholder).
export function GoalInput({ label, value, placeholder = 'None', locked, onChange }: { label: string; value: number | null | undefined; placeholder?: string; locked?: boolean; onChange: (n: number | null) => void }) {
  return (
    <label className="bkField"><span>{label}</span>
      <input inputMode="numeric" value={value ? nf(value) : ''} placeholder={placeholder} readOnly={locked} onChange={e => { const n = parseInt(e.target.value.replace(/\D/g, ''), 10); onChange(Number.isFinite(n) && n > 0 ? Math.min(n, 10_000_000) : null) }} />
    </label>
  )
}

const Field = ({ name, children }: { name: string; children: ReactNode }) => <div className="bkField"><span>{name}</span>{children}</div>

// Where and when: a scene has one place and one time; a chapter and a book have those of their scenes, only to read, and can have their own.
function SettingField({ d, node }: { d: OutlineDesk; node: OutlineNode }) {
  const { w, ix } = d
  const [choosing, setChoosing] = useState(false)
  const one = node.kind === 'scene'
  const own = node.placeIds ?? []
  const lines = placeLines(w.plotNodes, w.plotNodeById)
  const name = (id: string) => { const line = w.plotNodeById.get(id); return line ? nodeLabel(line) : 'A place that is gone' }
  const systems = w.activeProject?.settings.timeSystems ?? []
  const set = (patch: Partial<OutlineNode>) => w.updateOutlineNode(node.id, patch)
  const typed = one && own.length === 0 ? (node.location ?? '').trim() : ''
  const free = lines.filter(l => !own.includes(l.id))
  const times = node.times ?? []
  return (
    <Field name="Setting">
      <div className="bkChips">
        {own.map(id => (
          <span key={id} className="bkChip bkChip--own"><MapIcon size={12} /><button type="button" title="Open it in the Plot" onClick={() => d.openPlot(id)}>{name(id)}</button><button type="button" aria-label={`Remove ${name(id)}`} title="Remove" onClick={() => set({ placeIds: own.filter(x => x !== id) })}><CloseIcon size={12} /></button></span>
        ))}
        {typed && <span className="bkChip" title="Typed before. Choose a place for it here, or sort them all in Project settings"><MapIcon size={12} />{typed}</span>}
        {!one && placesBelow(ix, node).map(p => <span key={p.value} className="bkChip bkChip--up" title={`From ${placeName(ix, p.from)}`}><MapIcon size={12} />{name(p.value)}</span>)}
        {!(one && own.length > 0) && <button type="button" className="bkChip" aria-expanded={choosing} onClick={() => setChoosing(c => !c)}><PlusIcon size={12} />Place</button>}
      </div>
      {choosing && (
        <div className="bkStack" role="group" aria-label="Choose a place">
          {lines.length > 0 && <PlacePicker w={w} ix={ix} node={node} taken={own} onPick={id => { set(one ? { placeIds: [id], location: '' } : { placeIds: [...own, id] }); setChoosing(false) }} />}
          {free.length === 0 && <div className="bkChips"><span className="bkSoft">{lines.length ? 'Every place is here already.' : 'No places yet: they are made in the Plot, under Setting.'}</span><button type="button" className="bkChip" onClick={() => d.openPlot('el-setting')}>Open Setting</button></div>}
        </div>
      )}
      <div className="bkChips bkTimes">
        {one
          ? <TimePicker systems={systems} value={node.time} label="Time of the scene" placeholder="Time" onChange={time => set({ time })} />
          : (
            <>
              {times.map((t, i) => (
                <span key={i} className="bkChip bkChip--own"><TimePicker systems={systems} value={t} label={`A time of the ${KIND_NAME[node.kind].toLowerCase()}`} onChange={next => set({ times: hasTime(next) ? times.map((x, k) => (k === i ? next : x)) : times.filter((_, k) => k !== i) })} /></span>
              ))}
              {timesBelow(ix, node).filter(t => !times.some(x => sameMoment(x, t.value))).map((t, i) => <span key={i} className="bkChip bkChip--up" title={`From ${placeName(ix, t.from)}`}><ClockIcon size={12} />{formatMoment(systems, t.value)}</span>)}
              <TimePicker systems={systems} value={null} label={`A new time of the ${KIND_NAME[node.kind].toLowerCase()}`} placeholder="+ Time" onChange={t => { if (hasTime(t)) set({ times: [...times, t] }) }} />
            </>
          )}
      </div>
    </Field>
  )
}

function PlotlinesField({ d, node }: { d: OutlineDesk; node: OutlineNode }) {
  const { w, ix } = d
  const lines = linesAt(ix, node.id).flatMap(l => { const line = w.plotNodeById.get(l.id); return line ? [{ ...l, line }] : [] })
  return (
    <Field name="Relevant plotlines">
      <div className="bkChips">
        {lines.length === 0 && <span className="bkSoft">None yet: drop a plotline&rsquo;s square here.</span>}
        {lines.map(({ line, from, off }) => {
          const name = nodeLabel(line)
          const say = from ? (off ? `Switch ${name} back on here` : `Switch ${name} off here`) : `Remove ${name}`
          return (
            <span key={line.id} className={off ? 'bkChip bkChip--off' : 'bkChip bkChip--hued bkChip--own'} style={off ? undefined : nodeLook(line, w.plotNodeById, w.projectHue)} title={from ? `${off ? 'Switched off here. ' : ''}From ${placeName(ix, from)}` : 'Assigned here'}>
              <button type="button" onClick={() => d.openPlot(line.id)}>{name}</button>
              <button type="button" aria-label={say} title={say} onClick={() => (off ? w.assignPlot(line.id, node.id) : w.unassignPlot(line.id, node.id))}>{off ? <PlusIcon size={12} /> : <CloseIcon size={12} />}</button>
            </span>
          )
        })}
      </div>
    </Field>
  )
}

function CastField({ d, node }: { d: OutlineDesk; node: OutlineNode }) {
  const { characters, items } = castIn(pointsIn(d.ix, d.w.plotNodes, node.id), d.w.plotNodeById)
  if (characters.length + items.length === 0) return null
  const chip = (line: PlotNode, Icon: typeof UserIcon) => <button key={line.id} type="button" className="bkChip" onClick={() => d.openPlot(line.id)}><Icon size={12} />{nodeLabel(line)}</button>
  return <Field name="Who and what is here"><div className="bkChips">{characters.map(c => chip(c, UserIcon))}{items.map(i => chip(i, BagIcon))}</div></Field>
}

function WordsField({ d, node }: { d: OutlineDesk; node: OutlineNode }) {
  const { w, ix } = d
  const book = ix.chain(node.id).find(n => n.kind === 'book')
  const set = (patch: Partial<OutlineNode>) => w.updateOutlineNode(node.id, patch)
  if (!book) return null
  const g = d.goals(book.id), chapters = chaptersOf(ix, book.id)
  if (node.kind === 'arc') return <Field name="Words"><p>{nf(d.words(node.id))}{d.goalOf(node) > 0 && ` of ${nf(d.goalOf(node))}, the sum of its chapters`}</p></Field>
  if (node.kind === 'chapter') {
    return (
      <div className="bkStack bkStack--close">
        <div className="bkFields"><GoalInput label="Word goal" value={node.wordCountGoal} placeholder={g.estimate ? `${nf(g.estimate)} (estimate)` : 'None'} onChange={wordCountGoal => set({ wordCountGoal })} /></div>
        {node.wordCountGoal ? <span className="bkSoft">Set here. The other chapters&rsquo; estimates take up the difference.</span> : null}
      </div>
    )
  }
  const note = g.locked ? 'Every chapter has its own goal, so the book is their sum.' : g.spent ? 'The chapters\u2019 own goals already use all of it.' : g.estimate ? `${nf(g.estimate)} for each chapter without a goal of its own (${g.open}).` : ''
  return (
    <div className="bkStack bkStack--close">
      <div className="bkFields">
        <GoalInput label="Word goal" value={g.locked ? g.total : node.wordCountGoal} locked={g.locked} onChange={wordCountGoal => set({ wordCountGoal })} />
        <GoalInput label="Number of chapters" value={node.chapterCountTarget} placeholder={chapters.length ? String(chapters.length) : 'None'} onChange={chapterCountTarget => set({ chapterCountTarget })} />
      </div>
      {note && <span className="bkSoft">{note}</span>}
    </div>
  )
}

function StatusField({ d, node }: { d: OutlineDesk; node: OutlineNode }) {
  const { status, byHand } = d.status(node)
  return (
    <Field name="Status">
      <div className="bkSeg bkSeg--wrap" role="group" aria-label="Status">{STATUSES.map(s => <button key={s} type="button" aria-pressed={s === status} onClick={() => d.w.updateOutlineNode(node.id, { status: s })}><StatusMark status={s} size={14} />{STATUS_NAME[s]}</button>)}</div>
      <div className="bkRow"><span className="bkSoft bkGrow">{byHand ? 'Set by you.' : 'Worked out from the chapter. Choose one to set it yourself.'}</span>{byHand && <button type="button" className="bkBtn" onClick={() => d.w.updateOutlineNode(node.id, { status: null })}>Work it out</button>}</div>
    </Field>
  )
}

// Publishing a chapter (held back: features.ts): its text is saved first, and a dated copy of it kept.
function ChapterPublish({ d, node }: { d: OutlineDesk; node: OutlineNode }) {
  const drafts = useDraftsHold(), p = usePublications(d.w.activeProjectId, node.id), last = p.publications[0]
  return (
    <Field name="Publishing">
      <div className="bkRow bkRow--wrap">
        <PublishControl disabled={d.words(node.id) === 0} busy={p.publishing} title="Keep a dated copy of this chapter for its readers" onPublish={() => drafts.current.flush().then(p.publish)} />
        <span className="bkSoft">{last ? `Last published ${new Date(last.publishedAt).toLocaleDateString()}` : 'Not published yet'}</span>
      </div>
      {p.error && <p role="alert">{p.error}</p>}
    </Field>
  )
}

function Fold({ name, children }: { name: string; children: () => ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return <div className="bkStack bkStack--close"><div><button type="button" className="bkBtn" aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>{name}</button></div>{open && <div id={id} className="bkEdit">{children()}</div>}</div>
}

// Everything about a node of the outline, to change where it is in its list: its working title, its colour, description, setting, plotlines, word goal and status,
// as its level has them.
// `desk` (the Writer as a desk, D3): every level has a one-line summary, and the status is the desk's (read from the work, of any level that holds
// text), given by the Outline tab.
export default function NodeForm({ d, node, desk }: { d: OutlineDesk; node: OutlineNode; desk?: { status: ReactNode } }) {
  const { w, ix } = d
  const set = (patch: Partial<OutlineNode>) => w.updateOutlineNode(node.id, patch)
  const name = KIND_NAME[node.kind]
  const label = node.title.trim() || `this ${node.kind}`
  const inside = insideOf(ix, node.id)
  const systems = w.activeProject?.settings.timeSystems ?? []
  const words = d.words(node.id)
  return (
    <div className="bkForm">
      <label className="bkField"><span>{name} working title</span><input data-kf="" value={node.title} maxLength={200} placeholder="Untitled" onChange={e => set({ title: e.target.value })} /></label>
      {HUED.includes(node.kind) && <HueSlider label={`${name} colour`} {...w.hueSliderOf(node)} />}
      {node.kind !== 'scene' && node.kind !== 'moment' && <Field name="Description"><AutoTextarea className="bkSerif" rows={2} value={node.synopsis} placeholder="What happens, in a few lines" aria-label={`Description of ${label}`} onChange={synopsis => set({ synopsis })} /></Field>}
      {desk && (node.kind === 'scene' || node.kind === 'moment') && <label className="bkField"><span>Summary</span><input value={node.synopsis} maxLength={300} placeholder="What happens, in a line" onChange={e => set({ synopsis: e.target.value })} /></label>}
      {SET.includes(node.kind) && <SettingField d={d} node={node} />}
      {LINE_LEVELS.includes(node.kind) && <PlotlinesField d={d} node={node} />}
      {node.kind !== 'series' && node.kind !== 'book' && node.kind !== 'arc' && <CastField d={d} node={node} />}
      {LINE_LEVELS.includes(node.kind) && <WordsField d={d} node={node} />}
      {node.kind === 'series' && <div className="bkFields"><GoalInput label="Number of books" value={node.bookCountTarget} onChange={bookCountTarget => set({ bookCountTarget })} /></div>}
      {desk ? node.kind !== 'series' && node.kind !== 'book' && node.kind !== 'arc' && desk.status : node.kind === 'chapter' && <StatusField d={d} node={node} />}
      {V2_FEATURES && node.kind === 'chapter' && <ChapterPublish d={d} node={node} />}
      {node.kind === 'book' && (
        <>
          <Fold name="Stats">{() => <DraftStats book={node} chapters={chaptersOf(ix, node.id)} nodeWords={Object.fromEntries([node, ...inside].map(n => [n.id, d.words(n.id)]))} settings={w.activeProject?.settings} />}</Fold>
          <Fold name="Page formatting">{() => <PreviewFormatFields w={w} book={node} />}</Fold>
          {V2_FEATURES && <Fold name="Publish">{() => <BookPublish projectId={w.activeProjectId} bookId={node.id} />}</Fold>}
        </>
      )}
      <div className="bkRow bkRow--top">
        <div className="bkGrow">{node.kind !== 'series' && <NodeFlags flags={d.flags} tree="outline" nodeId={node.id} label={label} />}</div>
        <DeleteControl
          tone="dark" onConfirm={() => (node.kind === 'series' ? w.deleteSeries(node.id) : w.deleteOutlineNode(node.id))}
          message={node.kind === 'series' ? `Delete ${label}? Its books stay on the shelf.` : `Delete ${label}${inside.length ? ` and the ${inside.length} ${inside.length === 1 ? 'part' : 'parts'} in it` : ''}?${words > 0 ? ` Its ${nf(words)} words go to the Scratchpad.` : ''}`}
        />
      </div>
    </div>
  )
}
