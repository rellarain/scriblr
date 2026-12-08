import { useAccount } from '../../account/accountStore'
import { markNotice, useNotifications, type Notice } from '../../notifications/notificationStore'
import MiniCard from './MiniCard'

// What a notice opens: its page, the way UUI's Notifications opens it (marking it read).
function openNotice(n: Notice) {
  if (!n.read) void markNotice(n.id, { read: true })
  window.dispatchEvent(new CustomEvent('scriblr:open-notice', { detail: n.open }))
}

// The Welcome (VUI) minimized (the shell round, SH2; its tile's body, SR6): a welcome to the account, and the news, its latest notices not dismissed (UUI U4), each
// opening what it is about. The Welcome itself (the services, registration and login) is the VUI round's.
function WelcomeMini() {
  const { account } = useAccount()
  const notices = (useNotifications().view?.items ?? []).filter(n => !n.dismissed).slice(0, 2)
  const name = account ? account.displayName || account.name : null
  return (
    <MiniCard id="welcome" title="Welcome" summary={name ? `Welcome back, ${name}` : undefined}>
      {notices.length > 0 && (
        <ul className="miniRows" aria-label="News">
          {notices.map(n => (
            <li key={n.id}>
              <button type="button" className={n.read ? 'miniRow' : 'miniRow miniRow--unread'} onClick={() => openNotice(n)}>
                <span className="miniRowText"><b>{n.text}</b><small>{n.open.label}</small></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </MiniCard>
  )
}

export default WelcomeMini
