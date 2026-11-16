import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import apiCall from '../../utils/apiCall'
import { kindLabel } from '../../utils/disputes'
import { formatDate, formatPrice, formatShortDate, formatTime, formatTimeRange, sulaimaniDate } from '../../utils/format'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Input from '../../components/ui/form/Input'
import Select from '../../components/ui/form/Select'
import Spinner from '../../components/ui/display/Spinner'
import StatusBadge from '../../components/ui/display/StatusBadge'
import TextArea from '../../components/ui/form/TextArea'
import { DisputeResolution, DisputeStatement } from '../../components/ui/space/DisputeParts'
import './Admin.css'

const CHAT_PAGE = 30

// The two people's chat, laid out like the Messages page: the renter on the left (blue), the owner
// on the right (green), each bubble with the name, the role and the time, and the date between days.
// It opens on the newest messages; "Show earlier messages" reveals 30 more at a time. Long words wrap,
// so the box never scrolls sideways.
function AdminChat({ messages, renter, owner }) {
  const [shown, setShown] = useState(CHAT_PAGE)
  const boxRef = useRef(null)
  // Start at the bottom (the newest), as in the Messages page.
  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight
  }, [])

  if (messages.length === 0) return <p className="hint">No messages.</p>

  const visible = messages.slice(-shown)
  const hidden = messages.length - visible.length
  return (
    <>
      <p className="admin-chat-legend">
        <span className="admin-chat-key admin-chat-key-renter">Renter: {renter.fullName}</span>
        <span className="admin-chat-key admin-chat-key-owner">Owner: {owner.fullName}</span>
      </p>
      <div className="admin-chat" ref={boxRef}>
        {hidden > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setShown(shown + CHAT_PAGE)} style={{ alignSelf: 'center' }}>
            Show earlier messages ({hidden} more)
          </Button>
        )}
        <ol className="admin-chat-bubbles">
          {visible.map((m, i) => {
            const side = m.senderId === owner.id ? 'owner' : 'renter'
            const person = side === 'owner' ? owner : renter
            const newDay = i === 0 || sulaimaniDate(m.createdAt) !== sulaimaniDate(visible[i - 1].createdAt)
            return (
              <li key={m.id}>
                {newDay && <span className="admin-chat-day">{formatShortDate(m.createdAt)}</span>}
                <div className={`admin-chat-bubble admin-chat-${side}`}>
                  <strong>{person.fullName} <span>({side})</span></strong>
                  <p>{m.body}</p>
                  <span className="admin-chat-time">{formatTime(m.createdAt)}</span>
                </div>
              </li>
            )
          })}
        </ol>
      </div>
    </>
  )
}

const STEPS = [
  ['check_in', 'Check in'],
  ['deposit_paid', 'Deposit paid'],
  ['payment', 'Payment'],
  ['deposit_returned', 'Deposit returned'],
  ['check_out', 'Check out'],
]

// FR-17: one dispute for the admin (Phase 4.B), at /admin/disputes/:id. Everything needed to decide:
// both statements, the booking (times, price, deposit, kept deposit), every confirmation time (the
// check-in/out evidence) and the booking's chat (NFR-04: readable once a dispute exists). Then the
// decision: a text, and optionally one action against the renter or the owner. The admin has no
// power over money (your rule), only:
//   strike   counts towards the strike system's warnings and 7-day block
//   suspend  can't book or take bookings for the days the admin chooses (ignores the strike count);
//            they can still log in and chat
//   ban      can't log in any more
export default function AdminDisputePage() {
  const { id } = useParams()
  const [page, setPage] = useState({ id: null, data: null, error: null })
  const [form, setForm] = useState({ decision: '', action: '', target: '', suspendDays: '' })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    let outdated = false
    apiCall('get', `/admin/disputes/${id}`)
      .then((data) => {
        if (!outdated) setPage({ id, data, error: null })
      })
      .catch((err) => {
        if (!outdated) setPage({ id, data: null, error: err })
      })
    return () => {
      outdated = true
    }
  }, [id])

  const set = (name) => (e) => setForm({ ...form, [name]: e.target.value })

  async function resolve(event) {
    event.preventDefault()
    const found = {}
    if (!form.decision.trim()) found.decision = 'Write the decision both people will read.'
    if (form.action && !form.target) found.target = 'Choose who it applies to.'
    const days = Number(form.suspendDays)
    if (form.action === 'suspend' && (!Number.isInteger(days) || days < 1 || days > 365)) found.suspendDays = 'Enter 1 to 365 days.'
    setErrors(found)
    setError('')
    if (Object.keys(found).length > 0) return
    if (form.action === 'ban' && !window.confirm(`Ban ${page.data.dispute[form.target].fullName}? They won't be able to log in again.`)) return

    setSending(true)
    try {
      const data = await apiCall('post', `/admin/disputes/${id}/resolve`, {
        decision: form.decision.trim(),
        action: form.action || null,
        target: form.action ? form.target : null,
        suspendDays: form.action === 'suspend' ? days : null,
      })
      setPage({ id, data: { ...page.data, dispute: data.dispute }, error: null })
    } catch (err) {
      setErrors(err.fields)
      if (Object.keys(err.fields).length === 0) setError(err.message)
    }
    setSending(false)
  }

  if (page.id !== id) return <Spinner />
  if (page.error) {
    return (
      <div className="admin-page">
        <Link to="/admin/disputes" className="back-link">← Disputes</Link>
        <ErrorMessage message={page.error.status === 404 ? "This dispute doesn't exist." : page.error.message} />
      </div>
    )
  }

  const { dispute: d, booking: b, messages } = page.data
  const opener = d.openedBy
  const replier = opener === 'renter' ? 'owner' : 'renter'

  return (
    <div className="admin-page">
      <Link to="/admin/disputes" className="back-link">← Disputes</Link>
      <header className="admin-head">
        <div>
          <h1 className="page-title">{kindLabel(d.kind)}: {b.space.title}</h1>
          <p className="hint">
            Reported {formatDate(d.statement.at)}, {formatTime(d.statement.at)} by {d[opener].fullName} ({opener})
          </p>
        </div>
        <StatusBadge status={d.status} />
      </header>

      <div className="admin-columns">
        <div className="admin-column">
          <section className="card section">
            <DisputeStatement title={`${d[opener].fullName}'s report (${opener})`} person={d[opener]} statement={d.statement} />
          </section>
          <section className="card section">
            {d.reply ? (
              <DisputeStatement title={`${d[replier].fullName}'s reply (${replier})`} person={d[replier]} statement={d.reply} />
            ) : (
              <p className="hint">
                {d.status === 'awaiting_response'
                  ? `${d[replier].fullName} can reply until ${formatDate(d.replyDueAt)}, ${formatTime(d.replyDueAt)}.`
                  : `${d[replier].fullName} didn't reply in time.`}
              </p>
            )}
          </section>

          <section className="card section" aria-label="Chat">
            <h2 className="section-title">Their chat about this space</h2>
            <AdminChat messages={messages} renter={d.renter} owner={d.owner} />
          </section>
        </div>

        <div className="admin-column">
          <section className="card section" aria-label="Booking">
            <h2 className="section-title">The booking</h2>
            <dl className="admin-facts">
              <dt>Status</dt>
              <dd><StatusBadge status={b.status} /></dd>
              <dt>When</dt>
              <dd>{formatDate(b.startAt)}, {formatTimeRange(b.startAt, b.endAt)}</dd>
              <dt>Renter</dt>
              <dd><Link to={`/users/${d.renter.id}`}>{d.renter.fullName}</Link></dd>
              <dt>Owner</dt>
              <dd><Link to={`/users/${d.owner.id}`}>{d.owner.fullName}</Link></dd>
              <dt>Price</dt>
              <dd>{formatPrice(b.totalPriceIqd)}</dd>
              <dt>Deposit</dt>
              <dd>{b.depositIqd ? formatPrice(b.depositIqd) : 'None'}</dd>
              {b.depositKept && (
                <>
                  <dt>Kept</dt>
                  <dd>“{b.depositKept.reason}” ({formatDate(b.depositKept.at)}, {formatTime(b.depositKept.at)})</dd>
                </>
              )}
            </dl>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Step</th>
                  <th>Renter</th>
                  <th>Owner</th>
                </tr>
              </thead>
              <tbody>
                {STEPS.filter(([key]) => b.depositIqd > 0 || !key.startsWith('deposit')).map(([key, label]) => (
                  <tr key={key}>
                    <td>{label}</td>
                    <td>{b.confirmations[key].renter ? formatTime(b.confirmations[key].renter) : '—'}</td>
                    <td>{b.confirmations[key].owner ? formatTime(b.confirmations[key].owner) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="card section" aria-label="Decision">
            <h2 className="section-title">Decision</h2>
            {d.resolution ? (
              <DisputeResolution dispute={d} />
            ) : (
              <form className="admin-form" onSubmit={resolve} noValidate>
                <TextArea label="Decision (both people read this)" name="decision" rows={5} maxLength={2000} value={form.decision} onChange={set('decision')} error={errors.decision} />
                <Select
                  label="Action"
                  name="action"
                  value={form.action}
                  onChange={set('action')}
                  options={[
                    { value: 'strike', label: 'Strike (counts towards the 7-day block)' },
                    { value: 'suspend', label: "Suspend: can't book or take bookings for some days" },
                    { value: 'ban', label: "Ban: can't log in any more" },
                  ]}
                  placeholder="No action"
                  hint="Money isn't handled in the app; the decision text can say what you expect."
                />
                {form.action && (
                  <Select
                    label="Who"
                    name="target"
                    value={form.target}
                    onChange={set('target')}
                    options={[
                      { value: 'renter', label: `The renter, ${d.renter.fullName}` },
                      { value: 'owner', label: `The owner, ${d.owner.fullName}` },
                    ]}
                    placeholder="Choose a person"
                    error={errors.target}
                  />
                )}
                {form.action === 'suspend' && (
                  <Input label="For how many days?" name="suspendDays" type="number" min="1" max="365" value={form.suspendDays} onChange={set('suspendDays')} error={errors.suspendDays} />
                )}
                <ErrorMessage message={error} />
                <Button type="submit" loading={sending}>Resolve</Button>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
