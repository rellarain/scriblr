import { FACET_LABEL, FACETS, slotTime, type RibbonData } from '../lib/facets'
import type { GoalProgress } from '../lib/projection'
import type { ShiftOccurrence } from '../lib/recurrence'

// The notices the app works out itself (UUI U4) and posts to the backend, each under a key that says what it is about, so the same event is kept
// once and a dismissed one never comes back: schedule reminders (a session about to start, or one that went by with nothing done) from the
// header ribbon's shifts and today's activity, and goals and streaks (a goal reached, a deadline near, an estimate slipping past its deadline,
// a streak at risk) from the Writer's Schedule console, which has the goals' progress.

export type NoticeKind = 'feedback' | 'schedule' | 'requests' | 'goals'
export type NoticePage = 'writer' | 'reader' | 'learning' | 'user' | 'helper' | 'admin'
export interface NoticeOpen { page: NoticePage; target: string; label: string }
export interface NewNotice { key: string; kind: NoticeKind; text: string; open: NoticeOpen }

export const DEFAULT_LEAD_MINUTES = 15
const toWriter = (label: string, target = ''): NoticeOpen => ({ page: 'writer', target, label })

// A session that starts within the lead time, and one that ended today with no activity logged in any of its slots.
export function scheduleNotices(shifts: ShiftOccurrence[], ribbon: RibbonData | null, nowSlot: number, leadMinutes = DEFAULT_LEAD_MINUTES): NewNotice[] {
  const out: NewNotice[] = []
  for (const s of shifts) {
    const name = `${FACET_LABEL[s.facet]} session${s.title ? ` “${s.title}”` : ''}`
    const at = slotTime(s.startSlot)
    // The clock's slot began up to ten minutes ago, so a session one slot ahead starts in 10 to 19 minutes.
    if (s.startSlot > nowSlot && (s.startSlot - nowSlot) * 10 <= Math.max(10, leadMinutes)) {
      out.push({ key: `schedule:soon:${s.shiftId}:${s.date}:${s.startSlot}`, kind: 'schedule', text: `${name} starts at ${at}.`, open: toWriter('Open the schedule', 'schedule') })
    }
    if (ribbon && ribbon.date === s.date && s.endSlot <= nowSlot) {
      let done = 0
      for (const f of FACETS) for (let i = s.startSlot; i < s.endSlot; i += 1) done += ribbon.today[f]?.[i] ?? 0
      if (done === 0) {
        out.push({ key: `schedule:missed:${s.shiftId}:${s.date}:${s.startSlot}`, kind: 'schedule', text: `Missed: ${name} at ${at}. Move it or let it go.`, open: toWriter('Open the schedule', 'schedule') })
      }
    }
  }
  return out
}

// A goal's progress with whose it is: a project's title, or null for the account's own.
export interface LabelledProgress { owner: string | null; ownerId: string; p: GoalProgress }

const goalName = (x: LabelledProgress) => `${x.owner ? `${x.owner}’s` : 'Your'} ${FACET_LABEL[x.p.goal.facet].toLowerCase()} goal`
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

// From the goals' progress and the account's streak: a goal reached, a deadline within three days, an estimate past its deadline (once a week),
// and, from six in the evening, a streak of two days or more that today has not kept yet.
export function goalNotices(progress: LabelledProgress[], o: { today: string; week: string; streak: number; todayActive: boolean; hour: number }): NewNotice[] {
  const out: NewNotice[] = []
  for (const x of progress) {
    const { goal, status, daysLeft, deadline, finishes, current } = x.p
    const of = goal.total !== null ? ` (${current.toLocaleString('en-US')} of ${goal.total.toLocaleString('en-US')})` : ''
    if (status === 'done') {
      out.push({ key: `goals:reached:${x.ownerId}:${goal.id}`, kind: 'goals', text: `Goal reached: ${goalName(x)}${of}.`, open: toWriter('Open the goals', 'goals') })
      continue
    }
    if (deadline && daysLeft !== null && daysLeft >= 0 && daysLeft <= 3) {
      const when = daysLeft === 0 ? 'today' : `in ${plural(daysLeft, 'day')}`
      out.push({ key: `goals:deadline:${x.ownerId}:${goal.id}:${deadline}`, kind: 'goals', text: `Deadline ${when}: ${goalName(x)}${of}.`, open: toWriter('Open the goals', 'goals') })
    }
    if (status === 'behind' && deadline && finishes && finishes > deadline) {
      out.push({
        key: `goals:slipping:${x.ownerId}:${goal.id}:${o.week}`, kind: 'goals',
        text: `Behind: at this pace ${goalName(x)} finishes on ${finishes}, after its deadline (${deadline}).`, open: toWriter('Open the goals', 'goals'),
      })
    }
  }
  if (o.streak >= 2 && !o.todayActive && o.hour >= 18) {
    out.push({ key: `goals:streak:${o.today}`, kind: 'goals', text: `Streak at risk: a little work today keeps your ${o.streak}-day streak.`, open: toWriter('Open the Writer') })
  }
  return out
}
