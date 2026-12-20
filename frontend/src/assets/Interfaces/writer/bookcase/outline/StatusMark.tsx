import type { ChapterStatus } from '../../../../../api/types'
import { STATUS_NAME } from './chapterStatus'

// How far a chapter has come, as a ring that fills: an idea is its outline, outlined a third of it, drafted two thirds, revised the whole with a tick.
const PART: Record<ChapterStatus, string | null> = { idea: null, outlined: 'M12 12V4a8 8 0 0 1 6.93 12Z', drafted: 'M12 12V4a8 8 0 1 1-6.93 12Z', revised: null }
export default function StatusMark({ status, size = 16, label }: { status: ChapterStatus; size?: number; label?: string }) {
  return (
    <svg className="bkStatus" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {label && <title>{label}</title>}
      <circle cx="12" cy="12" r="9" strokeDasharray={status === 'idea' ? '3.5 3.5' : undefined} fill={status === 'revised' ? 'currentColor' : 'none'} />
      {PART[status] && <path d={PART[status]!} fill="currentColor" stroke="none" />}
      {status === 'revised' && <path className="bkStatusTick" d="m7.5 12.5 3 3 6-6.5" />}
    </svg>
  )
}
export const statusLabel = (status: ChapterStatus, byHand: boolean) => `${STATUS_NAME[status]}${byHand ? ', set by you' : ''}`
