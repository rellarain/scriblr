import type { LedgerEntry, ActivityDay } from '../api/reader'
import type { TrainingState } from '../api/types'
import type { StaffMessage } from '../feedback/feedbackTypes'
import { FACET_LABEL, type ActivityEvent, type FacetActivityData } from '../lib/facets'
import type { PlanItem } from '../plan/planTypes'
import { timeOfSlot, type RoleKey } from '../schedule/roleCalendar'
import type { Chat, ScheduleWeek } from '../support/supportTypes'
import { indexOf } from '../assets/Interfaces/learning/learningContent'
import { dayMinutes, timeText } from '../assets/Interfaces/learning/learningTime'

// The Activity Log (UUI U6): what was done, by day and by role. A day is a summary line per role ("Writing: 1,240 words in 2 projects ·
// 2 h 10 min"), each opening to that day's events with their times. It is worked out from where each role keeps its record: the projects'
// facet activity (writing), the Reader's days and ledger (reading), Learning's progress (learning), the support chats closed and the helper
// shifts (helper), and the Project Plan items done and the feedback checked (admin).

export interface LogEvent { time: string | null; text: string }
export interface RoleDay { role: RoleKey; summary: string; events: LogEvent[] }

const pad = (n: number) => String(n).padStart(2, '0')
const localDay = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const localTime = (iso: string) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
const slotClock = (slot: number) => `${pad(Math.floor(slot / 6))}:${pad((slot % 6) * 10)}`
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
const byTime = (a: LogEvent, b: LogEvent) => (a.time ?? '').localeCompare(b.time ?? '')
export const duration = (minutes: number): string => {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? `${h} h${m ? ` ${pad(m)} min` : ''}` : `${m} min`
}
const quote = (s: string) => `“${s}”`

// ---- writing ----

export interface ProjectActivity { title: string; data: FacetActivityData }

const ACTION_TEXT: Record<ActivityEvent['action'], (n: number) => string> = {
  words: n => (n >= 0 ? plural(n, 'word') : `${plural(-n, 'word')} cut`),
  create: n => `${n} added`, edit: () => 'edited', delete: n => `${n} removed`, flag: n => plural(n, 'flag'),
  resolve: n => `${plural(n, 'flag')} closed`, tick: n => `${n} ticked`, setting: () => 'settings changed', read: () => 'read',
}

export function writingDay(projects: ProjectActivity[], date: string): RoleDay | null {
  let words = 0
  let projectsWorked = 0
  const slots = new Set<string>()
  const lines = new Map<string, { slot: number; text: string; amount: number; action: ActivityEvent['action'] }>()
  projects.forEach((p, pi) => {
    const events = p.data.events.filter(e => e.date === date)
    if (events.length === 0) return
    projectsWorked += 1
    words += Math.max(0, p.data.daily[date]?.draft ?? 0)
    for (const e of events) {
      slots.add(`${pi}:${e.slot}`)
      const key = `${pi}:${e.facet}:${e.action}:${e.nodeId ?? e.label ?? ''}`
      const seen = lines.get(key)
      if (seen) seen.amount += e.amount
      else lines.set(key, { slot: e.slot, action: e.action, amount: e.amount, text: `${p.title} · ${FACET_LABEL[e.facet]}${e.label ? `, ${e.label}` : ''}` })
    }
  })
  if (projectsWorked === 0) return null
  const minutes = new Set([...slots].map(s => s.split(':')[1])).size * 10
  const events = [...lines.values()].sort((a, b) => a.slot - b.slot).map(l => ({ time: slotClock(l.slot), text: `${l.text}: ${ACTION_TEXT[l.action](l.amount)}` }))
  const what = words > 0 ? plural(words, 'word') : plural(lines.size, 'change')
  return { role: 'writing', summary: `${what} in ${plural(projectsWorked, 'project')} · ${duration(minutes)}`, events }
}

// ---- reading ----

const LEDGER_TEXT: Record<LedgerEntry['kind'], string> = { grant: 'Credits arrived', borrow: 'Borrowed', extend: 'Extended', refund: 'Refunded' }

export function readingDay(activity: Record<string, ActivityDay>, ledger: LedgerEntry[], titleOf: (bookId: string) => string, date: string): RoleDay | null {
  const day = activity[date]
  const entries = ledger.filter(l => localDay(l.at) === date && l.kind !== 'grant')
  if (!day?.pages && !day?.minutes && entries.length === 0) return null
  const events: LogEvent[] = entries.map(l => ({ time: localTime(l.at), text: `${LEDGER_TEXT[l.kind]}${l.bookId ? ` ${quote(titleOf(l.bookId))}` : ''}${l.delta ? ` (${plural(Math.abs(l.delta), 'credit')})` : ''}` }))
  if (day?.pages || day?.minutes) events.unshift({ time: null, text: `Read ${plural(day.pages, 'page')} in ${plural(day.sessions || 1, 'session')}, ${duration(day.minutes)}` })
  const parts = [...(day?.pages ? [plural(day.pages, 'page')] : []), ...(day?.minutes ? [duration(day.minutes)] : []), ...(entries.length ? [`${plural(entries.length, 'book')} borrowed or changed`] : [])]
  return { role: 'reading', summary: parts.join(' · '), events }
}

// ---- learning ----

export function learningDay(state: TrainingState, date: string): RoleDay | null {
  const index = indexOf(state.content)
  const titles = new Map<string, string>()
  for (const course of state.content.courses) {
    titles.set(course.id, course.title)
    for (const m of course.modules) {
      titles.set(m.id, m.title)
      for (const t of m.tests) titles.set(t.id, t.title)
      for (const l of m.lessons) {
        titles.set(l.id, l.title)
        for (const q of l.quizzes) titles.set(q.id, q.title)
        for (const a of l.articles) {
          titles.set(a.id, a.title)
          if (a.practice) titles.set(a.practice.id, `the practice of ${a.title}`)
        }
      }
    }
    for (const p of course.projects) titles.set(p.id, p.title)
    for (const x of course.exams) titles.set(x.id, x.title)
  }
  const events: LogEvent[] = []
  const done = new Map<string, number>()
  for (const [id, at] of Object.entries(state.progress.completed)) {
    if (localDay(at) !== date) continue
    const kind = index.get(id)?.kind ?? 'item'
    done.set(kind, (done.get(kind) ?? 0) + 1)
    events.push({ time: localTime(at), text: `${kind[0].toUpperCase()}${kind.slice(1)} complete: ${quote(titles.get(id) ?? id)}` })
  }
  let passed = 0
  let taken = 0
  const scores: number[] = []
  for (const [id, attempts] of Object.entries(state.progress.attempts)) {
    for (const a of attempts.filter(x => localDay(x.at) === date)) {
      taken += 1
      if (a.passed) passed += 1
      scores.push(a.score)
      const kind = index.get(id)?.kind ?? 'assessment'
      events.push({ time: localTime(a.at), text: `${kind[0].toUpperCase()}${kind.slice(1)} ${quote(titles.get(id) ?? id)}: ${Math.round(a.score)}%, ${a.passed ? 'passed' : 'not passed'}` })
    }
  }
  for (const [id, at] of Object.entries(state.progress.enrolled)) {
    if (localDay(at) === date) events.push({ time: localTime(at), text: `Enrolled in ${quote(titles.get(id) ?? id)}` })
  }
  // The day's learning time (LUI L6): a line for each course, at the first 10-minute block with activity, and the day's total first in the summary.
  let minutes = 0
  for (const [id, days] of Object.entries(state.progress.time ?? {})) {
    const day = days[date]
    const m = dayMinutes(day)
    if (!day || m.minutes === 0) continue
    minutes += m.minutes
    const first = Math.min(...day.learning, ...day.writer)
    const writer = m.writer ? ` (${timeText(m.writer)} in the Writer, on its project)` : ''
    events.push({ time: timeOfSlot(first), text: `Learned ${timeText(m.minutes)} in ${quote(titles.get(id) ?? id)}${writer}` })
  }
  if (events.length === 0) return null
  const parts = (minutes ? [`${timeText(minutes)} learning`] : [])
    .concat([...done].map(([kind, n]) => plural(n, kind)))
    .concat(taken ? [`${plural(passed, 'assessment')} passed of ${taken}${scores.length === 1 ? ` (${Math.round(scores[0])}%)` : ''}`] : [])
  const enrolments = events.filter(e => e.text.startsWith('Enrolled in ')).length
  return { role: 'learning', summary: parts.length ? parts.join(', ') : plural(enrolments, 'enrolment'), events: events.sort(byTime) }
}

// ---- helper ----

export function helperDay(closed: Chat[], me: string, weeks: ScheduleWeek[], today: string, date: string): RoleDay | null {
  const events: LogEvent[] = []
  for (const c of closed) {
    const end = [...c.events].reverse().find(e => e.kind === 'closed')
    if (!end || localDay(end.at) !== date || (end.staffId && end.staffId !== me) || (!end.staffId && c.staffId !== me)) continue
    events.push({ time: localTime(end.at), text: `Closed the chat with ${c.userName || 'a writer'}` })
  }
  let shiftHours = 0
  if (date <= today) {
    for (const w of weeks) {
      for (const b of w.blocks) {
        const d = new Date(`${w.start}T12:00:00`)
        d.setDate(d.getDate() + b.day)
        if (localDay(d.toISOString()) === date) { shiftHours += b.hours; events.unshift({ time: `${pad(b.start)}:00`, text: `Helper shift, ${b.start}:00–${b.start + b.hours}:00` }) }
      }
    }
  }
  if (events.length === 0) return null
  const parts = [...(shiftHours ? [`a ${shiftHours} h shift`] : []), ...(events.length - (shiftHours ? 1 : 0) > 0 ? [`${plural(events.length - (shiftHours ? 1 : 0), 'chat')} closed`] : [])]
  return { role: 'helper', summary: parts.join(', '), events: events.sort(byTime) }
}

// ---- admin ----

export function adminDay(items: PlanItem[], me: string, checked: StaffMessage[], date: string): RoleDay | null {
  const done = items.filter(i => i.doneAt && localDay(i.doneAt) === date && (i.claimedBy === me || (i.assignee?.kind === 'staff' && i.assignee.id === me)))
  const mine = checked.filter(m => m.checkedByMe && m.checkedAt && localDay(m.checkedAt) === date)
  if (done.length === 0 && mine.length === 0) return null
  const events: LogEvent[] = [
    ...done.map(i => ({ time: localTime(i.doneAt as string), text: `Plan item done: ${quote(i.title)}` })),
    ...mine.map(m => ({ time: localTime(m.checkedAt as string), text: `Checked feedback ${quote(m.text.length > 60 ? `${m.text.slice(0, 59)}…` : m.text)}` })),
  ].sort(byTime)
  const parts = [...(done.length ? [`${plural(done.length, 'plan item')} done`] : []), ...(mine.length ? [`${plural(mine.length, 'feedback message')} checked`] : [])]
  return { role: 'admin', summary: parts.join(', '), events }
}
