import { useState, type ComponentType, type ReactNode } from 'react'
import type { TrainingAssessment, TrainingContent, TrainingCourse, TrainingProgress } from '../../../api/types'
import CopyPlainText from '../../../components/markup/CopyPlainText'
import Markup, { MarkupInline } from '../../../components/markup/Markup'
import MarkupPlace from '../../../components/markup/MarkupPlace'
import { LearningCheck, whenText } from './LearningCheck'
import { bankQuestions, nextTryAt } from './learningSitting'
import { CheckboxIcon, ChevronLeftIcon, LockIcon, PlayIcon, type IconProps } from '../../icons'
import { assessmentResult, resultText } from './learningContent'
import { LEARNING_PAGES, type LearningPageKey } from './learningPages'

// A button that marks the thing a page or a row is about complete (or not): pressed when it is.
export interface DoneAction { label: string; done: boolean; onClick: () => void }

function DoneButton({ action }: { action: DoneAction }) {
  return (
    <button type="button" className="lrRowAction" aria-label={action.label} title={action.label} aria-pressed={action.done} onClick={action.onClick}>
      <CheckboxIcon size={18} />
    </button>
  )
}

// The body of a Learning tab: the page's name and what it is (with, for a page about one thing, the button that marks it complete), then
// what is on it (or that nothing is yet).
export function LearningPage({ page, done, children }: { page: LearningPageKey; done?: DoneAction; children?: ReactNode }) {
  const { label, definition } = LEARNING_PAGES[page]
  return (
    <div className="lrPage">
      <header className="lrPageHead">
        <div className="lrPageTitleRow">
          <h3 className="lrPageTitle">{label}</h3>
          {done && <DoneButton action={done} />}
        </div>
        <p className="lrPageDefinition">{definition}</p>
      </header>
      {children}
    </div>
  )
}

export function LearningEmpty({ children }: { children: ReactNode }) {
  return <p className="wrMuted lrEmpty">{children}</p>
}

// A part of a page with a heading of its own (the course Home's details, progress and the rest).
export function LearningSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="lrSection" aria-label={title}>
      <h4 className="lrSectionTitle">{title}</h4>
      {children}
    </section>
  )
}

// Facts in label and value pairs ("Length: 2 modules · 3 lessons · 3 articles").
export function LearningFacts({ label, facts }: { label: string; facts: Array<[string, ReactNode]> }) {
  return (
    <dl className="lrFacts" aria-label={label}>
      {facts.map(([name, value]) => <div key={name} className="lrFact"><dt>{name}</dt><dd>{value}</dd></div>)}
    </dl>
  )
}

// What a locked module, lesson or article still needs, at the top of its page.
export function LearningLocked({ needs }: { needs: string }) {
  return <p className="lrLocked" role="note"><LockIcon size={16} /> <span>Locked: needs {needs}.</span></p>
}

export interface RowAction {
  label: string
  Icon: ComponentType<IconProps>
  pressed?: boolean
  // Turned off, with why in its tooltip (an Enrol button while the course needs others complete).
  disabled?: boolean
  title?: string
  onClick: () => void
}

export interface LearningRow {
  id: string
  title: string
  // A second line under the title: what it is (a description in the markup, its first line's words only), then `detail`.
  about?: string
  detail?: string
  onOpen: () => void
  // Icon buttons at the row's right end (Enrol, Leave, mark complete).
  actions?: RowAction[]
  done?: DoneAction
  // A word on its state, in a framed chip before the buttons (Complete, In progress, Locked, Suggested next).
  badge?: string
  // Why it cannot be opened yet ("Locked: needs Goals and stakes complete"): the row shows a lock and does not open.
  locked?: string
}

// A list of things to open: each title opens it, and a row may carry icon buttons of its own.
export function LearningList({ label, openLabel, Icon, rows }: { label: string; openLabel: (title: string) => string; Icon: ComponentType<IconProps>; rows: LearningRow[] }) {
  return (
    <ul className="lrList" aria-label={label}>
      {rows.map(row => (
        <li key={row.id} className={`lrRow${row.locked ? ' lrRow--locked' : ''}`}>
          {row.locked
            ? (
              <span className="lrRowOpen lrRowOpen--locked" title={row.locked}>
                <LockIcon size={18} />
                <span className="lrRowText"><span className="lrRowTitle">{row.title}</span><RowDetail about={row.about} detail={row.detail} /></span>
              </span>
            )
            : (
              <button type="button" className="lrRowOpen" aria-label={openLabel(row.title)} title={openLabel(row.title)} onClick={row.onOpen}>
                <Icon size={18} />
                <span className="lrRowText"><span className="lrRowTitle">{row.title}</span><RowDetail about={row.about} detail={row.detail} /></span>
              </button>
            )}
          {row.badge && <span className="lrBadge">{row.badge}</span>}
          {row.actions?.map(a => (
            <button
              key={a.label} type="button" className="lrRowAction" aria-label={a.label} title={a.title ?? a.label} disabled={a.disabled}
              {...(a.pressed !== undefined ? { 'aria-pressed': a.pressed } : {})} onClick={a.onClick}
            >
              <a.Icon size={18} />
            </button>
          ))}
          {row.done && <DoneButton action={row.done} />}
        </li>
      ))}
    </ul>
  )
}

// A row's second line: the first line of its description (in the markup) and the rest, with a dot between.
export function RowDetail({ about, detail }: { about?: string; detail?: string }) {
  const hasAbout = !!about && about.trim() !== ''
  if (!hasAbout && !detail) return null
  return <span className="lrRowDetail">{hasAbout && <MarkupInline text={about} />}{hasAbout && detail ? ' · ' : ''}{detail}</span>
}

// What a course, module, lesson, exercise or project is: its description in the markup (a link in it opens in its place, with Back).
export function LearningAbout({ text }: { text: string }) {
  if (text.trim() === '') return null
  return <MarkupPlace><Markup text={text} baseLevel={3} className="lrAbout" /></MarkupPlace>
}

// The quiz, test or exam of something: each with its pass mark, how much of its bank a sitting draws, how the learner did, and a button that takes
// it (LearningCheck.tsx, in place of the list, with Back). A test or exam failed last time says when it opens again, and Take waits until then.
export function LearningAssessments({ label, items, kind, content, course, progress, none }: {
  label: string
  items: TrainingAssessment[]
  kind: 'quiz' | 'test' | 'exam'
  content: TrainingContent
  course: TrainingCourse
  progress: TrainingProgress
  none: string
}) {
  const [taking, setTaking] = useState<string | null>(null)
  const open = items.find(i => i.id === taking)
  if (items.length === 0) return <LearningEmpty>{none}</LearningEmpty>
  if (open) {
    return (
      <section className="lrQuiz" aria-label={open.title}>
        <div className="lrQuizHead">
          <button type="button" className="lrRowAction" aria-label="Back" title="Back" onClick={() => setTaking(null)}><ChevronLeftIcon size={18} /></button>
          <h4 className="lrQuizTitle">{open.title}</h4>
        </div>
        <LearningAbout text={open.description} />
        <LearningCheck key={open.id} content={content} course={course} progress={progress} assessment={open} kind={kind} />
      </section>
    )
  }
  return (
    <ul className="lrList" aria-label={label}>
      {items.map(item => {
        const bank = bankQuestions(content, item.id, item.text).length
        const nextTry = nextTryAt(course, progress, item.id)
        const draws = item.draw > 0 && item.draw < bank ? `Draws ${item.draw} of ${bank}` : ''
        const detail = [`Pass mark ${item.passMark}%`, draws, resultText(assessmentResult(progress, item.id)), nextTry ? `The next try opens ${whenText(nextTry)}` : ''].filter(Boolean).join(' · ')
        return (
          <li key={item.id} className="lrRow">
            <span className="lrRowText lrRowText--static lrRowText--grow">
              <span className="lrRowTitle">{item.title}</span>
              <RowDetail about={item.description} detail={detail} />
            </span>
            <button
              type="button" className="lrRowAction" aria-label={`Take ${item.title}`} title={nextTry ? `The next try opens ${whenText(nextTry)}` : `Take ${item.title}`}
              disabled={!!nextTry} onClick={() => setTaking(item.id)}
            ><PlayIcon size={18} /></button>
          </li>
        )
      })}
    </ul>
  )
}

// A lesson's material, formatted from the markup, with Copy as plain text. A link in it opens in the lesson's place, with Back.
export function LearningMaterial({ source, title }: { source: string; title: string }) {
  return (
    <MarkupPlace className="lrMaterial">
      <div className="lrMaterialBar"><CopyPlainText text={source} label={`Copy ${title} as plain text`} /></div>
      <Markup text={source} baseLevel={3} />
    </MarkupPlace>
  )
}
