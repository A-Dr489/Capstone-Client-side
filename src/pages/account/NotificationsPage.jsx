import { useEffect, useState } from 'react'
import apiCall from '../../utils/apiCall'
import { NOTIFICATIONS_READ, onSocket } from '../../utils/socket'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import NotificationList from '../../components/ui/display/NotificationList'
import Spinner from '../../components/ui/display/Spinner'

const PAGE_SIZE = 20

// FR-19: all of the user's notifications, newest first, 20 at a time. Clicking one opens it
// (and marks it read); "Mark all as read" clears them all. New ones appear live at the top.
export default function NotificationsPage() {
  const [list, setList] = useState({ loaded: false, items: [], total: 0, page: 1, error: '' })
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState('')

  useEffect(() => {
    apiCall('get', '/notifications', null, { page: 1, limit: PAGE_SIZE })
      .then((data) => setList({ loaded: true, items: data.items, total: data.total, page: 1, error: '' }))
      .catch((err) => setList({ loaded: true, items: [], total: 0, page: 1, error: err.message }))
    return onSocket('notification:new', ({ notification }) => {
      setList((current) => ({ ...current, items: [notification, ...current.items], total: current.total + 1 }))
    })
  }, [])

  async function loadMore() {
    setLoadingMore(true)
    setMoreError('')
    try {
      const data = await apiCall('get', '/notifications', null, { page: list.page + 1, limit: PAGE_SIZE })
      // A live one added at the top shifts the pages by one; don't show it twice.
      const shown = new Set(list.items.map((n) => n.id))
      setList({ ...list, items: [...list.items, ...data.items.filter((n) => !shown.has(n.id))], total: data.total, page: list.page + 1 })
    } catch (err) {
      setMoreError(err.message)
    }
    setLoadingMore(false)
  }

  async function readAll() {
    try {
      await apiCall('post', '/notifications/read-all')
      const now = new Date().toISOString()
      setList({ ...list, items: list.items.map((n) => ({ ...n, readAt: n.readAt || now })) })
      window.dispatchEvent(new Event(NOTIFICATIONS_READ)) // the bell counts again
    } catch (err) {
      setMoreError(err.message)
    }
  }

  const anyUnread = list.items.some((n) => !n.readAt)

  return (
    <div className="page page-narrow">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <h1 className="page-title">Notifications</h1>
        {anyUnread && <Button variant="secondary" size="sm" onClick={readAll}>Mark all as read</Button>}
      </div>

      {!list.loaded && <Spinner />}
      <ErrorMessage message={list.error} />
      {list.loaded && !list.error && list.items.length === 0 && (
        <div className="card section">
          <p className="hint" style={{ fontSize: 15 }}>
            No notifications yet. You'll be told here about requests, answers, cancellations and reminders.
          </p>
        </div>
      )}

      {list.items.length > 0 && (
        <div className="card" style={{ overflow: 'hidden' }}>
          <NotificationList
            items={list.items}
            onRead={(id) => setList((current) => ({ ...current, items: current.items.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)) }))}
          />
        </div>
      )}

      {list.items.length < list.total && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <p className="hint">Showing {list.items.length} of {list.total}</p>
          <Button variant="secondary" onClick={loadMore} loading={loadingMore}>Show more notifications</Button>
        </div>
      )}
      <ErrorMessage message={moreError} />
    </div>
  )
}
