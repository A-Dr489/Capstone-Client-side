import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import apiCall from '../../utils/apiCall'
import { kindLabel } from '../../utils/disputes'
import { formatDate } from '../../utils/format'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Spinner from '../../components/ui/display/Spinner'
import StatusBadge from '../../components/ui/display/StatusBadge'
import './Admin.css'

const PAGE_SIZE = 20
const TABS = [
  { status: 'under_review', label: 'To decide' },
  { status: 'awaiting_response', label: 'Waiting for a reply' },
  { status: 'resolved', label: 'Resolved' },
]

// FR-17 / FR-20: the admin's list of disputes (Phase 4.B, built early so the flow can be tried),
// at /admin/disputes?status=… . "To decide" first; a plain table, each row opens the case.
export default function AdminDisputesPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const status = TABS.some((t) => t.status === searchParams.get('status')) ? searchParams.get('status') : 'under_review'
  const [list, setList] = useState({ status: null, items: [], total: 0, page: 1, error: '' })
  const [loadingMore, setLoadingMore] = useState(false)

  useEffect(() => {
    let outdated = false
    apiCall('get', '/admin/disputes', null, { status, page: 1, limit: PAGE_SIZE })
      .then((data) => {
        if (!outdated) setList({ status, items: data.items, total: data.total, page: 1, error: '' })
      })
      .catch((err) => {
        if (!outdated) setList({ status, items: [], total: 0, page: 1, error: err.message })
      })
    return () => {
      outdated = true
    }
  }, [status])

  async function loadMore() {
    setLoadingMore(true)
    try {
      const data = await apiCall('get', '/admin/disputes', null, { status, page: list.page + 1, limit: PAGE_SIZE })
      setList({ ...list, items: [...list.items, ...data.items], total: data.total, page: list.page + 1 })
    } catch (err) {
      setList({ ...list, error: err.message })
    }
    setLoadingMore(false)
  }

  return (
    <div className="admin-page">
      <h1 className="page-title">Disputes</h1>
      <div className="admin-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.status} type="button" role="tab" aria-selected={t.status === status} onClick={() => setSearchParams({ status: t.status })}>
            {t.label}
          </button>
        ))}
      </div>

      {list.status !== status && <Spinner />}
      <ErrorMessage message={list.error} />
      {list.status === status && !list.error && list.items.length === 0 && <p className="hint">Nothing here.</p>}

      {list.items.length > 0 && list.status === status && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Reported</th>
                <th>Space</th>
                <th>Problem</th>
                <th>Reported by</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {/* The whole row opens the case (changed after your review); the date stays a real link
                  for the keyboard and screen readers. */}
              {list.items.map((d) => (
                <tr key={d.id} className="admin-row-link" onClick={() => navigate(`/admin/disputes/${d.id}`)}>
                  <td><Link to={`/admin/disputes/${d.id}`}>{formatDate(d.openedAt)}</Link></td>
                  <td>{d.booking.space.title}</td>
                  <td>{kindLabel(d.kind)}</td>
                  <td>{d[d.openedBy].fullName} ({d.openedBy})</td>
                  <td><StatusBadge status={d.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.status === status && list.items.length < list.total && (
        <Button variant="secondary" onClick={loadMore} loading={loadingMore} style={{ alignSelf: 'flex-start' }}>Show more</Button>
      )}
    </div>
  )
}
