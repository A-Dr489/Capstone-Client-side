import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import apiCall from '../../utils/apiCall'
import { REPORT_REASONS } from '../../utils/disputes'
import { formatDate, formatTime } from '../../utils/format'
import safeLink from '../../utils/safeLink'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Select from '../../components/ui/form/Select'
import Spinner from '../../components/ui/display/Spinner'
import TextArea from '../../components/ui/form/TextArea'
import StatusBadge from '../../components/ui/display/StatusBadge'
import { SpaceActions } from './AdminListingsPage'
import { UserActions } from './AdminUsersPage'
import './Admin.css'

const TABS = [
  { status: 'open', label: 'Open' },
  { status: 'closed', label: 'Closed' },
]
const PAGE_SIZE = 30 // reports per "Show more"
const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
]
const TYPE = { user: 'Profile', space: 'Space', message: 'Message' }
const reasonLabel = (value) => (REPORT_REASONS.find((r) => r.value === value) || { label: value }).label
// An account's role in words: 'owner' has published a space (they may rent too), 'user' only rents.
const roleLabel = (role) => ({ owner: 'Space owner', user: 'Renter', admin: 'Admin' })[role] || role

// FR-20: what people reported with the Report button (Phase 4.C), at /admin/reports. Click a row to
// read it, open what was reported (a reported message is quoted here), act from the Users or
// Listings page if needed (your choice), then close it with a note.
export default function AdminReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const status = TABS.some((t) => t.status === searchParams.get('status')) ? searchParams.get('status') : 'open'
  const sort = searchParams.get('sort') === 'oldest' ? 'oldest' : 'newest'
  const key = `${status}|${sort}`
  const [list, setList] = useState({ key: null, items: [], total: 0, page: 1, error: '' })
  const [more, setMore] = useState({ loading: false, error: '' })
  // The picked row belongs to this tab and order: any navigation (tab, order, back) clears it.
  const location = useLocation()
  const [picked, setPicked] = useState({ at: null, id: null })
  const selectedId = picked.at === location.key ? picked.id : null
  const setSelectedId = (id) => setPicked({ at: location.key, id })

  useEffect(() => {
    let outdated = false
    const [s, order] = key.split('|')
    apiCall('get', '/admin/reports', null, { status: s, sort: order, page: 1, limit: PAGE_SIZE })
      .then((data) => {
        if (!outdated) setList({ key, items: data.items, total: data.total, page: 1, error: '' })
      })
      .catch((err) => {
        if (!outdated) setList({ key, items: [], total: 0, page: 1, error: err.message })
      })
    return () => {
      outdated = true
    }
  }, [key])

  // "Show more": the next page, added under the ones shown (dropped if the tab changed meanwhile).
  async function loadMore() {
    setMore({ loading: true, error: '' })
    try {
      const data = await apiCall('get', '/admin/reports', null, { status, sort, page: list.page + 1, limit: PAGE_SIZE })
      setList((cur) => {
        if (cur.key !== list.key) return cur
        const shown = new Set(cur.items.map((r) => r.id))
        return { ...cur, items: [...cur.items, ...data.items.filter((r) => !shown.has(r.id))], total: data.total, page: cur.page + 1 }
      })
      setMore({ loading: false, error: '' })
    } catch (err) {
      setMore({ loading: false, error: err.message })
    }
  }

  const selected = list.key === key && list.items.find((r) => r.id === selectedId)
  return (
    <div className="admin-page">
      <h1 className="page-title">Reports</h1>
      <div className="admin-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.status} type="button" role="tab" aria-selected={t.status === status} onClick={() => setSearchParams({ status: t.status })}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="admin-sort">
        <Select label="Order" name="sort" value={sort} onChange={(e) => setSearchParams({ status, sort: e.target.value })} options={SORTS} />
      </div>

      {list.key !== key && <Spinner />}
      <ErrorMessage message={list.error} />
      {list.key === key && !list.error && list.items.length === 0 && <p className="hint">Nothing here.</p>}

      {/* The table takes the whole width until a report is open beside it */}
      <div className={selected ? 'admin-columns admin-columns-wide' : undefined}>
        {list.key === key && list.items.length > 0 && (
          <div className="admin-table-wrap">
            <table className="admin-table admin-table-roomy">
              <thead>
                <tr>
                  <th>Reported</th>
                  <th>What</th>
                  <th>Against</th>
                  <th>Reason</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((r) => (
                  <tr key={r.id} className={r.id === selectedId ? 'admin-row-link admin-row-selected' : 'admin-row-link'} onClick={() => setSelectedId(r.id)}>
                    <td><button type="button" className="admin-row-button" onClick={() => setSelectedId(r.id)}>{formatDate(r.createdAt)}</button></td>
                    <td>{TYPE[r.targetType]}: {r.target.label}</td>
                    <td>{r.reportedUser.fullName} <span className="hint">({roleLabel(r.reportedUser.role)})</span></td>
                    <td>{reasonLabel(r.reason)}</td>
                    <td>{r.reporter.fullName} <span className="hint">({roleLabel(r.reporter.role)})</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.items.length < list.total && (
              <div className="admin-more">
                <Button variant="secondary" size="sm" onClick={loadMore} loading={more.loading}>
                  Show more ({list.total - list.items.length} more)
                </Button>
                <ErrorMessage message={more.error} />
              </div>
            )}
          </div>
        )}
        {selected && (
          <ReportPanel key={selected.id} report={selected} onChange={(report) => setList({ ...list, items: list.items.map((r) => (r.id === report.id ? report : r)) })} />
        )}
      </div>
    </div>
  )
}

// The report: who reported whom (with their roles), what, and why; then act on it right here (the
// same forms as Users and Listings, agreed 16 Nov). Acting closes the report by itself, with what
// was done as its note; "Close without acting" needs a note written by hand.
function ReportPanel({ report, onChange }) {
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const person = report.reportedUser
  const space = report.reportedSpace
  const tabs = [
    space && { key: 'space', label: 'Act on the space' },
    { key: 'person', label: `Act on ${person.fullName}` },
    { key: 'close', label: 'Close without acting' },
  ].filter(Boolean)
  const [tab, setTab] = useState(tabs[0].key)

  async function close(adminNote, changes) {
    setSending(true)
    setNoteError('')
    setError('')
    try {
      const data = await apiCall('post', `/admin/reports/${report.id}/close`, { adminNote })
      onChange({ ...data.report, ...changes })
    } catch (err) {
      setNoteError(err.fields.adminNote || '')
      if (!err.fields.adminNote) setError(changes ? `It was done, but the report didn't close: ${err.message}` : err.message)
      if (changes) onChange({ ...report, ...changes })
    }
    setSending(false)
  }

  function closeByHand(event) {
    event.preventDefault()
    if (!note.trim()) {
      setNoteError('Write why nothing needs doing.')
      return
    }
    close(note.trim())
  }

  return (
    <section className="card section admin-panel" aria-label="Report">
      <h2 className="section-title">{TYPE[report.targetType]}: {report.target.label}</h2>
      <dl className="admin-facts">
        <dt>Against</dt>
        <dd>
          <Link to={`/users/${person.id}`}>{person.fullName}</Link> <span className="hint">({roleLabel(person.role)})</span>
          {report.targetType === 'space' && <span className="hint"> · the space's owner</span>}
          {report.targetType === 'message' && <span className="hint"> · wrote the message</span>}
        </dd>
        {space && (
          <>
            <dt>Space</dt>
            <dd>{space.title} <StatusBadge status={space.status} /></dd>
          </>
        )}
        <dt>Reason</dt>
        <dd>{reasonLabel(report.reason)}</dd>
        <dt>Details</dt>
        <dd>{report.details || '—'}</dd>
        <dt>By</dt>
        <dd>
          <Link to={`/users/${report.reporter.id}`}>{report.reporter.fullName}</Link> <span className="hint">({roleLabel(report.reporter.role)})</span>,{' '}
          {formatDate(report.createdAt)} {formatTime(report.createdAt)}
        </dd>
      </dl>
      {report.target.excerpt && <blockquote className="admin-quote">{report.target.excerpt}</blockquote>}
      {safeLink(report.target.link) && <Link to={safeLink(report.target.link)} className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }}>Open it</Link>}

      {report.status === 'closed' ? (
        <p className="hint">Closed {formatDate(report.closedAt)}: “{report.adminNote}”</p>
      ) : (
        <div className="admin-report-act">
          {/* One action at a time (changed after review, 16 Nov): small tabs. The other tabs stay
              mounted but hidden, so what you typed in one survives switching. */}
          <div className="admin-tabs admin-tabs-small" role="tablist" aria-label="What to do">
            {tabs.map((t) => (
              <button key={t.key} type="button" role="tab" id={`report-tab-${t.key}`} aria-selected={t.key === tab} aria-controls={`report-pane-${t.key}`} onClick={() => setTab(t.key)}>
                {t.label}
              </button>
            ))}
          </div>
          <ErrorMessage message={error} />
          {space && (
            <div role="tabpanel" id="report-pane-space" aria-labelledby="report-tab-space" hidden={tab !== 'space'}>
              <SpaceActions idPrefix="space-" space={space} onDone={(updated, done) => close(done, { reportedSpace: updated })} />
            </div>
          )}
          <div role="tabpanel" id="report-pane-person" aria-labelledby="report-tab-person" hidden={tab !== 'person'} className="admin-report-pane">
            <p className="hint">
              {person.fullName} ({roleLabel(person.role)}) · strikes {person.strikes} ·{' '}
              {person.accountStatus === 'banned' ? 'banned' : person.blocked ? `blocked until ${formatDate(person.bookingBlockedUntil)}` : 'active'}
            </p>
            <UserActions idPrefix="user-" user={person} onDone={(updated, done) => close(done, { reportedUser: updated })} />
          </div>
          <form role="tabpanel" id="report-pane-close" aria-labelledby="report-tab-close" hidden={tab !== 'close'} className="admin-form" onSubmit={closeByHand} noValidate>
            <TextArea label="Note (why nothing needs doing)" name="adminNote" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} error={noteError} />
            <Button type="submit" variant="secondary" loading={sending}>Close the report</Button>
          </form>
        </div>
      )}
    </section>
  )
}
