import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react'
import { listCharacters } from '../../../../api/charactersApi'
import { listProjectRevisions } from '../../../../api/historyFetch'
import { listItems } from '../../../../api/itemsApi'
import { listPlaces } from '../../../../api/mapsApi'
import { PACE_WEEKS } from '../../../../lib/bookGoals'
import type { DayTotals } from '../../../../lib/facets'
import {
  balance, bookForecast, bookProgress, booksWithChapters, forecastPhrase, paceFacts, placedInChapters, plotlinesOf, quietLongest, scopeChapters,
  SITTING_WEEKS, threadsPerChapter, type BookProgress,
} from '../../../../lib/shelfAnalytics'
import { BarChartIcon, ClockIcon, ListIcon, PlotIcon, type IconProps } from '../../../icons'
import { getFacetActivity } from '../schedule/scheduleApi'
import { localToday } from '../schedule/useSchedule'
import { useWordCounts } from '../useWordCounts'
import type { WriterWorkspace } from '../useWriterWorkspace'

// The Project console's Analytics tile (the WUI levels redesign, SL2): the whole project or one book, read four ways (lib/shelfAnalytics.ts).
// Progress, Complexity, Balance and Pace, each a section of the tile, side by side as the tile widens.

interface Loaded {
  daily: Record<string, DayTotals>
  sittings: Record<string, number> | undefined
  revised: Set<string> // chapters with a revision saved by hand
  characters: number | null
  items: number | null
  places: number | null
}
const NOTHING: Loaded = { daily: {}, sittings: undefined, revised: new Set(), characters: null, items: null, places: null }

// What the outline and the plot do not hold: the activity, the revisions and the counts of the project's characters, items and places. Each is
// read once when the tile opens (or the project changes); one that cannot be read is left out, the rest still show.
function useAnalyticsData(projectId: string | null): Loaded {
  const [data, setData] = useState<Loaded>(NOTHING)
  useEffect(() => {
    if (!projectId) return undefined
    let live = true
    const soft = <T,>(p: Promise<T>): Promise<T | null> => p.then(v => v, () => null)
    void Promise.all([
      soft(getFacetActivity(projectId)), soft(listProjectRevisions(projectId)), soft(listCharacters(projectId)), soft(listItems(projectId)), soft(listPlaces(projectId)),
    ]).then(([activity, revisions, characters, items, places]) => {
      if (!live) return
      const count = (list: unknown[] | null) => (Array.isArray(list) ? list.length : null)
      setData({
        daily: activity?.daily ?? {}, sittings: activity?.sittings,
        revised: new Set((Array.isArray(revisions) ? revisions : []).filter(r => r.trigger === 'manual').map(r => r.chapterId)),
        characters: count(characters), items: count(items), places: count(places),
      })
    })
    return () => { live = false }
  }, [projectId])
  return data
}

const num = (n: number) => Math.round(n).toLocaleString('en-US')
const pct = (share: number) => `${Math.round(share * 100)}%`
const weeksAgo = (n: number) => (n === 0 ? 'This week' : n === 1 ? 'Last week' : `${n} weeks ago`)

function Section({ title, Icon, children }: { title: string; Icon: ComponentType<IconProps>; children: ReactNode }) {
  return (
    <section className="wrShelfAnCell" aria-label={title}>
      <h3 className="wrShelfAnHead"><Icon size={16} /> {title}</h3>
      {children}
    </section>
  )
}

// One measure as a bar, its share beside it; with nothing to measure, why.
function Measure({ label, share, none, title }: { label: string; share: number | null; none: string; title?: string }) {
  return (
    <div className="wrShelfAnRow" title={title}>
      <span className="wrShelfAnLabel">{label}</span>
      {share === null ? <span className="wrShelfAnNone">{none}</span> : (
        <>
          <span className="wrShelfBar" aria-hidden><i style={{ width: pct(share) }} /></span>
          <span className="wrShelfAnPct">{pct(share)}</span>
        </>
      )}
    </div>
  )
}

const KNOWN_SAYS = { outline: 'Chapters that are more than an idea, of the chapters (or the number there are to be, when more)', revised: 'Chapters that are drafted, with every revision on them resolved' }
function ProgressOf({ p, says }: { p: BookProgress; says?: typeof KNOWN_SAYS }) {
  return (
    <div className="wrShelfAnBook" role="group" aria-label={p.title}>
      <b>{p.title}</b>
      <Measure label="Words" share={p.wordsShare} none="no word goal" title={p.wordGoal ? `${num(p.words)} of ${num(p.wordGoal)} words` : `${num(p.words)} words`} />
      <Measure label="Outline filled" share={p.outline} none="no chapters" title={says?.outline ?? 'Chapters with moments, of the chapters (or the chapter target, when more)'} />
      <Measure label="Plotlines with plotpoints" share={p.plotlines} none="no plotlines" title="The plot's plotlines with a plotpoint in this book" />
      <Measure label="Plotpoints placed" share={p.placed} none="no plotpoints" title="Of the plotpoints of the plotlines in this book, the ones placed" />
      <Measure label="Chapters revised" share={p.revised} none="no chapters" title={says?.revised ?? 'Chapters with a revision saved by hand'} />
    </div>
  )
}

function Stat({ n, label }: { n: number | null; label: string }) {
  return <div className="wrShelfAnStat"><b>{n === null ? '–' : n.toLocaleString('en-US', { maximumFractionDigits: 1 })}</b><span>{label}</span></div>
}

// Bars standing side by side, each as tall as its share of the highest.
function Columns({ values, label, title }: { values: number[]; label: string; title: (i: number) => string }) {
  const top = Math.max(1, ...values)
  return (
    <div className="wrShelfColumns" role="img" aria-label={label}>
      {values.map((v, i) => <i key={i} style={{ height: `${Math.max(v > 0 ? 4 : 0, (v / top) * 100)}%` }} title={title(i)} />)}
    </div>
  )
}

// `known`: the chapters that are outlined and those that are revised, when they are known another way (the bookcase's chapter status).
export default function ShelfAnalytics({ w, known }: { w: WriterWorkspace; known?: { outlined: Set<string>; revised: Set<string> } }) {
  const counts = useWordCounts(w.activeProjectId)
  const data = useAnalyticsData(w.activeProjectId)
  const [chosen, setChosen] = useState<string | null>(null)
  const books = useMemo(() => booksWithChapters(w.outlineNodes), [w.outlineNodes])
  const placed = useMemo(() => placedInChapters(w.outlineNodes, w.plotNodes), [w.outlineNodes, w.plotNodes])
  const lines = useMemo(() => plotlinesOf(w.plotNodes), [w.plotNodes])
  const bookId = chosen && books.some(b => b.id === chosen) ? chosen : null
  const shown = bookId ? books.filter(b => b.id === bookId) : books
  const chapters = scopeChapters(books, bookId)
  const of = bookId ? ` of ${shown[0].title}` : ''
  const wordsOf = (id: string) => counts.books[id] ?? counts.nodes[id] ?? 0
  const today = localToday()
  const pace = paceFacts(data.daily, data.sittings, today)

  const threads = threadsPerChapter(chapters, placed)
  const quiet = quietLongest(chapters, placed, lines)
  const rows = balance(chapters, placed, lines)
  const brightest = Math.max(0, ...rows.flatMap(r => r.shares))
  const most = threads.indexOf(Math.max(...threads))
  const plotlineCount = lines.length

  return (
    <div className="wrShelfAnalytics">
      <div className="wrChoice" role="group" aria-label="Which books">
        <button type="button" className={bookId === null ? 'on' : undefined} aria-pressed={bookId === null} onClick={() => setChosen(null)}>Whole project</button>
        {books.map(b => (
          <button key={b.id} type="button" className={bookId === b.id ? 'on' : undefined} aria-pressed={bookId === b.id} onClick={() => setChosen(b.id)}>{b.title}</button>
        ))}
      </div>
      <div className="wrShelfAnGrid">
        <Section title="Progress" Icon={BarChartIcon}>
          {shown.length === 0 && <p className="wrHint">No books yet.</p>}
          {shown.map(b => <ProgressOf key={b.id} p={bookProgress(b, w.outlineNodes, w.plotNodes, placed, wordsOf(b.id), known?.revised ?? data.revised, known?.outlined)} says={known && KNOWN_SAYS} />)}
        </Section>

        <Section title="Complexity" Icon={PlotIcon}>
          <div className="wrShelfAnStats">
            <Stat n={data.characters} label="characters" />
            <Stat n={data.places} label="places" />
            <Stat n={data.items} label="items" />
            <Stat n={plotlineCount} label="plotlines" />
          </div>
          <h4 className="wrShelfAnSub">Plotlines through each chapter{of}</h4>
          {chapters.length === 0 ? <p className="wrHint">No chapters yet.</p> : threads.every(n => n === 0) ? <p className="wrHint">No plotline has a plotpoint in a chapter yet.</p> : (
            <Columns
              values={threads}
              label={`From ${Math.min(...threads)} to ${Math.max(...threads)} plotlines a chapter; the most in chapter ${chapters[most].n}`}
              title={i => `Chapter ${chapters[i].n}: ${threads[i]} ${threads[i] === 1 ? 'plotline' : 'plotlines'}`}
            />
          )}
          <h4 className="wrShelfAnSub">Quiet longest</h4>
          {quiet.length === 0 ? <p className="wrHint">No plotline goes two chapters or more without a plotpoint between its first and its last.</p> : (
            <ul className="wrShelfAnList">
              {quiet.map(q => (
                <li key={q.plotline.id}>
                  <span>{q.plotline.title}{q.plotline.group && ` (${q.plotline.group})`}</span>
                  <span className="wrShelfAnMeta">{q.chapters} chapters, {q.from} to {q.to}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Balance" Icon={ListIcon}>
          <p className="wrHint">Each plotline&apos;s share of each chapter&apos;s plotpoints, brightest where it takes up most.</p>
          {rows.length === 0 ? <p className="wrHint">Place plotpoints in chapters to see how the plotlines share them.</p> : (
            <div className="wrShelfHeatScroll">
              <div
                className="wrShelfHeat" role="img" aria-label={`How much of each chapter${of} each plotline takes up`}
                style={{ gridTemplateColumns: `minmax(120px, max-content) repeat(${chapters.length}, minmax(16px, 1fr))` }}
              >
                <span />
                {chapters.map(c => <span key={c.id} className="wrShelfHeatNum">{c.n}</span>)}
                {rows.map(r => (
                  <div key={r.plotline.id} className="wrShelfHeatRow">
                    <span className="wrShelfHeatLabel">{r.plotline.title}{r.plotline.group && <small>{r.plotline.group}</small>}</span>
                    {r.shares.map((s, i) => (
                      <i
                        key={chapters[i].id} title={`${r.plotline.title}, chapter ${chapters[i].n}: ${pct(s)}`}
                        style={{ background: `color-mix(in srgb, var(--level-ink) ${brightest > 0 ? Math.round((s / brightest) * 90) : 0}%, transparent)` }}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Section>

        <Section title="Pace" Icon={ClockIcon}>
          <div className="wrShelfAnStats">
            <Stat n={pace.perWeek} label={`words a week (last ${PACE_WEEKS})`} />
            <Stat n={pace.perSitting} label="words a sitting" />
            <Stat n={pace.sittingsPerWeek} label={`sittings a week (last ${SITTING_WEEKS})`} />
          </div>
          <h4 className="wrShelfAnSub">Words each week</h4>
          {pace.weekly.every(n => n === 0) ? <p className="wrHint">No words drafted in the last {PACE_WEEKS} weeks.</p> : <Columns
            values={pace.weekly}
            label={`Words each of the last ${PACE_WEEKS} weeks, the oldest first: ${pace.weekly.map(num).join(', ')}`}
            title={i => `${weeksAgo(PACE_WEEKS - 1 - i)}: ${num(pace.weekly[i])} words`}
          />}
          <ul className="wrShelfAnList">
            {shown.map(b => (
              <li key={b.id}><span><b>{b.title}</b>: {forecastPhrase(bookForecast(b.node, wordsOf(b.id), pace.pace, today))}</span></li>
            ))}
          </ul>
        </Section>
      </div>
    </div>
  )
}
