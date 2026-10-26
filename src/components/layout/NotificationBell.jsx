import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import apiCall from '../../utils/apiCall'
import { NOTIFICATIONS_READ, onSocket } from '../../utils/socket'
import Icon from '../ui/display/Icon'
import NotificationList from '../ui/display/NotificationList'
import Spinner from '../ui/display/Spinner'
import './NotificationBell.css'

// FR-19: the bell in the navbar (logged-in users). A red count of unread notifications, and a
// drop-down with the latest 10, "Mark all as read" and a link to the full page.
//   <NotificationBell userId={user.id} onNavigate={closeMenus} />
// New notifications arrive live ('notification:new' on the socket): the count goes up at once and
// the drop-down shows them. Chat messages don't ring the bell (they have their own badge).
export default function NotificationBell({ userId, onNavigate }) {
  const [count, setCount] = useState(0)
  const [open, setOpen] = useState(false)
  const [latest, setLatest] = useState({ loaded: false, items: [], error: '' })

  useEffect(() => {
    const recount = () =>
      apiCall('get', '/notifications/unread-count')
        .then((data) => setCount(data.count))
        .catch(() => {}) // the count is a hint; the notifications page shows the real state
    recount()
    const stopListening = onSocket('notification:new', ({ notification }) => {
      setCount((n) => n + 1)
      setLatest((current) => (current.loaded ? { ...current, items: [notification, ...current.items].slice(0, 10) } : current))
    })
    window.addEventListener(NOTIFICATIONS_READ, recount)
    return () => {
      stopListening()
      window.removeEventListener(NOTIFICATIONS_READ, recount)
    }
  }, [userId])

  // Opening the drop-down loads the latest 10 again, so it is never out of date.
  function toggle() {
    if (!open) {
      apiCall('get', '/notifications', null, { page: 1, limit: 10 })
        .then((data) => setLatest({ loaded: true, items: data.items, error: '' }))
        .catch((err) => setLatest({ loaded: true, items: [], error: err.message }))
    }
    setOpen(!open)
  }

  async function readAll() {
    try {
      await apiCall('post', '/notifications/read-all')
      const now = new Date().toISOString()
      setLatest({ ...latest, items: latest.items.map((n) => ({ ...n, readAt: n.readAt || now })) })
      setCount(0)
      window.dispatchEvent(new Event(NOTIFICATIONS_READ))
    } catch (err) {
      setLatest({ ...latest, error: err.message })
    }
  }

  function close() {
    setOpen(false)
    onNavigate()
  }

  return (
    <div className="bell">
      <button
        type="button"
        className="icon-button"
        aria-label={count > 0 ? `Notifications, ${count} unread` : 'Notifications'}
        aria-expanded={open}
        onClick={toggle}
      >
        <Icon name="bell" size={22} />
        {count > 0 && <span className="navbar-badge" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
        <span className="navbar-phone-label">Notifications</span>
      </button>

      {open && (
        <div className="bell-menu" role="region" aria-label="Latest notifications">
          <div className="bell-head">
            <strong>Notifications</strong>
            {count > 0 && (
              <button type="button" className="bell-read-all" onClick={readAll}>Mark all as read</button>
            )}
          </div>
          {!latest.loaded && <Spinner />}
          {latest.error && <p className="field-error bell-message">{latest.error}</p>}
          {latest.loaded && !latest.error && latest.items.length === 0 && <p className="hint bell-message">No notifications yet.</p>}
          <div className="bell-list">
            <NotificationList
              items={latest.items}
              onRead={(id) => setLatest((current) => ({ ...current, items: current.items.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)) }))}
              onOpen={close}
            />
          </div>
          <Link to="/notifications" className="bell-all" onClick={close}>See all notifications</Link>
        </div>
      )}
    </div>
  )
}
