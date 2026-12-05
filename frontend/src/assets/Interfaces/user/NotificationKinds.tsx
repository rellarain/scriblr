import { useEffect } from 'react'
import { KIND_SETTING, NOTICE_KINDS, loadNotifications, setNoticeKinds, useNotifications } from '../../../notifications/notificationStore'
import './notifications.scss'

// Settings › Dashboard (UUI U4): which kinds of notification you get. A kind turned off is not shown and does not count on the header card.
export default function NotificationKinds() {
  const { view, status } = useNotifications()
  useEffect(() => { if (status === 'idle') void loadNotifications() }, [status])
  if (!view) return null
  return (
    <fieldset className="uNoteKinds">
      <legend className="fbLabel">Notifications</legend>
      {NOTICE_KINDS.map(k => (
        <label key={k} className="uNoteKind">
          <input type="checkbox" checked={view.kinds[k]} onChange={e => void setNoticeKinds({ ...view.kinds, [k]: e.target.checked })} />
          {KIND_SETTING[k]}
        </label>
      ))}
    </fieldset>
  )
}
