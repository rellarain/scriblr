import { useEffect, useState } from 'react'
import type { AccountView, AuthorLink } from '../../../api/types'
import { loadAccount, setAccountProfile, useAccount } from '../../../account/accountStore'
import { CloseIcon, PlusIcon, SaveIcon } from '../../icons'
import { AccountPicture } from './ProfileConsole'
import '../../../feedback/feedback.scss'
import './profile.scss'

// UUI Account › Author profile (U2): the pen name, the bio and the links readers and exports know you by. It shows on the header card (the pen
// name, else the name), to helpers in a chat with you (HUI's Chat › User) and on an export's About the author page, placed (end, front or none)
// in the export form each time.

const LINKS_MAX = 10
const same = (a: AuthorLink[], b: AuthorLink[]) => a.length === b.length && a.every((l, i) => l.name === b[i].name && l.url === b[i].url)

function AuthorForm({ account }: { account: AccountView }) {
  const [penName, setPenName] = useState(account.penName)
  const [bio, setBio] = useState(account.bio)
  const [links, setLinks] = useState<AuthorLink[]>(account.links)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const changed = penName !== account.penName || bio !== account.bio || !same(links, account.links)
  const setLink = (i: number, patch: Partial<AuthorLink>) => { setLinks(ls => ls.map((l, j) => (j === i ? { ...l, ...patch } : l))); setDone(null) }

  async function save() {
    setDone(null)
    const why = await setAccountProfile({ name: account.name, email: account.email, penName, bio, links })
    setError(why)
    if (!why) setDone('Saved.')
  }

  const shown = penName.trim() || account.name
  return (
    <form className="uProfile fbScope" aria-label="Author profile" onSubmit={e => { e.preventDefault(); void save() }}>
      <label className="uProfileField">
        <span>Pen name</span>
        <input className="fbField" value={penName} maxLength={80} placeholder="None: your name is used" onChange={e => { setPenName(e.target.value); setDone(null) }} />
      </label>
      <label className="uProfileField">
        <span>Bio</span>
        <textarea className="fbField" rows={4} value={bio} maxLength={2000} onChange={e => { setBio(e.target.value); setDone(null) }} />
      </label>
      <div className="uProfileField" role="group" aria-label="Links">
        <span>Links</span>
        {links.length > 0 && (
          <ul className="uProfileList">
            {links.map((link, i) => (
              <li key={i} className="uProfileLink">
                <input className="fbField uProfileLinkName" aria-label={`Link ${i + 1}: its name`} placeholder="Website" value={link.name} maxLength={40} onChange={e => setLink(i, { name: e.target.value })} />
                <input className="fbField" aria-label={`Link ${i + 1}: its address`} placeholder="example.com" value={link.url} maxLength={300} onChange={e => setLink(i, { url: e.target.value })} />
                <button type="button" className="fbIconBtn" aria-label={`Remove link ${i + 1}`} title="Remove the link" onClick={() => { setLinks(ls => ls.filter((_, j) => j !== i)); setDone(null) }}>
                  <CloseIcon size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="uProfileButtons">
          <button type="button" className="fbIconBtn" disabled={links.length >= LINKS_MAX} onClick={() => setLinks(ls => [...ls, { name: '', url: '' }])}><PlusIcon size={14} /> Add a link</button>
        </div>
      </div>
      <div className="uProfileButtons">
        <button type="submit" className="fbIconBtn fbIconBtn--primary" disabled={!changed}><SaveIcon size={14} /> Save</button>
        {error && <p className="fbError" role="alert">{error}</p>}
        {done && <p className="uProfileDone" role="status">{done}</p>}
      </div>

      <section className="uProfileSec" aria-label="Where it shows">
        <h3 className="fbLabel">Where it shows</h3>
        <div className="uProfileShows">
          <div className="uProfileSink uProfileShow">
            <b>The header card</b>
            <span className="uProfileRow"><AccountPicture account={{ ...account, displayName: shown }} size="small" /><b>{shown}</b></span>
            <span className="fbMuted">The pen name, else your name.</span>
          </div>
          <div className="uProfileSink uProfileShow">
            <b>Helper · Chat › User</b>
            <span>{shown}{penName.trim() && penName.trim() !== account.name ? ` (${account.name})` : ''}</span>
            <span className="fbMuted">Helpers see the profile beside a chat with you.</span>
          </div>
          <div className="uProfileSink uProfileShow">
            <b>Exports</b>
            <span className="uProfileAbout">{bio.trim() ? `About the author: ${bio.trim().slice(0, 80)}${bio.trim().length > 80 ? '…' : ''}` : 'About the author: your name and links.'}</span>
            <span className="fbMuted">A page the export form places: at the end, in the front matter or none.</span>
          </div>
        </div>
      </section>
    </form>
  )
}

export default function AuthorProfile() {
  const { account, status, error } = useAccount()
  useEffect(() => { void loadAccount() }, [])
  if (!account) {
    return status === 'error'
      ? <p className="fbError" role="alert">{error} <button type="button" className="fbIconBtn" onClick={() => void loadAccount(true)}>Retry</button></p>
      : <p role="status">Loading your account…</p>
  }
  return <AuthorForm account={account} />
}
