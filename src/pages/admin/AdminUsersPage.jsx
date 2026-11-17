import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import apiCall from '../../utils/apiCall'
import { formatDate, formatPhone, formatTime } from '../../utils/format'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Input from '../../components/ui/form/Input'
import Select from '../../components/ui/form/Select'
import Spinner from '../../components/ui/display/Spinner'
import TextArea from '../../components/ui/form/TextArea'
import './Admin.css'

const TABS = [
  { status: 'all', label: 'All' },
  { status: 'blocked', label: 'Blocked' },
  { status: 'banned', label: 'Banned' },
]
const PAGE_SIZE = 30 // users per "Show more"

// FR-20: the admin's users (Phase 4.C), at /admin/users. Search by name, email or phone; click a row
// to see the person and act, always with a reason they see:
//   suspend  can't book or take bookings for N days (whatever the strike count); still logs in and chats
//   lift     ends a block early (a suspension or the strike system's 7 days)
//   ban      can't log in any more, final; their upcoming bookings are cancelled and the other side told
export default function AdminUsersPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const status = TABS.some((t) => t.status === searchParams.get('status')) ? searchParams.get('status') : 'all'
  const q = searchParams.get('q') || ''
  const key = `${status}|${q}`
  const [list, setList] = useState({ key: null, items: [], total: 0, page: 1, error: '' })
  const [more, setMore] = useState({ loading: false, error: '' })
  const [search, setSearch] = useState(q)
  // The picked row belongs to this tab and search: any navigation (tab, search, back) clears it.
  const location = useLocation()
  const [picked, setPicked] = useState({ at: null, id: null })
  const selectedId = picked.at === location.key ? picked.id : null
  const setSelectedId = (id) => setPicked({ at: location.key, id })

  useEffect(() => {
    let outdated = false
    const [s, text] = key.split('|')
    apiCall('get', '/admin/users', null, { status: s, q: text, page: 1, limit: PAGE_SIZE })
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
      const data = await apiCall('get', '/admin/users', null, { status, q, page: list.page + 1, limit: PAGE_SIZE })
      setList((cur) => {
        if (cur.key !== list.key) return cur
        const shown = new Set(cur.items.map((u) => u.id))
        return { ...cur, items: [...cur.items, ...data.items.filter((u) => !shown.has(u.id))], total: data.total, page: cur.page + 1 }
      })
      setMore({ loading: false, error: '' })
    } catch (err) {
      setMore({ loading: false, error: err.message })
    }
  }

  function find(event) {
    event.preventDefault()
    setSearchParams({ status, q: search.trim() })
  }

  // After an action the answer is the updated user: put it in the list.
  function updated(user) {
    setList({ ...list, items: list.items.map((u) => (u.id === user.id ? user : u)) })
  }

  const selected = list.key === key && list.items.find((u) => u.id === selectedId)
  return (
    <div className="admin-page">
      <h1 className="page-title">Users</h1>
      <form className="admin-search" onSubmit={find} role="search">
        <Input label="Search" name="q" placeholder="Name, email or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button type="submit" variant="secondary">Search</Button>
      </form>
      <div className="admin-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.status} type="button" role="tab" aria-selected={t.status === status} onClick={() => setSearchParams({ status: t.status, q })}>
            {t.label}
          </button>
        ))}
      </div>

      {list.key !== key && <Spinner />}
      <ErrorMessage message={list.error} />
      {list.key === key && !list.error && list.items.length === 0 && <p className="hint">Nobody here.</p>}

      <div className="admin-columns">
        {list.key === key && list.items.length > 0 && (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Strikes</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((u) => (
                  <tr key={u.id} className={u.id === selectedId ? 'admin-row-link admin-row-selected' : 'admin-row-link'} onClick={() => setSelectedId(u.id)}>
                    <td><button type="button" className="admin-row-button" onClick={() => setSelectedId(u.id)}>{u.fullName}</button></td>
                    <td>{u.email}</td>
                    <td>{u.strikes}</td>
                    <td><UserStatus user={u} /></td>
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
        {selected && <UserPanel key={selected.id} user={selected} onChange={updated} />}
      </div>
    </div>
  )
}

function UserStatus({ user }) {
  if (user.accountStatus === 'banned') return <span className="badge badge-red">Banned</span>
  if (user.blocked) return <span className="badge badge-amber">Blocked until {formatDate(user.bookingBlockedUntil)}</span>
  return <span className="badge badge-green">Active</span>
}

// − n + for the strike count, 0 to 4 (agreed 16 Nov): reaching 4 starts the usual 7-day block;
// lowering it never ends a block ("Lift the block" does that).
function StrikeStepper({ id, value, current, blocked, error, onChange }) {
  let hint = `Now ${current}.`
  if (value === 4 && current < 4) hint += ' 4 starts the 7-day booking block, like a 4th late cancellation.'
  else if (value < current && blocked) hint += " Lowering it doesn't end the block; use \"Lift the block now\" for that."
  return (
    <div className="field">
      <span className="label" id={`${id}-label`}>New strike count</span>
      <div className="admin-stepper" role="group" aria-labelledby={`${id}-label`}>
        <Button variant="secondary" size="sm" aria-label="One strike less" disabled={value <= 0} onClick={() => onChange(value - 1)}>−</Button>
        <output aria-live="polite">{value}</output>
        <Button variant="secondary" size="sm" aria-label="One strike more" disabled={value >= 4} onClick={() => onChange(value + 1)}>+</Button>
      </div>
      {error ? <span className="field-error">{error}</span> : <span className="hint">{hint}</span>}
    </div>
  )
}

// The selected person: their facts, and the action form.
function UserPanel({ user, onChange }) {
  return (
    <section className="card section admin-panel" aria-label={user.fullName}>
      <h2 className="section-title">{user.fullName}</h2>
      <dl className="admin-facts">
        <dt>Email</dt>
        <dd>{user.email}</dd>
        <dt>Phone</dt>
        <dd>{user.phone ? formatPhone(user.phone) : '—'}</dd>
        <dt>Role</dt>
        <dd>{user.role}</dd>
        <dt>Joined</dt>
        <dd>{formatDate(user.createdAt)}</dd>
        <dt>Strikes</dt>
        <dd>{user.strikes} (late cancellations on the profile: {user.lateCancellations})</dd>
        <dt>Status</dt>
        <dd>
          <UserStatus user={user} />
          {user.blocked && ` (${formatTime(user.bookingBlockedUntil)})`}
        </dd>
      </dl>
      <Link to={`/users/${user.id}`} className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }}>Public profile</Link>
      <UserActions user={user} onDone={onChange} />
    </section>
  )
}

// The action form for one person: strikes / suspend / lift / ban, always with a reason. Also used
// inside a report (AdminReportsPage). onDone(updatedUser, whatWasDone) – e.g. "Suspended Sara
// Mahmoud for 14 days: <reason>", which a report uses as its closing note. idPrefix keeps the field
// ids unique when two forms share a page.
export function UserActions({ user, onDone, idPrefix = '' }) {
  const [form, setForm] = useState({ action: '', days: '', reason: '', strikes: user.strikes })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const set = (name) => (e) => setForm({ ...form, [name]: e.target.value })

  async function act(event) {
    event.preventDefault()
    const found = {}
    if (!form.action) found.action = 'Choose an action.'
    const days = Number(form.days)
    if (form.action === 'suspend' && (!Number.isInteger(days) || days < 1 || days > 365)) found.days = 'Enter 1 to 365 days.'
    if (form.action === 'strikes' && form.strikes === user.strikes) found.strikes = 'Choose a different number.'
    if (!form.reason.trim()) found.reason = 'Write the reason; the person sees it.'
    setErrors(found)
    setError('')
    if (Object.keys(found).length > 0) return
    if (form.action === 'ban' && !window.confirm(`Ban ${user.fullName}? They won't be able to log in again, and their upcoming bookings are cancelled.`)) return

    setSending(true)
    try {
      const data = await apiCall('post', `/admin/users/${user.id}/status`, {
        action: form.action,
        days: form.action === 'suspend' ? days : null,
        strikes: form.action === 'strikes' ? form.strikes : null,
        reason: form.reason.trim(),
      })
      const name = user.fullName
      const done = {
        strikes: `Changed ${name}'s strikes from ${user.strikes} to ${form.strikes}`,
        suspend: `Suspended ${name} for ${days} ${days === 1 ? 'day' : 'days'}`,
        lift: `Lifted ${name}'s block`,
        ban: `Banned ${name}`,
      }[form.action]
      setForm({ action: '', days: '', reason: '', strikes: data.user.strikes })
      onDone(data.user, `${done}: ${form.reason.trim()}`)
    } catch (err) {
      setErrors(err.fields)
      if (Object.keys(err.fields).length === 0) setError(err.message)
    }
    setSending(false)
  }

  const actions = [
    { value: 'strikes', label: 'Change the strike count' },
    { value: 'suspend', label: "Suspend: can't book or take bookings for some days" },
    user.blocked && { value: 'lift', label: 'Lift the block now' },
    { value: 'ban', label: "Ban: can't log in any more (final)" },
  ].filter(Boolean)

  if (user.accountStatus === 'banned') return <p className="hint">This account is banned. A ban is final.</p>
  if (user.role === 'admin') return <p className="hint">Admins can't be suspended or banned here.</p>
  return (
    <form className="admin-form" onSubmit={act} noValidate>
      <Select label="Action" id={`${idPrefix}action`} name="action" value={form.action} onChange={set('action')} options={actions} placeholder="Choose an action" error={errors.action} />
      {form.action === 'strikes' && (
        <StrikeStepper
          id={`${idPrefix}strikes`}
          value={form.strikes}
          current={user.strikes}
          blocked={user.blocked}
          error={errors.strikes}
          onChange={(n) => {
            setForm({ ...form, strikes: n })
            setErrors({ ...errors, strikes: '' })
          }}
        />
      )}
      {form.action === 'suspend' && (
        <Input label="For how many days?" id={`${idPrefix}days`} name="days" type="number" min="1" max="365" value={form.days} onChange={set('days')} error={errors.days} />
      )}
      <TextArea label="Reason (the person sees it)" id={`${idPrefix}reason`} name="reason" rows={3} maxLength={500} value={form.reason} onChange={set('reason')} error={errors.reason} />
      <ErrorMessage message={error} />
      <Button type="submit" variant={form.action === 'ban' ? 'danger' : 'primary'} loading={sending}>Apply</Button>
    </form>
  )
}
