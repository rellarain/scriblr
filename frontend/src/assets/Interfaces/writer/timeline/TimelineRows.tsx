import type { ReactNode } from 'react'
import { ChevronDownIcon, ChevronRightIcon } from '../../../icons'
import { setKv } from '../../../../settings/settingsStore'
import { useStoredState } from '../storage'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { valueText } from './lanes'
import { momentTitle, type Moment } from './timelineItems'
import { TIMELINE_MOMENT, TIMELINE_TAB } from './TimelinePane'
import { useTimelineData } from './useTimelineData'

// The Timeline's read-only tree (Setting and Timeline ST10): under the Timeline element's row in the plot tree, the moments things are at, grouped by
// calendar (when there are several), then by its largest unit and the one under it (a year, then its months). A moment's row opens it in the Timeline.
// A calendar's rows are open, a year's and a month's folded, until the writer says otherwise.

const DEPTH = 12

export default function TimelineRows({ w, depth, onPick }: { w: WriterWorkspace; depth: number; onPick: (id: string) => void }) {
  const { moments, ready } = useTimelineData(w)
  const systems = w.activeProject?.settings.timeSystems ?? []
  const [toggled, setToggled] = useStoredState<string[]>(`scriblr.writer.bookcase.timelineFolds.${w.activeProjectId ?? ''}`, [])
  const flipped = new Set(toggled)
  const toggle = (key: string) => setToggled(prev => (prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]))
  const open = (key: string, byDefault: boolean) => byDefault !== flipped.has(key)
  const choose = (m: Moment) => { setKv(TIMELINE_MOMENT, m.key); setKv(TIMELINE_TAB, 'moment'); onPick('el-timeline') }

  const chev = (key: string, label: string, isOpen: boolean) => (
    <button type="button" className="bkChev" aria-expanded={isOpen} aria-label={`${isOpen ? 'Fold' : 'Unfold'} ${label}`} title={isOpen ? 'Fold' : 'Unfold'} onClick={() => toggle(key)}>
      {isOpen ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}
    </button>
  )
  const group = (key: string, label: string, count: number, at: number, byDefault: boolean, kids: () => ReactNode[]): ReactNode[] => {
    const isOpen = open(key, byDefault)
    return [
      <div key={key} className="bkPRow bkPRow--time" style={{ marginLeft: at * DEPTH }}>
        {chev(key, label, isOpen)}
        <span className="bkPName bkGrow">{label}</span>
        <span className="bkPCount" title={`${count} ${count === 1 ? 'moment' : 'moments'}`}>{count}</span>
      </div>,
      ...(isOpen ? kids() : []),
    ]
  }
  const momentRow = (m: Moment, at: number) => {
    const title = momentTitle(systems, m.moment)
    const things = new Set(m.items.map(it => it.id)).size
    return (
      <div key={m.key} className="bkPRow bkPRow--moment" style={{ marginLeft: at * DEPTH }}>
        <span className="bkChev" aria-hidden="true" />
        <button type="button" className="bkPName bkGrow" title={m.items.map(it => it.label).join('\n')} onClick={() => choose(m)}>{title}</button>
        <span className="bkPCount" title={`${things} ${things === 1 ? 'thing' : 'things'} at it`}>{things}</span>
      </div>
    )
  }

  if (!ready && moments.length === 0) return <p className="bkSoft bkPNote" style={{ marginLeft: depth * DEPTH }}>Reading…</p>
  if (moments.length === 0) return <p className="bkSoft bkPNote" style={{ marginLeft: depth * DEPTH }}>Nothing has a time yet.</p>

  // By calendar (a moment of a calendar that is gone is left out), then by its largest unit, then by the next one.
  const rows: ReactNode[] = []
  const many = new Set(moments.map(m => m.moment.system)).size > 1
  for (const s of systems) {
    const here = moments.filter(m => m.moment.system === s.id)
    if (here.length === 0) continue
    const at0 = many ? depth + 1 : depth
    const byUnit = (list: Moment[], i: number, at: number, prefix: string): ReactNode[] => {
      const u = s.units[i]
      // Down to two units; below them, the moments themselves.
      if (!u || i > 1) return list.map(m => momentRow(m, at))
      const runs: Array<{ v: number | undefined; list: Moment[] }> = []
      for (const m of list) {
        const v = m.moment.values[u.id]
        const last = runs[runs.length - 1]
        if (last && last.v === v) last.list.push(m)
        else runs.push({ v, list: [m] })
      }
      // A unit with nothing under it given (a moment only to the year) is not a group: its moments stand here.
      return runs.flatMap((r): ReactNode[] => (r.v === undefined
        ? r.list.map(m => momentRow(m, at))
        : group(`${prefix}/${u.id}:${r.v}`, valueText(s, i, r.v, false), r.list.length, at, false, () => byUnit(r.list, i + 1, at + 1, `${prefix}/${u.id}:${r.v}`))))
    }
    if (many) rows.push(...group(`sys:${s.id}`, s.name || 'A calendar', here.length, depth, true, () => byUnit(here, 0, at0, s.id)))
    else rows.push(...byUnit(here, 0, at0, s.id))
  }
  return <>{rows}</>
}
