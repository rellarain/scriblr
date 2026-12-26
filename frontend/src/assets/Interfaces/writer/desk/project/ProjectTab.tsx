import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { StoppedAt, UnitStatus } from '../../../../../api/types'
import { paceAmount, usualPace, weeklyTotals } from '../../../../../lib/bookGoals'
import { measureOf, sittingLog, trendOf, trendSays } from '../../../../../lib/desk/measures'
import { STATUS_NAME } from '../../../../../lib/desk/unitStatus'
import { whatIsLeft, type Pair } from '../../../../../lib/desk/whatIsLeft'
import type { DayTotals } from '../../../../../lib/facets'
import { clock } from '../../../../../lib/schedule/dates'
import { bookForecast, forecastPhrase, placedInChapters } from '../../../../../lib/shelfAnalytics'
import { requestSchedule } from '../../../../../schedule/global/openRequest'
import { useEverySchedule } from '../../../../../schedule/global/useEverySchedule'
import { CalendarIcon, CheckIcon, ChevronDownIcon, ChevronRightIcon, PlayIcon } from '../../../../icons'
import { useNotesHere, useDraftsHold, useShelfMarks } from '../../bookcase/draft/DraftsProvider'
import { useOutlineDesk } from '../../bookcase/outline/useOutlineDesk'
import { relevantLines } from '../../bookcase/plot/assigning'
import { placeName, useAssigning } from '../../bookcase/plot/assignTool'
import RemovedTexts from '../../bookcase/scratch/RemovedTexts'
import { useRemoved } from '../../bookcase/scratch/useRemoved'
import Levels from '../../bookcase/settings/Levels'
import { Later, Section, Switch, dayText } from '../../bookcase/settings/parts'
import { Analytics, DeleteProject, Details } from '../../bookcase/settings/SettingsTile'
import HistoryTab from '../../history/HistoryTab'
import { nodeLabel } from '../../plotTree'
import { getFacetActivity } from '../../schedule/scheduleApi'
import { localToday } from '../../schedule/useSchedule'
import { useStoredState } from '../../storage'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { useDeskSide } from '../Desk'
import { useDraftView } from '../draft/useDraftView'
import { notesOf, passUnits } from '../notes/notes'
import { nodeStatus, type StatusFacts } from '../outline/deskStatus'
import UnitStatusMark from '../outline/UnitStatusMark'
import '../../bookcase/settings/settings.scss'
import './projectTab.scss'

// The desk's Project tab (the Writer as a desk, D10): at rest it answers what to do now. Next (the line left for next time and where the writing
// stopped), What is left (lib/desk/whatIsLeft.ts, each line a way to what it counts), Goal and pace (lib/desk/measures.ts: the measure follows the
// work, totals and a trend with no chain to break, a log of sittings, and the switch that hides the counts), and Today from the Schedule. Folded
// beneath, and widening the section when they are big: Details, Levels, Analytics, History (with the removed texts, restored from there) and Delete.

const WRITING = ['writing' as const]
const WIDE_BY = 460
const WIDE: readonly string[] = ['Analytics', 'History']
const ORDER: UnitStatus[] = ['empty', 'sketched', 'drafted', 'revised', 'done']
const nothing = () => {}
const num = (n: number) => Math.round(n).toLocaleString('en-US')
const many = (n: number, one: string, more: string) => `${num(n)} ${n === 1 ? one : more}`

// A part folded under the tab's resting state: its name is a button, and what it holds is drawn when it is open.
function Fold({ name, open, onToggle, says, children }: { name: string; open: boolean; onToggle: () => void; says?: string; children: () => ReactNode }) {
  return (
    <div className={open ? 'dkpFold dkpFold--open' : 'dkpFold'}>
      <h3 className="bkLab dkpFoldHead"><button type="button" aria-expanded={open} onClick={onToggle}>{open ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />} {name}</button>{says && <span className="bkNum">{says}</span>}</h3>
      {open && <div className="dkpFoldIn">{children()}</div>}
    </div>
  )
}

// One line of What is left: how many, of what, and a press goes to them.
function Left({ n, says, onGo }: { n: number; says: string; onGo?: () => void }) {
  if (n === 0) return null
  const body = <><b className="bkNum">{num(n)}</b><span className="bkGrow">{says}</span></>
  return <li>{onGo ? <button type="button" className="dkpRow" onClick={onGo}>{body}<ChevronRightIcon size={12} /></button> : <span className="dkpRow">{body}</span>}</li>
}

function useActivity(projectId: string | null, after: unknown): { daily: Record<string, DayTotals>; sittings: Record<string, number> | undefined } {
  const [data, setData] = useState<{ daily: Record<string, DayTotals>; sittings: Record<string, number> | undefined }>({ daily: {}, sittings: undefined })
  useEffect(() => {
    if (!projectId) return undefined
    let live = true
    getFacetActivity(projectId).then(a => { if (live) setData({ daily: a?.daily ?? {}, sittings: a?.sittings }) }, () => {})
    return () => { live = false }
  }, [projectId, after])
  return data
}

export default function ProjectTab({ w, stoppedAt, next, onNext, onContinue, onNotes, onOutline, onWords, onGone }: {
  w: WriterWorkspace
  // Where the writing stopped, the line left for next time, and going back there.
  stoppedAt: StoppedAt | null
  next: string
  onNext: (text: string) => void
  onContinue: () => void
  // The Notes tab and the Outline tab shown, and words of the text opened where they are.
  onNotes: () => void
  onOutline: () => void
  onWords: (at: { momentId: string; start: number; end: number }) => void
  onGone: () => void
}) {
  const projectId = w.activeProjectId
  const ix = useAssigning()!.index, side = useDeskSide()
  const d = useOutlineDesk(w, ix, nothing)
  const jots = useNotesHere(), { passages, flags, marks } = useShelfMarks(), drafts = useDraftsHold()
  const [dview, setDview] = useDraftView()
  const today = localToday()

  // ---- what is left
  const facts: StatusFacts = { ix, words: d.words, points: id => d.points.get(id)?.length ?? 0, flags: d.flags.flags }
  const units = passUnits(ix).map(u => ({ id: u.node.id, status: nodeStatus(facts, u.node).status }))
  const loose = ix.nodes.filter(n => n.loose)
  const notes = useMemo(() => notesOf(ix, w.plotNodeById, passages, flags.flags, jots.list), [ix, w.plotNodeById, passages, flags.flags, jots.list])
  const chapters = ix.nodes.filter(n => n.kind === 'chapter' && !n.loose)
  const intended: Pair[] = chapters.flatMap(c => relevantLines(ix, c.id).filter(id => w.plotNodeById.get(id)?.kind === 'plotline').map(plotlineId => ({ plotlineId, chapterId: c.id })))
  const placed: Pair[] = placedInChapters(w.outlineNodes, w.plotNodes).flatMap(p => (p.plotlineId ? [{ plotlineId: p.plotlineId, chapterId: p.chapterId }] : []))
  const left = whatIsLeft({
    units: [...units, ...loose.map(n => ({ id: n.id, status: nodeStatus(facts, n).status, loose: true }))],
    marks: marks.list, notes: notes.map(n => ({ id: n.id, resolvedAt: n.resolved ? 'done' : null })), intended, placed,
  })
  // (The scenes by how far they have come are the placed ones: a loose scene is its own line.)
  const byStatus = ORDER.map(s => [s, units.filter(u => u.status === s).length] as const)
  const unpaid = marks.list.filter(m => left.unpaid.includes(m.id))
  const [allIntended, setAllIntended] = useState(false)

  // ---- goal and pace
  const activity = useActivity(projectId, w.savedAt)
  const book = ix.chain(w.pickedId).find(n => n.kind === 'book') ?? ix.nodes.find(n => n.kind === 'book') ?? null
  const words = book ? d.words(book.id) : units.reduce((n, u) => n + d.words(u.id), 0)
  const counts = Object.fromEntries(byStatus) as Record<UnitStatus, number>
  const measure = measureOf(counts, words, book ? d.goalOf(book) || null : null)
  const pace = usualPace(weeklyTotals(activity.daily, 'words', today))
  const trend = trendOf(activity.daily, today, measure.work)
  const log = sittingLog(activity.daily, activity.sittings, today)

  // ---- today
  const { board } = useEverySchedule(WRITING, today)
  const todays = board.entriesOn(today).filter(e => e.projectId === projectId && e.step === null).sort((a, b) => (a.time?.start ?? 1440) - (b.time?.start ?? 1440))

  // ---- the folded parts
  const [open, setOpen] = useStoredState<string[]>('scriblr.writer.desk.project.folds', [])
  const isWide = (list: readonly string[]) => list.some(n => WIDE.includes(n))
  const toggle = (name: string) => {
    const to = open.includes(name) ? open.filter(n => n !== name) : [...open, name]
    setOpen(to)
    if (isWide(to) !== isWide(open)) side?.setWide(isWide(to) ? side.own + WIDE_BY : null)
  }
  // (Left open the last time: the section is wide for them again, and gives the room back when the tab is left.)
  useEffect(() => { if (isWide(open)) side?.setWide(side.own + WIDE_BY); return () => side?.setWide(null) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const removed = useRemoved(projectId, w.savedAt)

  if (!projectId) return null
  const stoppedNode = stoppedAt?.nodeId ? ix.byId.get(stoppedAt.nodeId) : null
  const where = stoppedAt ? (stoppedNode ? placeName(ix, stoppedNode) : stoppedAt.nodeId ? null : 'the project\u2019s draft') : null
  const lineOf = (id: string) => { const n = w.plotNodeById.get(id); return n ? nodeLabel(n) : 'A plotline' }
  const shownIntended = allIntended ? left.intended : left.intended.slice(0, 5)
  const scenes = units.length
  const nothingLeft = left.count === 0 && scenes > 0

  return (
    <div className={side?.state === 'wide' ? 'bkSettings bkEdit dkProject dkProject--wide' : 'bkSettings bkEdit dkProject'}>
      <section className="bkCard bkSec" aria-label="Next">
        <h3 className="bkLab">Next</h3>
        <input className="dkpNext bkSerif" value={next} maxLength={500} placeholder="what comes next, for when you are back" aria-label="The line left for next time" onChange={e => onNext(e.target.value)} />
        {where ? (
          <div className="bkRow bkRow--wrap">
            <span className="bkGrow bkSoft">You stopped in <b>{where}</b>{stoppedAt?.at ? `, ${dayText(stoppedAt.at.slice(0, 10))}` : ''}.</span>
            <button type="button" className="bkBtn bkBtn--main" onClick={onContinue}><PlayIcon size={14} /> Continue</button>
          </div>
        ) : <span className="bkSoft">The place you stop writing is kept here, with a way back to it.</span>}
      </section>

      <section className="bkCard bkSec" aria-label="What is left">
        <h3 className="bkLab">What is left</h3>
        {scenes === 0 && left.count === 0 ? <span className="bkSoft">Nothing yet. Type in the Draft, or add a book in the Outline: what is still to do is counted here.</span> : (
          <>
            {scenes > 0 && (
              <div className="dkpStatus" role="group" aria-label={`Scenes by how far they have come: ${byStatus.map(([s, n]) => `${n} ${STATUS_NAME[s].toLowerCase()}`).join(', ')}`}>
                {byStatus.map(([s, n]) => <span key={s} className={n ? undefined : 'dkpNone'} title={`${STATUS_NAME[s]}: ${many(n, 'scene', 'scenes')}`}><UnitStatusMark status={s} size={14} /> <b className="bkNum">{n}</b> {STATUS_NAME[s].toLowerCase()}</span>)}
              </div>
            )}
            {nothingLeft ? <span className="bkSoft">Nothing is left open: no placeholders, no loose scenes, no open notes.</span> : (
              <ul className="dkpLeft">
                <Left n={left.placeholders.length} says={left.placeholders.length === 1 ? 'placeholder to fill' : 'placeholders to fill'} onGo={onNotes} />
                <Left n={left.loose.length} says={left.loose.length === 1 ? 'loose scene to place' : 'loose scenes to place'} onGo={onOutline} />
                <Left n={left.openNotes.length} says={left.openNotes.length === 1 ? 'open note' : 'open notes'} onGo={onNotes} />
                <Left n={left.unpaid.length} says={left.unpaid.length === 1 ? 'set-up with no payoff' : 'set-ups with no payoff'} />
                {unpaid.map(m => <li key={m.id} className="dkpSub"><button type="button" className="dkpRow bkSerif" title="Show these words in the Draft" onClick={() => onWords({ momentId: m.momentId, start: m.start, end: m.end })}><span className="bkGrow bkClip">{m.snippet || 'A set-up'}</span><ChevronRightIcon size={12} /></button></li>)}
                <Left n={left.intended.length} says={left.intended.length === 1 ? 'chapter where a plotline is intended, with no plotpoint yet' : 'chapters where a plotline is intended, with no plotpoint yet'} />
                {shownIntended.map(p => { const c = ix.byId.get(p.chapterId); return c ? <li key={`${p.plotlineId} ${p.chapterId}`} className="dkpSub"><button type="button" className="dkpRow" title="Open this chapter" onClick={() => w.openChapter(c.id)}><span className="bkGrow bkClip"><b>{lineOf(p.plotlineId)}</b> in {placeName(ix, c)}</span><ChevronRightIcon size={12} /></button></li> : null })}
                {left.intended.length > 5 && <li className="dkpSub"><button type="button" className="dkpMore" aria-expanded={allIntended} onClick={() => setAllIntended(!allIntended)}>{allIntended ? 'Fewer' : `And ${left.intended.length - 5} more`}</button></li>}
              </ul>
            )}
          </>
        )}
      </section>

      <section className="bkCard bkSec" aria-label="Goal and pace">
        <div className="bkRow"><h3 className="bkLab bkGrow">Goal and pace</h3><span className="bkSoft">Counts</span><Switch on={dview.counts} label={dview.counts ? 'Hide the counts' : 'Show the counts'} onChange={on => setDview({ counts: on })} /></div>
        {!dview.counts ? <span className="bkSoft">The counts are hidden: here, in the Outline, on the bars and under the Draft.</span> : (
          <>
            <div className="dkpMeasure">
              <b>{measure.unit === 'words'
                ? (measure.of ? `${num(measure.done)} of ${num(measure.of)} words` : many(measure.done, 'word', 'words'))
                : `${num(measure.done)} of ${many(measure.of ?? 0, 'scene', 'scenes')} revised`}</b>
              <span className="bkSoft">{book ? nodeLabel(book) : 'The project'}{measure.work === 'revising' ? ': every scene is drafted, so the scenes are counted now' : ''}</span>
              {measure.share !== null && <span className="dkpBar" aria-hidden="true"><i style={{ width: `${Math.round(measure.share * 100)}%` }} /></span>}
            </div>
            <span>{trendSays(trend, measure.work)}{trend.usual !== null && measure.work === 'drafting' ? ` A usual week before that: ${num(trend.usual)}.` : ''}</span>
            {measure.work === 'drafting' && book && <span className="bkSoft">{pace ? `Your usual pace is ${paceAmount(pace, 'words')} a week. ` : ''}{(s => s.charAt(0).toUpperCase() + s.slice(1))(forecastPhrase(bookForecast(book, words, pace, today)))}.</span>}
            <Fold name="Sittings" open={open.includes('Sittings')} onToggle={() => toggle('Sittings')} says={log.length ? String(log.length) : undefined}>{() => (
              log.length === 0 ? <span className="bkSoft">The days you write are listed here. A day away is not: there is nothing to break.</span> : (
                <ul className="dkpLog" aria-label="The log of sittings">
                  {log.map(l => (
                    <li key={l.day}><span className="bkNum">{dayText(l.day)}</span>
                      <span className="bkGrow">{[l.words !== 0 && `${l.words < 0 ? '\u2212' : '+'}${many(Math.abs(l.words), 'word', 'words')}`, l.sittings > 0 && many(l.sittings, 'sitting', 'sittings'), l.resolved > 0 && `${many(l.resolved, 'note', 'notes')} resolved`].filter(Boolean).join(' \u00b7 ')}</span></li>
                  ))}
                </ul>
              )
            )}</Fold>
          </>
        )}
      </section>

      <section className="bkCard bkSec" aria-label="Today">
        <div className="bkRow"><h3 className="bkLab bkGrow">Today</h3><button type="button" className="bkIcon" aria-label="Open the Schedule" title="Open the Schedule" onClick={requestSchedule}><CalendarIcon size={14} /></button></div>
        {todays.length === 0 ? <span className="bkSoft">Nothing is planned for this project today. The plan is on the Schedule, in the top bar.</span> : (
          <ul className="dkpToday">
            {todays.map(e => <li key={e.key} className={e.status === 'done' ? 'dkpDone' : undefined}><span className="bkNum">{e.time ? clock(e.time.start) : 'any time'}</span><span className="bkGrow bkClip" title={e.title}>{e.title}</span>{e.status === 'done' && <CheckIcon size={12} aria-label="Done" />}</li>)}
          </ul>
        )}
      </section>

      <Fold name="Details" open={open.includes('Details')} onToggle={() => toggle('Details')}>{() => <Details w={w} />}</Fold>
      <Fold name="Levels" open={open.includes('Levels')} onToggle={() => toggle('Levels')}>{() => <Levels w={w} />}</Fold>
      <Fold name="Analytics" open={open.includes('Analytics')} onToggle={() => toggle('Analytics')}>{() => <Section name="Analytics"><Later>{() => <Analytics w={w} />}</Later></Section>}</Fold>
      <Fold name="History" open={open.includes('History')} onToggle={() => toggle('History')} says={removed.list.length ? `${removed.list.length} removed` : undefined}>{() => (
        <>
          <Section name="History"><Later>{() => <HistoryTab w={w} onRestored={() => { void Promise.all([marks.reload(), flags.reload()]); for (const n of w.outlineNodes) if (n.kind === 'chapter' && drafts.current.status(n.id) === 'ready') drafts.current.reload(n.id) }} />}</Later></Section>
          <Section name="Removed texts">
            {removed.list.length === 0 && !removed.error ? <span className="bkSoft">Nothing has been removed. A row taken out of the outline with words in it keeps them here.</span> : <RemovedTexts w={w} removed={removed} />}
          </Section>
        </>
      )}</Fold>
      <Fold name="Delete" open={open.includes('Delete')} onToggle={() => toggle('Delete')}>{() => <DeleteProject w={w} onGone={onGone} />}</Fold>
    </div>
  )
}
