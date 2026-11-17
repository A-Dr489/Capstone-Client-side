import { useNavigate } from 'react-router-dom'
import apiCall from '../../../utils/apiCall'
import { formatWhen } from '../../../utils/format'
import safeLink from '../../../utils/safeLink'
import { NOTIFICATIONS_READ } from '../../../utils/socket'
import Icon from './Icon'
import './NotificationList.css'

// The icon and its colour for each notification type (PLAN.md, Phase 3.D). The colours are the
// badges' (App.css): green = good news, red = something fell through, amber = needs attention,
// blue = information, grey = nothing to do.
const ICONS = {
  booking_requested: ['clock', 'amber'], // the owner should answer
  booking_instant: ['check', 'green'],
  booking_accepted: ['check', 'green'],
  booking_completed: ['check', 'green'],
  booking_declined: ['close', 'red'],
  booking_cancelled: ['close', 'red'],
  booking_expired: ['clock', 'grey'],
  booking_reminder: ['bell', 'blue'],
  deposit_kept: ['alert', 'amber'],
  booking_timed_out: ['alert', 'amber'],
  booking_missed: ['alert', 'red'],
  review_request: ['star', 'amber'], // Sprint 4: "Rate your booking"
  dispute_opened: ['flag', 'amber'], // Phase 4.B: the other side reported a problem; reply within 48 h
  dispute_replied: ['message', 'blue'],
  dispute_resolved: ['check', 'blue'],
  strike_warning: ['alert', 'amber'], // Phase 4.C: "This is your 2nd strike…"
  booking_blocked: ['alert', 'red'], // 4th strike or a suspension: "You can't book until…"
  strikes_changed: ['alert', 'amber'], // an admin changed the count: "An admin changed your strikes from 2 to 3: …"
  space_paused: ['clock', 'grey'], // our team paused your space
  space_removed: ['close', 'red'], // our team removed your space
}

// A list of notifications, used by the bell's drop-down and the notifications page.
//   <NotificationList items={items} onRead={(id) => …} onOpen={() => closeMenu()} />
// Unread ones are highlighted. Clicking one marks it read (POST /notifications/:id/read), tells the
// bell to count again, and opens its link. `onRead` lets the parent mark it read in its own list.
export default function NotificationList({ items, onRead, onOpen }) {
  const navigate = useNavigate()

  function open(notification) {
    if (!notification.readAt) {
      onRead(notification.id)
      apiCall('post', `/notifications/${notification.id}/read`)
        .then(() => window.dispatchEvent(new Event(NOTIFICATIONS_READ)))
        .catch(() => {}) // it stays unread on the server; the next visit shows it again
    }
    if (onOpen) onOpen()
    const to = safeLink(notification.link) // only RoomBnB's own pages
    if (to) navigate(to)
  }

  return (
    <ul className="notification-list">
      {items.map((n) => {
        const [icon, tone] = ICONS[n.type] || ['bell', 'blue']
        return (
          <li key={n.id}>
            <button type="button" className={n.readAt ? 'notification' : 'notification notification-unread'} onClick={() => open(n)}>
              <span className={`notification-icon notification-icon-${tone}`} aria-hidden="true">
                <Icon name={icon} size={18} />
              </span>
              <span className="notification-text">
                <strong>{n.title}</strong>
                <span>{n.body}</span>
                <span className="hint">{formatWhen(n.createdAt)}</span>
              </span>
              {!n.readAt && <span className="notification-dot" aria-label="Unread" />}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
