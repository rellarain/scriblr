import { useEffect, useRef, useState } from 'react'
import type { AccountRole, AccountView } from '../../../api/types'
import {
  addAccountPasskey, loadAccount, removeAccountPasskey, setAccountPassword, setAccountPicture, setAccountProfile, useAccount,
} from '../../../account/accountStore'
import { passkeyBlocker } from '../../../account/passkey'
import { pictureFromFile } from '../../../account/picture'
import { initialsOf } from '../../../lib/initials'
import { CloseIcon, ImageIcon, LockIcon, PlusIcon, SaveIcon, TrashIcon } from '../../icons'
import '../../../feedback/feedback.scss'
import './profile.scss'

// UUI Account › Profile (U2): the picture, the name and email, the sign-in (a password and passkeys, which Login will use) and, read-only, the
// plan and the roles (roles are given in the Office). The author profile (pen name, bio, links) is the tile beside it (AuthorProfile.tsx).

const ROLE_LABEL: Record<AccountRole, string> = { writer: 'Writer', reader: 'Reader', helper: 'Helper', admin: 'Admin' }

export const shortDate = (iso: string): string => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

// The account's picture, or its initials on a recess.
export function AccountPicture({ account, size }: { account: Pick<AccountView, 'picture' | 'displayName' | 'name'>; size: 'big' | 'small' }) {
  return (
    <span className={`uProfilePic uProfilePic--${size}`} aria-hidden="true">
      {account.picture ? <img src={account.picture} alt="" /> : initialsOf(account.displayName || account.name)}
    </span>
  )
}

// A line of the form's outcome: what went wrong (an alert) or that it was saved (a status).
function Outcome({ error, done }: { error: string | null; done: string | null }) {
  if (error) return <p className="fbError" role="alert">{error}</p>
  if (done) return <p className="uProfileDone" role="status">{done}</p>
  return null
}

function PictureRow({ account }: { account: AccountView }) {
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function choose(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      setError(await setAccountPicture(await pictureFromFile(file)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That picture could not be used.')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }
  return (
    <div className="uProfileRow">
      <AccountPicture account={account} size="big" />
      <div className="uProfileCol">
        <h3 className="fbLabel">Picture</h3>
        <div className="uProfileButtons">
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label="The picture file" onChange={e => void choose(e.target.files?.[0])} />
          <button type="button" className="fbIconBtn" disabled={busy} onClick={() => input.current?.click()}><ImageIcon size={14} /> {busy ? 'Reading…' : 'Choose a picture'}</button>
          {account.picture && <button type="button" className="fbIconBtn" onClick={() => void setAccountPicture(null).then(setError)}><TrashIcon size={14} /> Remove</button>}
        </div>
        <p className="fbMuted">Shown on the header card and to helpers in a chat with you. Without one, your initials.</p>
        <Outcome error={error} done={null} />
      </div>
    </div>
  )
}

function NameAndEmail({ account }: { account: AccountView }) {
  const [name, setName] = useState(account.name)
  const [email, setEmail] = useState(account.email)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const changed = name !== account.name || email !== account.email
  async function save() {
    setDone(null)
    const why = await setAccountProfile({ name, email, penName: account.penName, bio: account.bio, links: account.links })
    setError(why)
    if (!why) setDone('Saved.')
  }
  return (
    <form className="uProfileSec" aria-label="Account" onSubmit={e => { e.preventDefault(); void save() }}>
      <h3 className="fbLabel">Account</h3>
      <div className="uProfileKv">
        <label htmlFor="uProfileName">Name</label>
        <input id="uProfileName" className="fbField" value={name} maxLength={80} onChange={e => { setName(e.target.value); setDone(null) }} />
        <label htmlFor="uProfileEmail">Email</label>
        <input id="uProfileEmail" className="fbField" type="email" value={email} maxLength={200} onChange={e => { setEmail(e.target.value); setDone(null) }} />
      </div>
      <div className="uProfileButtons">
        <button type="submit" className="fbIconBtn fbIconBtn--primary" disabled={!changed || !name.trim()}><SaveIcon size={14} /> Save</button>
      </div>
      <Outcome error={error} done={done} />
    </form>
  )
}

function Password({ account }: { account: AccountView }) {
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const mismatch = again !== '' && again !== next
  async function save() {
    const why = await setAccountPassword(account.hasPassword ? current : null, next)
    setError(why)
    if (!why) {
      setOpen(false)
      setCurrent('')
      setNext('')
      setAgain('')
      setDone(account.hasPassword ? 'The password is changed.' : 'The password is set.')
    }
  }
  return (
    <div className="uProfileCol">
      <div className="uProfileSink">
        <span className="uProfileWhat">
          <LockIcon size={14} /> <b>Password</b>
          {account.passwordChangedAt ? ` · changed ${shortDate(account.passwordChangedAt)}` : ' · none yet'}
        </span>
        <button type="button" className="fbIconBtn" aria-expanded={open} onClick={() => { setOpen(!open); setError(null); setDone(null) }}>
          {account.hasPassword ? 'Change password' : 'Set a password'}
        </button>
      </div>
      {open && (
        <form className="uProfileKv" aria-label={account.hasPassword ? 'Change the password' : 'Set a password'} onSubmit={e => { e.preventDefault(); void save() }}>
          {account.hasPassword && (
            <>
              <label htmlFor="uPwCurrent">Current</label>
              <input id="uPwCurrent" className="fbField" type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} />
            </>
          )}
          <label htmlFor="uPwNew">New</label>
          <input id="uPwNew" className="fbField" type="password" autoComplete="new-password" minLength={8} maxLength={200} value={next} onChange={e => setNext(e.target.value)} />
          <label htmlFor="uPwAgain">Again</label>
          <input id="uPwAgain" className="fbField" type="password" autoComplete="new-password" value={again} aria-invalid={mismatch} onChange={e => setAgain(e.target.value)} />
          <span />
          <div className="uProfileButtons">
            <button type="submit" className="fbIconBtn fbIconBtn--primary" disabled={next.length < 8 || next !== again || (account.hasPassword && !current)}>
              <SaveIcon size={14} /> Save the password
            </button>
            <span className="fbMuted">{mismatch ? 'The two don’t match.' : 'At least 8 characters.'}</span>
          </div>
        </form>
      )}
      <Outcome error={error} done={done} />
    </div>
  )
}

function Passkeys({ account }: { account: AccountView }) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('This computer')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const blocked = passkeyBlocker()
  async function add() {
    setBusy(true)
    const why = await addAccountPasskey(name)
    setBusy(false)
    setError(why)
    if (!why) setAdding(false)
  }
  return (
    <div className="uProfileCol">
      {account.passkeys.length > 0 && (
        <ul className="uProfileList" aria-label="Passkeys">
          {account.passkeys.map(key => (
            <li key={key.id} className="uProfileSink">
              <span className="uProfileWhat"><LockIcon size={14} /> <b>Passkey</b> · {key.name} · added {shortDate(key.addedAt)}</span>
              <button type="button" className="fbIconBtn" aria-label={`Remove the passkey ${key.name}`} title="Remove this passkey" onClick={() => void removeAccountPasskey(key.id).then(setError)}>
                <TrashIcon size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <form className="uProfileButtons" aria-label="Add a passkey" onSubmit={e => { e.preventDefault(); void add() }}>
          <input className="fbField" aria-label="The passkey's name" value={name} maxLength={80} onChange={e => setName(e.target.value)} />
          <button type="submit" className="fbIconBtn fbIconBtn--primary" disabled={busy || !name.trim()}><PlusIcon size={14} /> {busy ? 'Waiting for the device…' : 'Make it'}</button>
          <button type="button" className="fbIconBtn" aria-label="Cancel" title="Cancel" onClick={() => setAdding(false)}><CloseIcon size={14} /></button>
        </form>
      ) : (
        <div className="uProfileButtons">
          <button type="button" className="fbIconBtn" disabled={blocked !== null} title={blocked ?? undefined} onClick={() => { setAdding(true); setError(null) }}>
            <PlusIcon size={14} /> Add a passkey
          </button>
          <span className="fbMuted">{blocked ?? 'Windows Hello, a phone or a security key. Login (VUI) signs in with either.'}</span>
        </div>
      )}
      <Outcome error={error} done={null} />
    </div>
  )
}

export default function ProfileConsole() {
  const { account, status, error } = useAccount()
  useEffect(() => { void loadAccount() }, [])
  if (!account) {
    return status === 'error'
      ? <p className="fbError" role="alert">{error} <button type="button" className="fbIconBtn" onClick={() => void loadAccount(true)}>Retry</button></p>
      : <p role="status">Loading your account…</p>
  }
  return (
    <div className="uProfile fbScope">
      <PictureRow account={account} />
      <NameAndEmail account={account} />
      <section className="uProfileSec" aria-label="Sign-in">
        <h3 className="fbLabel">Sign-in</h3>
        <Password account={account} />
        <Passkeys account={account} />
      </section>
      <section className="uProfileSec" aria-label="Plan and roles">
        <h3 className="fbLabel">Plan and roles</h3>
        <div className="uProfileKv">
          <span>Plan</span>
          <span>{account.planName}</span>
          <span>Roles</span>
          <span className="uProfileChips">
            {account.roles.map(role => <span key={role} className="uProfileChip">{ROLE_LABEL[role]}</span>)}
            {account.roles.length === 0 && <span className="fbMuted">None</span>}
          </span>
        </div>
        <p className="fbMuted">The plan is changed in Account › Subscription; roles are given in the Office.</p>
      </section>
    </div>
  )
}
