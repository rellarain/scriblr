import { useEffect, useState } from 'react'
import { MyFeedbackList } from '../../../feedback/MyFeedback'
import { loadMine, useMine } from '../../../feedback/mineStore'
import {
  KIND_LABEL, NOTICE_KINDS, loadNotifications, markAllRead, markNotice, useNotifications, type Notice,
} from '../../../notifications/notificationStore'
import type { NoticeKind } from '../../../notifications/notices'
import { CheckIcon, CloseIcon, ForwardIcon } from '../../icons'
import '../../../feedback/feedback.scss'
import './profile.scss'
import './notifications.scss'

// User > Dashboard > Notifications (UUI U4): the notices of the kinds that are on (feedback replies, schedule reminders, requests and answers,
// goals and streaks), newest first; an unread one is bold with a dot, and counts on the header card. A row opens what it is about (marking it
// read), is marked read or unread, or is dismissed for good; chips show one kind, and Mark all read clears what is shown. Under them, your
// feedback: the questions staff asked about it (answer them here), then everything you sent with where it stands now.

// When a notice came: the time today, the weekday this week, else the date.
export function noticeWhen(iso: string, now: Date = new Date()): string {
  const at = new Date(iso)
  const days = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime()) / 86_400_000)
  if (days <= 0) return at.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  if (days < 7) return at.toLocaleDateString(undefined, { weekday: 'long' })
  return at.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

// Open what a notice is about: a feedback message here (scrolled to), any other page through the shell (App.tsx listens).
function openNotice(n: Notice) {
  if (!n.read) void markNotice(n.id, { read: true })
  if (n.open.page === 'user') {
    const id = n.open.target.startsWith('feedback:') ? `fb-mine-${n.open.target.slice('feedback:'.length)}` : ''
    const el = id ? document.getElementById(id) : null
    el?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
    el?.focus?.()
    return
  }
  window.dispatchEvent(new CustomEvent('scriblr:open-notice', { detail: n.open }))
}

function NoticeRow({ n }: { n: Notice }) {
  return (
    <li className={`uNote${n.read ? '' : ' uNote--unread'}`}>
      <span className="uNoteDot" aria-hidden="true" />
      <div className="uNoteBody">
        <span className="fbMuted">{KIND_LABEL[n.kind]} · {noticeWhen(n.at)}{n.read ? '' : <span className="uNoteSr"> · unread</span>}</span>
        <span className="uNoteText">{n.text}</span>
      </div>
      <button type="button" className="fbIconBtn" aria-label={n.open.label} title={n.open.label} onClick={() => openNotice(n)}><ForwardIcon size={14} /></button>
      <button type="button" className="fbIconBtn" aria-label={n.read ? 'Mark unread' : 'Mark read'} title={n.read ? 'Mark unread' : 'Mark read'} aria-pressed={n.read} onClick={() => void markNotice(n.id, { read: !n.read })}>
        <CheckIcon size={14} />
      </button>
      <button type="button" className="fbIconBtn" aria-label="Dismiss" title="Dismiss for good" onClick={() => void markNotice(n.id, { dismissed: true })}><CloseIcon size={14} /></button>
    </li>
  )
}

function Notices() {
  const { view, status, error } = useNotifications()
  const [only, setOnly] = useState<NoticeKind | null>(null)
  useEffect(() => { if (status === 'idle') void loadNotifications() }, [status])
  const kinds = NOTICE_KINDS.filter(k => view?.kinds[k] ?? true)
  const shown = (view?.items ?? []).filter(n => only === null || n.kind === only)
  const unreadShown = shown.some(n => !n.read)
  return (
    <section className="uNotes" aria-label="Notifications">
      <div className="uNotesBar">
        <div className="uProfileChips" role="group" aria-label="Show">
          <button type="button" className="uNoteChip" aria-pressed={only === null} onClick={() => setOnly(null)}>All</button>
          {kinds.map(k => <button key={k} type="button" className="uNoteChip" aria-pressed={only === k} onClick={() => setOnly(only === k ? null : k)}>{KIND_LABEL[k]}</button>)}
        </div>
        <button type="button" className="fbIconBtn" disabled={!unreadShown} onClick={() => void markAllRead(only)}><CheckIcon size={14} /> Mark all read</button>
      </div>
      {error && <p className="fbError" role="alert">{error} <button type="button" className="fbIconBtn" onClick={() => void loadNotifications()}>Retry</button></p>}
      {shown.length > 0
        ? <ul className="uNotesList" aria-label="Notices">{shown.map(n => <NoticeRow key={n.id} n={n} />)}</ul>
        : <p className="fbMuted">{status === 'idle' || status === 'loading' ? 'Loading…' : only ? `No ${KIND_LABEL[only].toLowerCase()} notices.` : 'Nothing new.'}</p>}
    </section>
  )
}

export default function UserNotifications() {
  const { view, status, error } = useMine()
  const asking = view.messages.filter(m => m.questions.some(q => !q.answer))
  const rest = view.messages.filter(m => !asking.includes(m))
  return (
    <div className="fbPage fbScope">
      <Notices />
      {status === 'error' && (
        <p className="fbError" role="alert">{error} <button type="button" className="fbIconBtn" onClick={() => void loadMine()}>Retry</button></p>
      )}
      {asking.length > 0 && (
        <section className="fbList" aria-label="Questions for you">
          <h3 className="fbLabel">Questions for you ({asking.length})</h3>
          <MyFeedbackList messages={asking} empty="" />
        </section>
      )}
      <section className="fbList" aria-label="Your feedback">
        <h3 className="fbLabel">Your feedback</h3>
        <MyFeedbackList messages={rest} empty={status === 'loading' || status === 'idle' ? 'Loading…' : 'Nothing sent yet.'} />
      </section>
    </div>
  )
}
