import { useEffect } from 'react'
import { addDays } from '../../../lib/projection'
import { loadCalendar, useCalendar } from '../../../schedule/calendarStore'
import { mondayOf } from '../../../schedule/roleCalendar'
import { LearningEmpty, LearningFacts, LearningPage } from './LearningPage'
import { courseMinutes, courseTimeText, localSlot, studyMinutes, timeText, weekMinutes } from './learningTime'
import type { LearningState } from './useLearningState'

// The Desk's Time this week (LUI L6): the learning time of the week so far against the study sessions planned on the Schedule, a bar for each day
// (the dashed line is that day's study sessions), and each course's time this week, with what of it was in the Writer on its project.

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

export function TimeThisWeek({ t, today = localSlot().date }: { t: LearningState; today?: string }) {
  const calendar = useCalendar()
  useEffect(() => { void loadCalendar() }, [])
  const monday = mondayOf(today)
  const sunday = addDays(monday, 6)
  const days = weekMinutes(t.progress, monday)
  const planned = studyMinutes(calendar.blocks, monday)
  const total = sum(days.map(d => d.minutes))
  const plan = sum(planned)
  const top = Math.max(60, ...days.map(d => d.minutes), ...planned)
  const pct = (minutes: number) => `${Math.round((minutes / top) * 100)}%`
  const courses = t.content.courses
    .map(c => ({ c, m: courseMinutes(t.progress, c.id, monday, sunday) }))
    .filter(x => x.m.minutes > 0)
  return (
    <LearningPage page="time">
      <p className="lrTimeHead">
        <span><b className="lrTimeBig">{timeText(total)}</b> learned</span>
        <span className="lrTimePlan">{plan > 0 ? `of ${timeText(plan)} planned in study sessions` : 'No study sessions planned this week'}</span>
      </p>
      <div
        className="lrWeek" role="img"
        aria-label={`Minutes learned each day this week against the study sessions planned: ${days.map((d, i) => `${DAYS[i]} ${d.minutes} of ${planned[i]}`).join(', ')}`}
      >
        {days.map((d, i) => (
          <div key={d.date} className={`lrWeekDay${d.date === today ? ' lrWeekDay--today' : ''}`}>
            <div className="lrWeekBar">
              <i className="lrWeekLearned" style={{ height: pct(d.minutes) }} />
              {planned[i] > 0 && <span className="lrWeekPlanned" style={{ bottom: pct(planned[i]) }} />}
            </div>
            <span className="lrWeekName" aria-hidden="true">{DAYS[i].slice(0, 3)}</span>
          </div>
        ))}
      </div>
      {courses.length > 0
        ? <LearningFacts label="Time this week by course" facts={courses.map(({ c, m }) => [c.title, courseTimeText(m)])} />
        : <LearningEmpty>No learning time this week yet.</LearningEmpty>}
      <p className="lrCheckAbout">Counted in 10-minute blocks with activity: reading and moving between articles, answering checks, and writing in a course’s project in the Writer. The dashed line is the study sessions on your Schedule.</p>
    </LearningPage>
  )
}
