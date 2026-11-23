import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import apiCall from '../../utils/apiCall'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Spinner from '../../components/ui/display/Spinner'
import './Admin.css'

// FR-20: the admin's home (Phase 4.C), at /admin. Number tiles linking to each list (disputes,
// reports, users, listings), then this month's bookings: three rates and one bar of where they
// all stand (plain HTML and CSS, no chart library).
export default function AdminDashboardPage() {
  const [page, setPage] = useState({ loaded: false, stats: null, months: null, error: '' })

  useEffect(() => {
    apiCall('get', '/admin/stats')
      .then((stats) => setPage({ loaded: true, stats, months: monthNames(new Date()), error: '' }))
      .catch((err) => setPage({ loaded: true, stats: null, months: null, error: err.message }))
  }, [])

  const s = page.stats
  return (
    <div className="admin-page">
      <h1 className="page-title">Admin dashboard</h1>
      {!page.loaded && <Spinner />}
      <ErrorMessage message={page.error} />
      {s && (
        <>
          <div className="admin-tiles">
            <Tile title="Disputes to decide" value={s.disputes.under_review} link="/admin/disputes" urgent={s.disputes.under_review > 0}>
              {s.disputes.awaiting_response} waiting for a reply
            </Tile>
            <Tile title="Open reports" value={s.openReports} link="/admin/reports" urgent={s.openReports > 0} />
            <Tile title="Users" value={s.users.total} link="/admin/users">
              {s.users.owners} {s.users.owners === 1 ? 'owner' : 'owners'} · {s.users.blocked} blocked · {s.users.banned} banned
            </Tile>
            <Tile title="Published spaces" value={s.spaces.published} link="/admin/listings">
              {s.spaces.paused} paused · {s.spaces.removed} removed · {s.spaces.draft} {s.spaces.draft === 1 ? 'draft' : 'drafts'}
            </Tile>
          </div>
          <BookingsCard month={s.bookingsThisMonth} lastMonth={s.bookingsLastMonth} months={page.months} />
        </>
      )}
    </div>
  )
}

// One number with a title and a short breakdown; a link when it has a list.
function Tile({ title, value, link, urgent, children }) {
  const body = (
    <>
      <span className="admin-tile-title">{title}</span>
      <strong className={urgent ? 'admin-tile-value admin-tile-urgent' : 'admin-tile-value'}>{value}</strong>
      {children && <span className="hint">{children}</span>}
    </>
  )
  return link ? <Link to={link} className="card admin-tile admin-tile-link">{body}</Link> : <div className="card admin-tile">{body}</div>
}

// The names of this month and the one before, e.g. { now: 'November 2026', nowShort: 'November',
// before: 'October' } (the year is added to `before` only in January: 'December 2025').
function monthNames(today) {
  const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1)
  const long = { month: 'long', year: 'numeric' }
  return {
    now: today.toLocaleDateString('en-GB', long),
    nowShort: today.toLocaleDateString('en-GB', { month: 'long' }),
    before: prev.toLocaleDateString('en-GB', prev.getFullYear() === today.getFullYear() ? { month: 'long' } : long),
  }
}

// The 9 booking statuses in 5 groups, in a fixed order (each group keeps its colour: admin-bar-1…5).
function groupsOf(b) {
  return [
    { key: 'completed', label: 'Completed', n: b.completed },
    { key: 'upcoming', label: 'Upcoming or in progress', n: b.pending + b.accepted + b.in_progress, note: b.pending > 0 ? `${b.pending} waiting for the owner` : '' },
    { key: 'cancelled', label: 'Cancelled', n: b.cancelled },
    { key: 'missed', label: 'Missed or timed out', n: b.missed + b.timed_out },
    { key: 'declined', label: 'Declined or expired', n: b.declined + b.expired, note: 'requests the owner turned down or never answered' },
  ]
}

// Of the bookings that are over (completed, cancelled, missed, timed out): how many ended each way.
// null when none are over yet.
function ratesOf(b) {
  const over = b.completed + b.cancelled + b.missed + b.timed_out
  if (over === 0) return { over: 0, completed: null, cancelled: null, missed: null }
  const pct = (n) => Math.round((n / over) * 100)
  return { over, completed: pct(b.completed), cancelled: pct(b.cancelled), missed: pct(b.missed + b.timed_out) }
}

function BookingsCard({ month, lastMonth, months }) {
  const [active, setActive] = useState(null) // the hovered group: highlighted in the bar and the list
  const groups = groupsOf(month)
  const total = groups.reduce((sum, g) => sum + g.n, 0)
  const rates = ratesOf(month)
  const before = lastMonth ? ratesOf(lastMonth) : null
  const share = (n) => (total === 0 ? 0 : Math.round((n / total) * 100))
  const dim = (key) => (active && active !== key ? ' admin-bar-dim' : '')

  return (
    <section className="card section admin-bookings" aria-label={`Bookings in ${months.now}`}>
      <div className="admin-bookings-head">
        <h2 className="section-title">Bookings in {months.now}</h2>
        <span className="hint">Bookings starting in {months.nowShort}, and where they stand now</span>
      </div>

      <div className="admin-bookings-stats">
        <div className="admin-stat">
          <span className="admin-tile-title">Total</span>
          <strong className="admin-tile-value">{total}</strong>
          <span className="hint">bookings and requests</span>
        </div>
        <Rate title="Completed" value={rates.completed} before={before?.completed} beforeName={months.before} />
        <Rate title="Cancelled" value={rates.cancelled} before={before?.cancelled} beforeName={months.before} />
        <Rate title="Missed or timed out" value={rates.missed} before={before?.missed} beforeName={months.before} />
      </div>
      <p className="hint admin-bookings-note">
        {rates.over > 0
          ? `The three rates are out of the ${rates.over} bookings that are already over (completed, cancelled, missed or timed out).`
          : `No booking in ${months.nowShort} is over yet, so there are no rates.`}
      </p>

      {total > 0 && (
        <>
          <div className="admin-bar" aria-hidden="true" onMouseLeave={() => setActive(null)}>
            {groups.map((g, i) => g.n > 0 && (
              <span
                key={g.key}
                className={`admin-bar-part admin-bar-${i + 1}${dim(g.key)}`}
                style={{ flexGrow: g.n }}
                title={`${g.label}: ${g.n} (${share(g.n)}%)`}
                onMouseEnter={() => setActive(g.key)}
              />
            ))}
          </div>
          {/* The legend is also the table: every group with its number and share, so nothing depends on colour */}
          <ul className="admin-bar-legend">
            {groups.map((g, i) => (
              <li
                key={g.key}
                className={(active === g.key ? 'admin-bar-row admin-bar-row-active' : 'admin-bar-row') + dim(g.key)}
                onMouseEnter={() => setActive(g.key)}
                onMouseLeave={() => setActive(null)}
              >
                <span className={`admin-bar-key admin-bar-${i + 1}`} aria-hidden="true" />
                <span className="admin-bar-label">
                  {g.label}
                  {g.note && <span className="hint"> · {g.note}</span>}
                </span>
                <strong>{g.n}</strong>
                <span className="admin-bar-share">{share(g.n)}%</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

// A rate in %, with the month before's rate under it ("October: 78%") when the backend sends it.
function Rate({ title, value, before, beforeName }) {
  return (
    <div className="admin-stat">
      <span className="admin-tile-title">{title}</span>
      <strong className="admin-tile-value">{value === null ? '—' : `${value}%`}</strong>
      {before !== undefined && <span className="hint">{beforeName}: {before === null ? '—' : `${before}%`}</span>}
    </div>
  )
}
