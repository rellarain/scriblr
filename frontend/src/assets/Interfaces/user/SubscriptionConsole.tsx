import { useEffect, useState } from 'react'
import type { AccountPlan, AccountView, PlanKind } from '../../../api/types'
import { loadAccount, setAccountPlan, useAccount } from '../../../account/accountStore'
import { loadReader, useReader } from '../reader/readerStore'
import {
  A_STEP, MAX_STEP, PLAN_KINDS, PLAN_LABEL, busiest, headerChanges, limitsOf, opensReader, opensWriter, overLimits, planName, samePlan, stepName,
} from '../../../lib/plans'
import '../../../feedback/feedback.scss'
import './profile.scss'
import './subscription.scss'

// UUI Account › Subscription (U3): the four plans, the Writer step and the Reader step to pick, what is used, and the change. Plans are chosen
// here and not charged in this version. A plan that holds less than is kept is not offered (and the backend refuses it): clear some first, or
// choose a bigger step.

const OPENS: Record<PlanKind, string[]> = {
  free: ['User', 'Visitor', 'Helper and Admin (your roles)', 'User training'],
  reader: ['Reader', 'Reader courses'],
  writer: ['Writer', 'Writer courses'],
  both: ['Writer', 'Reader', 'All courses'],
}
const NOTE: Record<PlanKind, string> = {
  free: 'No Writer and no Reader: they are hidden from the header.',
  reader: `Borrowing credits each month; each step adds ${A_STEP.credits}.`,
  writer: `Project shelves; each step adds ${A_STEP.shelves} and raises worldbuilding.`,
  both: 'A Writer step and a Reader step, picked apart.',
}

function PlanCard({ kind, mine, picked, onPick }: { kind: PlanKind; mine: AccountPlan; picked: boolean; onPick: () => void }) {
  const isMine = mine.kind === kind
  return (
    <button
      type="button" role="radio" aria-checked={picked} aria-label={`${PLAN_LABEL[kind]}${isMine ? ' (your plan)' : ''}`} aria-describedby={`uSubNote-${kind}`}
      className={`uSubPlan${isMine ? ' uSubPlan--mine' : ''}`} onClick={onPick}
    >
      <span className="uSubPlanHead"><b>{PLAN_LABEL[kind]}</b>{isMine && <span className="uSubMine">Your plan</span>}</span>
      <span className="uProfileChips">{OPENS[kind].map(o => <span key={o} className="uProfileChip">{o}</span>)}</span>
      <span id={`uSubNote-${kind}`} className="fbMuted">{NOTE[kind]}{isMine && kind === 'both' ? ` Now: ${planName(mine).replace('Both: ', '')}.` : ''}</span>
    </button>
  )
}

// A step table: the steps to pick from (one is yours, one chosen), with what each gives; more rows on asking.
function StepTable({ side, mine, picked, onPick }: { side: 'writer' | 'reader'; mine: number | null; picked: number; onPick: (step: number) => void }) {
  const [shown, setShown] = useState(() => Math.min(MAX_STEP + 1, Math.max(4, (mine ?? 0) + 2, picked + 2)))
  const rows = Math.min(MAX_STEP + 1, Math.max(shown, picked + 2))
  const base = side === 'writer' ? 'Writer' : 'Reader'
  const heads = side === 'writer' ? ['Shelves', 'Maps', 'Characters', 'Items'] : ['Credits a month', 'Kept up to']
  const cells = (step: number) => side === 'writer'
    ? [A_STEP.shelves, A_STEP.maps, A_STEP.characters, A_STEP.items].map(n => n * (step + 1))
    : [A_STEP.credits * (step + 1), A_STEP.credits * A_STEP.monthsKept * (step + 1)]
  return (
    <div className="uSubSteps" role="radiogroup" aria-label={`${base} step`}>
      <div className="uSubStepsHead">
        <h3 className="fbLabel">{base} step</h3>
        <span className="fbMuted">{side === 'writer' ? 'Shelves are projects; worldbuilding is per project.' : `Unused credits roll over, up to ${A_STEP.monthsKept} months’ worth.`}</span>
      </div>
      <table className="uSubTable">
        <thead><tr><th scope="col">Step</th>{heads.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>
          {Array.from({ length: rows }, (_, step) => (
            <tr key={step} className={`${step === mine ? 'uSubRow--mine' : ''}${step === picked ? ' uSubRow--picked' : ''}`}>
              <td>
                <button type="button" role="radio" aria-checked={step === picked} className="uSubStep" onClick={() => onPick(step)}>
                  {stepName(base, step)}{step === mine ? ' (yours)' : ''}{step === picked && step !== mine ? ' (chosen)' : ''}
                </button>
              </td>
              {cells(step).map((n, i) => <td key={i}>{n}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="uProfileButtons">
        <span className="fbMuted">…and so on: every step adds {side === 'writer' ? `${A_STEP.shelves} shelves, ${A_STEP.maps} maps, ${A_STEP.characters} characters and ${A_STEP.items} items a project` : `${A_STEP.credits} a month`}.</span>
        {rows <= MAX_STEP && <button type="button" className="fbIconBtn" onClick={() => setShown(rows + 4)}>More steps</button>}
      </div>
    </div>
  )
}

function Meter({ label, n, of }: { label: string; n: number; of: number }) {
  const pct = of > 0 ? Math.min(100, (n / of) * 100) : n > 0 ? 100 : 0
  return (
    <>
      <span>{label}</span>
      <span className={`uSubBar${n > of ? ' uSubBar--over' : ''}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={of} aria-valuenow={n}><i style={{ width: `${pct}%` }} /></span>
      <span className="uSubOf">{n} of {of}</span>
    </>
  )
}

function WhatYouUse({ account }: { account: AccountView }) {
  const { reader } = useReader()
  const { usage, limits } = account
  const rows: Array<{ label: string; n: number; of: number }> = []
  if (opensWriter(account.plan) || usage.projects > 0) rows.push({ label: 'Project shelves', n: usage.projects, of: limits.shelves })
  if (opensWriter(account.plan)) {
    for (const what of ['maps', 'characters', 'items'] as const) {
      const top = busiest(usage, what)
      if (top) rows.push({ label: `${top.title}: ${what}`, n: top.n, of: limits[what] })
    }
  }
  if (opensReader(account.plan) && reader) rows.push({ label: 'Borrowing credits', n: reader.balance, of: limits.creditsKept })
  return (
    <section className="uProfileSink uSubPanel" aria-label="What you use">
      <h3 className="fbLabel">What you use</h3>
      {rows.length ? <div className="uSubUse">{rows.map(r => <Meter key={r.label} {...r} />)}</div> : <p className="fbMuted">Nothing your plan limits.</p>}
      {opensReader(account.plan) && <p className="fbMuted">{limits.creditsPerMonth} credits arrive each month.</p>}
    </section>
  )
}

function ChangeIt({ account, picked, onKeep }: { account: AccountView; picked: AccountPlan; onKeep: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const same = samePlan(account.plan, picked)
  const limits = limitsOf(picked)
  const over = overLimits(account.usage, limits)
  const { opens, hides } = headerChanges(account.plan, picked)
  const holds = [
    ...(opensWriter(picked) ? [`${limits.shelves} shelves, ${limits.maps} maps, ${limits.characters} characters and ${limits.items} items a project`] : []),
    ...(opensReader(picked) ? [`${limits.creditsPerMonth} credits a month`] : []),
  ]
  async function change() {
    setBusy(true)
    setDone(null)
    const why = await setAccountPlan(picked)
    setBusy(false)
    setError(why)
    if (!why) {
      setDone(`Your plan is now ${planName(picked)}.`)
      if (opensReader(picked) || opensReader(account.plan)) void loadReader(true)
    }
  }
  return (
    <section className="uProfileSink uSubPanel" aria-label="Change it">
      <h3 className="fbLabel">Change it</h3>
      <p><b>{planName(picked)}</b>{' · '}{holds.length ? holds.join(', ') : 'No Writer and no Reader'}.</p>
      {!same && (opens.length > 0 || hides.length > 0) && (
        <p className="fbMuted">
          {opens.length > 0 && `The header shows ${opens.join(' and ')}. `}
          {hides.length > 0 && `${hides.join(' and ')} ${hides.length > 1 ? 'are' : 'is'} hidden from the header. `}
          Learning, Helper and Admin don’t change.
        </p>
      )}
      {!same && over.length > 0 && (
        <p className="fbError" role="note">
          {planName(picked)} holds less than you keep ({over.slice(0, 4).join('; ')}{over.length > 4 ? '; …' : ''}). Clear some first, or choose a bigger step.
        </p>
      )}
      <div className="uProfileButtons">
        <button type="button" className="fbIconBtn fbIconBtn--primary" disabled={same || over.length > 0 || busy} onClick={() => void change()}>
          {busy ? 'Changing…' : 'Change to this plan'}
        </button>
        <button type="button" className="fbIconBtn" disabled={same} onClick={() => { onKeep(); setError(null) }}>Keep mine</button>
      </div>
      {error && <p className="fbError" role="alert">{error}</p>}
      {done && <p className="uProfileDone" role="status">{done}</p>}
    </section>
  )
}

function Subscription({ account }: { account: AccountView }) {
  const [picked, setPicked] = useState<AccountPlan>(account.plan)
  const mine = account.plan
  return (
    <div className="uProfile uSub fbScope">
      <p className="fbMuted">No charge in this version: plans are chosen here, and paid for from phase 4.</p>
      <div className="uSubPlans" role="radiogroup" aria-label="Plans">
        {PLAN_KINDS.map(kind => <PlanCard key={kind} kind={kind} mine={mine} picked={picked.kind === kind} onPick={() => setPicked(p => ({ ...p, kind }))} />)}
      </div>
      {(opensWriter(picked) || opensReader(picked)) && (
        <div className="uSubGrid">
          {opensWriter(picked) && (
            <StepTable side="writer" mine={opensWriter(mine) ? mine.writerStep : null} picked={picked.writerStep} onPick={writerStep => setPicked(p => ({ ...p, writerStep }))} />
          )}
          {opensReader(picked) && (
            <StepTable side="reader" mine={opensReader(mine) ? mine.readerStep : null} picked={picked.readerStep} onPick={readerStep => setPicked(p => ({ ...p, readerStep }))} />
          )}
        </div>
      )}
      <div className="uSubGrid">
        <WhatYouUse account={account} />
        <ChangeIt account={account} picked={picked} onKeep={() => setPicked(account.plan)} />
      </div>
      <p className="fbMuted">A step down is refused while you keep more than it holds.</p>
    </div>
  )
}

export default function SubscriptionConsole() {
  const { account, status, error } = useAccount()
  useEffect(() => { void loadAccount() }, [])
  useEffect(() => { if (account && opensReader(account.plan)) void loadReader() }, [account])
  if (!account) {
    return status === 'error'
      ? <p className="fbError" role="alert">{error} <button type="button" className="fbIconBtn" onClick={() => void loadAccount(true)}>Retry</button></p>
      : <p role="status">Loading your account…</p>
  }
  return <Subscription account={account} />
}
