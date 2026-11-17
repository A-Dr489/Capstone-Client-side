import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import apiCall from '../../utils/apiCall'
import { formatDate } from '../../utils/format'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Input from '../../components/ui/form/Input'
import Select from '../../components/ui/form/Select'
import Spinner from '../../components/ui/display/Spinner'
import StatusBadge from '../../components/ui/display/StatusBadge'
import TextArea from '../../components/ui/form/TextArea'
import './Admin.css'

const TABS = [
  { status: '', label: 'All' },
  { status: 'published', label: 'Published' },
  { status: 'paused', label: 'Paused' },
  { status: 'removed', label: 'Removed' },
]
const PAGE_SIZE = 30 // listings per "Show more"

// FR-20: the admin's listings (Phase 4.C), at /admin/listings. Search by title or owner; click a row
// to act, with a reason the owner sees (not needed to publish again):
//   pause    like the owner's pause: hidden, waiting requests declined, confirmed bookings stay
//   remove   for fake or unsafe spaces: hidden, and every upcoming booking and request is cancelled,
//            renters told (your choice); the owner can't publish it again
//   publish  back to public (from paused or removed)
export default function AdminListingsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const status = TABS.some((t) => t.status === searchParams.get('status')) ? searchParams.get('status') : ''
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
    apiCall('get', '/admin/spaces', null, { status: s || undefined, q: text, page: 1, limit: PAGE_SIZE })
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
      const data = await apiCall('get', '/admin/spaces', null, { status: status || undefined, q, page: list.page + 1, limit: PAGE_SIZE })
      setList((cur) => {
        if (cur.key !== list.key) return cur
        const shown = new Set(cur.items.map((s) => s.id))
        return { ...cur, items: [...cur.items, ...data.items.filter((s) => !shown.has(s.id))], total: data.total, page: cur.page + 1 }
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

  const selected = list.key === key && list.items.find((s) => s.id === selectedId)
  return (
    <div className="admin-page">
      <h1 className="page-title">Listings</h1>
      <form className="admin-search" onSubmit={find} role="search">
        <Input label="Search" name="q" placeholder="Title or owner" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button type="submit" variant="secondary">Search</Button>
      </form>
      <div className="admin-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.label} type="button" role="tab" aria-selected={t.status === status} onClick={() => setSearchParams({ status: t.status, q })}>
            {t.label}
          </button>
        ))}
      </div>

      {list.key !== key && <Spinner />}
      <ErrorMessage message={list.error} />
      {list.key === key && !list.error && list.items.length === 0 && <p className="hint">No listings here.</p>}

      <div className="admin-columns">
        {list.key === key && list.items.length > 0 && (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Owner</th>
                  <th>Upcoming</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((s) => (
                  <tr key={s.id} className={s.id === selectedId ? 'admin-row-link admin-row-selected' : 'admin-row-link'} onClick={() => setSelectedId(s.id)}>
                    <td><button type="button" className="admin-row-button" onClick={() => setSelectedId(s.id)}>{s.title}</button></td>
                    <td>{s.owner.fullName}</td>
                    <td>{s.upcomingBookings}</td>
                    <td><StatusBadge status={s.status} /></td>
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
          <SpacePanel key={selected.id} space={selected} onChange={(space) => setList({ ...list, items: list.items.map((s) => (s.id === space.id ? space : s)) })} />
        )}
      </div>
    </div>
  )
}

function SpacePanel({ space, onChange }) {
  return (
    <section className="card section admin-panel" aria-label={space.title}>
      <h2 className="section-title">{space.title}</h2>
      <dl className="admin-facts">
        <dt>Owner</dt>
        <dd><Link to={`/users/${space.owner.id}`}>{space.owner.fullName}</Link></dd>
        <dt>City</dt>
        <dd>{space.city}</dd>
        <dt>Published</dt>
        <dd>{space.publishedAt ? formatDate(space.publishedAt) : 'Never'}</dd>
        <dt>Upcoming</dt>
        <dd>{space.upcomingBookings} {space.upcomingBookings === 1 ? 'booking' : 'bookings'}</dd>
        <dt>Status</dt>
        <dd><StatusBadge status={space.status} /></dd>
        {space.removedReason && (
          <>
            <dt>Removed</dt>
            <dd>“{space.removedReason}”</dd>
          </>
        )}
      </dl>
      {space.status === 'published' && (
        <Link to={`/spaces/${space.id}`} className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }}>Open its page</Link>
      )}
      <SpaceActions space={space} onDone={onChange} />
    </section>
  )
}

// The action form for one space: publish again / pause / remove. Also used inside a report
// (AdminReportsPage). onDone(updatedSpace, whatWasDone) – e.g. "Removed “Rooftop”: <reason>",
// which a report uses as its closing note. idPrefix keeps the field ids unique on a shared page.
export function SpaceActions({ space, onDone, idPrefix = '' }) {
  const [form, setForm] = useState({ status: '', reason: '' })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const set = (name) => (e) => setForm({ ...form, [name]: e.target.value })

  async function act(event) {
    event.preventDefault()
    const found = {}
    if (!form.status) found.status = 'Choose an action.'
    if (form.status && form.status !== 'published' && !form.reason.trim()) found.reason = 'Write the reason; the owner sees it.'
    setErrors(found)
    setError('')
    if (Object.keys(found).length > 0) return
    if (form.status === 'removed') {
      const n = space.upcomingBookings
      const bookings = n > 0 ? ` Its ${n} upcoming ${n === 1 ? 'booking is' : 'bookings are'} cancelled and the renters are told.` : ''
      if (!window.confirm(`Remove "${space.title}"?${bookings} The owner can't publish it again.`)) return
    }

    setSending(true)
    try {
      const data = await apiCall('post', `/admin/spaces/${space.id}/status`, { status: form.status, reason: form.reason.trim() })
      const done = { published: `Published “${space.title}” again`, paused: `Paused “${space.title}”`, removed: `Removed “${space.title}”` }[form.status]
      setForm({ status: '', reason: '' })
      onDone(data.space, form.reason.trim() ? `${done}: ${form.reason.trim()}` : done)
    } catch (err) {
      setErrors(err.fields)
      if (Object.keys(err.fields).length === 0) setError(err.message)
    }
    setSending(false)
  }

  const actions = [
    space.status !== 'published' && { value: 'published', label: 'Publish again' },
    space.status === 'published' && { value: 'paused', label: 'Pause (confirmed bookings stay)' },
    space.status !== 'removed' && { value: 'removed', label: 'Remove (cancels every upcoming booking)' },
  ].filter(Boolean)

  if (space.status === 'draft') return <p className="hint">A draft isn't public yet; there is nothing to do.</p>
  return (
    <form className="admin-form" onSubmit={act} noValidate>
      <Select label="Action" id={`${idPrefix}status`} name="status" value={form.status} onChange={set('status')} options={actions} placeholder="Choose an action" error={errors.status} />
      <TextArea
        label={form.status === 'published' ? 'Note to the owner (optional)' : 'Reason (the owner sees it)'}
        id={`${idPrefix}reason`}
        name="reason"
        rows={3}
        maxLength={500}
        value={form.reason}
        onChange={set('reason')}
        error={errors.reason}
      />
      <ErrorMessage message={error} />
      <Button type="submit" variant={form.status === 'removed' ? 'danger' : 'primary'} loading={sending}>Apply</Button>
    </form>
  )
}
