import { UNIT_STATUSES, type OutlineNode, type UnitStatus } from '../../../../../api/types'
import { STATUS_NAME } from '../../../../../lib/desk/unitStatus'

// How far a unit has come, as a ring that fills (the bookcase's StatusMark, with the desk's five): empty is the ring's dashes, sketched a third of it,
// drafted two thirds, revised the whole, and done the whole with a tick.
const PART: Record<UnitStatus, string | null> = { empty: null, sketched: 'M12 12V4a8 8 0 0 1 6.93 12Z', drafted: 'M12 12V4a8 8 0 1 1-6.93 12Z', revised: null, done: null }
const whole = (status: UnitStatus) => status === 'revised' || status === 'done'

export default function UnitStatusMark({ status, size = 16, label }: { status: UnitStatus; size?: number; label?: string }) {
  return (
    <svg className="bkStatus" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {label && <title>{label}</title>}
      <circle cx="12" cy="12" r="9" strokeDasharray={status === 'empty' ? '3.5 3.5' : undefined} fill={whole(status) ? 'currentColor' : 'none'} />
      {PART[status] && <path d={PART[status]!} fill="currentColor" stroke="none" />}
      {status === 'done' && <path className="bkStatusTick" d="m7.5 12.5 3 3 6-6.5" />}
    </svg>
  )
}
export const unitStatusLabel = (status: UnitStatus, byHand: boolean) => `${STATUS_NAME[status]}${byHand ? ', set by you' : ''}`

// The status in a node's editor: read from the work until the writer says one, which then holds until it is cleared. Done is only ever said.
export function UnitStatusField({ node, status, byHand, onSet }: { node: OutlineNode; status: UnitStatus; byHand: boolean; onSet: (status: UnitStatus | null) => void }) {
  return (
    <div className="bkField"><span>Status</span>
      <div className="bkSeg bkSeg--wrap" role="group" aria-label="Status">
        {UNIT_STATUSES.map(s => <button key={s} type="button" aria-pressed={s === status} onClick={() => onSet(s)}><UnitStatusMark status={s} size={14} />{STATUS_NAME[s]}</button>)}
      </div>
      <div className="bkRow">
        <span className="bkSoft bkGrow">{byHand ? 'Set by you.' : `Read from the ${node.kind === 'chapter' ? 'chapter' : 'work'}. Choose one to say it yourself.`}</span>
        {byHand && <button type="button" className="bkBtn" onClick={() => onSet(null)}>Read it from the work</button>}
      </div>
    </div>
  )
}
