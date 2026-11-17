import { useContext, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import { onSocket } from '../../utils/socket'
import { formatDate, formatPhone, formatPrice, formatTime, formatTimeRange } from '../../utils/format'
import Avatar from '../../components/ui/display/Avatar'
import Button from '../../components/ui/form/Button'
import ConfirmSteps from '../../components/ui/space/ConfirmSteps'
import MessageButton from '../../components/ui/space/MessageButton'
import ReviewSection, { ReviewShown } from '../../components/ui/space/ReviewSection'
import DisputeBox from '../../components/ui/space/DisputeBox'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Icon from '../../components/ui/display/Icon'
import Spinner from '../../components/ui/display/Spinner'
import StatusBadge from '../../components/ui/display/StatusBadge'
import TextArea from '../../components/ui/form/TextArea'
import './BookingDetailsPage.css'

const DAY = 24 * 3600000

// FR-12 / FR-13: one booking, for its renter or the owner of its space (`booking.myRole`).
// Shows the time, price, place and the other person (the owner sees the renter's phone;
// the renter never sees the owner's), and the actions the status allows:
//   owner + waiting request: Accept / Decline (with a reason)
//   renter + waiting request: Cancel request
//   accepted, not started yet: Cancel booking (late if under 24 h before the start)
// Confirmed, in-progress and finished bookings also show the check-in / payment / check-out
// checklist (ConfirmSteps, Phase 3.B).
export default function BookingDetailsPage() {
  const { id } = useParams()
  const { standing, reloadStanding } = useContext(AuthContext) // strikes, for the late-cancel warning (4.C)
  // `id` says which booking the answer belongs to; while it differs, the page is loading.
  // `now` is when it arrived: the 24-hour rule and the cancel button are judged from that moment.
  const [page, setPage] = useState({ id: null, booking: null, error: null, now: 0 })
  const [action, setAction] = useState(null) // null | 'decline' | 'cancel': the reason form that is open
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [busyStep, setBusyStep] = useState('') // the checklist step being confirmed
  const [stepError, setStepError] = useState('')

  useEffect(() => {
    let outdated = false
    apiCall('get', `/bookings/${id}`)
      .then((data) => {
        if (!outdated) setPage({ id, booking: data.booking, error: null, now: Date.now() })
      })
      .catch((err) => {
        if (!outdated) setPage({ id, booking: null, error: err, now: Date.now() })
      })
    // Live (Phase 3.D): when the other person changes this booking (confirms a step, answers,
    // cancels…), the backend sends 'booking:updated' and the page loads it again quietly.
    const stopListening = onSocket('booking:updated', ({ bookingId }) => {
      if (bookingId !== id) return
      apiCall('get', `/bookings/${id}`)
        .then((data) => {
          if (!outdated) setPage({ id, booking: data.booking, error: null, now: Date.now() })
        })
        .catch(() => {}) // keep showing what we have; a reload shows any real problem
    })
    return () => {
      outdated = true
      stopListening()
    }
  }, [id])

  // Sends accept / decline / cancel; the answer is the updated booking.
  async function send(name, body) {
    setBusy(true)
    setActionError('')
    setReasonError('')
    try {
      const data = await apiCall('post', `/bookings/${id}/${name}`, body)
      setPage({ id, booking: data.booking, error: null, now: Date.now() })
      if (data.booking.isLateCancellation) reloadStanding() // a strike (Phase 4.C)
      setAction(null)
      setReason('')
    } catch (err) {
      setActionError(err.message)
      setReasonError(err.fields.reason || '')
      // 409: the booking changed meanwhile (e.g. "This request has expired."), so show it as it is now.
      if (err.status === 409) {
        apiCall('get', `/bookings/${id}`)
          .then((data) => setPage({ id, booking: data.booking, error: null, now: Date.now() }))
          .catch(() => {})
      }
    }
    setBusy(false)
  }

  // One step of the check-in / payment / check-out checklist (Phase 3.B).
  async function confirmStep(step) {
    setBusyStep(step)
    setStepError('')
    try {
      const data = await apiCall('post', `/bookings/${id}/confirm`, { step })
      setPage({ id, booking: data.booking, error: null, now: Date.now() })
    } catch (err) {
      setStepError(err.message)
    }
    setBusyStep('')
  }

  // The owner keeps the deposit instead of returning it. Returns the reason's error, or '' when it worked.
  async function keepDeposit(reason) {
    setBusyStep('keep')
    setStepError('')
    let reasonError = ''
    try {
      const data = await apiCall('post', `/bookings/${id}/keep-deposit`, { reason })
      setPage({ id, booking: data.booking, error: null, now: Date.now() })
    } catch (err) {
      reasonError = err.fields.reason || ''
      if (!reasonError) setStepError(err.message)
    }
    setBusyStep('')
    return reasonError
  }

  function sendReason(event) {
    event.preventDefault()
    if (!reason.trim()) {
      setReasonError(action === 'decline' ? 'Tell the renter why.' : 'Say why you are cancelling.')
      return
    }
    send(action, { reason: reason.trim() })
  }

  if (page.id !== id) return <Spinner />

  if (page.error) {
    const notFound = [400, 403, 404].includes(page.error.status)
    return (
      <div className="page page-narrow">
        <Link to="/bookings" className="back-link">← My bookings</Link>
        {notFound ? (
          <div className="card section" style={{ alignItems: 'flex-start' }}>
            <h1 className="page-title">This booking isn't available</h1>
            <p className="hint" style={{ fontSize: 15 }}>Only the renter and the owner of the space can open a booking.</p>
          </div>
        ) : (
          <ErrorMessage message={page.error.message} />
        )}
      </div>
    )
  }

  const booking = page.booking
  const isOwner = booking.myRole === 'owner'
  const other = isOwner ? booking.renter : booking.owner
  const startsIn = Date.parse(booking.startAt) - page.now
  const canAnswer = isOwner && booking.status === 'pending'
  const canCancel = (booking.status === 'pending' && !isOwner) || (booking.status === 'accepted' && startsIn > 0)
  const lateCancel = booking.status === 'accepted' && startsIn < DAY
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${booking.space.lat},${booking.space.lng}`

  return (
    <div className="page page-narrow">
      <Link to={isOwner ? '/bookings' : '/bookings?as=renter'} className="back-link">← My bookings</Link>

      <header className="booking-header">
        <div>
          <h1 className="page-title">{booking.space.title}</h1>
          <p className="hint" style={{ fontSize: 15 }}>
            {isOwner ? 'A booking of your space' : 'Your booking'} · {booking.space.city}
          </p>
        </div>
        <StatusBadge status={booking.status} />
      </header>

      <div className={`booking-status booking-status-${booking.status}`} role="status">
        <Icon name={booking.status === 'pending' ? 'clock' : 'info'} size={20} />
        <p>{statusText(booking, other)}</p>
      </div>

      {(canAnswer || canCancel) && (
        <section className="card section" aria-label="Actions">
          {action === null ? (
            <div className="booking-actions">
              {canAnswer && (
                <>
                  <Button onClick={() => send('accept')} loading={busy}>Accept request</Button>
                  <Button variant="secondary" onClick={() => setAction('decline')} disabled={busy}>Decline</Button>
                </>
              )}
              {canCancel && (
                <Button variant="secondary" onClick={() => setAction('cancel')} disabled={busy}>
                  {booking.status === 'pending' ? 'Cancel request' : 'Cancel booking'}
                </Button>
              )}
            </div>
          ) : (
            <form className="booking-reason" onSubmit={sendReason} noValidate>
              <h2 className="section-title">{action === 'decline' ? 'Decline this request' : 'Cancel this booking'}</h2>
              {action === 'cancel' && lateCancel && (
                <p className="booking-late">
                  It starts in less than 24 hours, so this is a <strong>late cancellation</strong>. It is counted on your
                  public profile{standing ? `, and ${strikeText(standing.strikes + 1)}` : ''}.
                </p>
              )}
              <TextArea
                label={action === 'decline' ? `Why? ${other.fullName} will see this.` : `Why? ${isOwner ? 'The renter' : 'The owner'} will see this.`}
                name="reason"
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                error={reasonError}
              />
              <div className="booking-actions">
                <Button type="submit" variant="danger" loading={busy}>
                  {action === 'decline' ? 'Decline request' : 'Cancel it'}
                </Button>
                <Button variant="ghost" onClick={() => setAction(null)} disabled={busy}>Keep it</Button>
              </div>
            </form>
          )}
          <ErrorMessage message={actionError} />
        </section>
      )}

      {/* Phase 4.A: the renter reviews the space (one review per space) from a completed booking,
          not a timed-out one. The owner sees the renter's review of the space, read only. */}
      {booking.status === 'completed' && !isOwner && <ReviewSection spaceId={booking.space.id} spaceTitle={booking.space.title} />}
      {booking.status === 'completed' && isOwner && booking.review && (
        <section className="card section" aria-label="Review">
          <h2 className="section-title">{other.fullName.split(' ')[0]}'s review</h2>
          <ReviewShown review={booking.review} />
        </section>
      )}

      {/* Phase 4.B: a closed booking can be reported by either side, within 48 h. */}
      {['completed', 'timed_out', 'missed'].includes(booking.status) && (
        <DisputeBox bookingId={booking.id} depositKept={booking.depositKept} />
      )}

      {['accepted', 'in_progress', 'completed', 'timed_out', 'missed'].includes(booking.status) && (
        <section className="card section" aria-label="Check-in and payment">
          <div>
            <h2 className="section-title">Check-in, payment and check-out</h2>
            <p className="hint">You both confirm each step on the day. The times are saved, in case anything goes wrong.</p>
          </div>
          <ConfirmSteps booking={booking} now={page.now} busy={busyStep} onConfirm={confirmStep} onKeepDeposit={keepDeposit} />
          <ErrorMessage message={stepError} />
        </section>
      )}

      <section className="card section">
        <h2 className="section-title">When</h2>
        <dl className="booking-facts">
          <dt>Date</dt>
          <dd>{formatDate(booking.startAt)}</dd>
          <dt>Time</dt>
          <dd>{formatTimeRange(booking.startAt, booking.endAt)} ({booking.hours} {booking.hours === 1 ? 'hour' : 'hours'}, Sulaimani time)</dd>
          <dt>People</dt>
          <dd>{booking.attendees}</dd>
          {booking.purpose && (
            <>
              <dt>Purpose</dt>
              <dd>{booking.purpose}</dd>
            </>
          )}
        </dl>
      </section>

      <section className="card section">
        <h2 className="section-title">Price</h2>
        <dl className="booking-facts">
          <dt>Total</dt>
          <dd><strong>{formatPrice(booking.totalPriceIqd)}</strong></dd>
          <dt>Deposit</dt>
          <dd>{booking.depositIqd ? `${formatPrice(booking.depositIqd)}, paid at check-in and returned after check-out` : 'No deposit'}</dd>
          <dt>Payment</dt>
          <dd>In cash, at the {booking.paymentTiming === 'end' ? 'end' : 'start'} of the booking</dd>
        </dl>
      </section>

      <section className="card section">
        <h2 className="section-title">Where</h2>
        <dl className="booking-facts">
          {booking.space.addressText && (
            <>
              <dt>Address</dt>
              <dd>{booking.space.addressText}, {booking.space.city}</dd>
            </>
          )}
          {booking.space.landmark && (
            <>
              <dt>Landmark</dt>
              <dd>{booking.space.landmark}</dd>
            </>
          )}
        </dl>
        <div className="booking-actions">
          <a href={googleMapsUrl} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
            <Icon name="map" size={16} />
            Open in Google Maps
          </a>
          <Link to={`/spaces/${booking.space.id}`} className="btn btn-ghost btn-sm">See the space</Link>
        </div>
      </section>

      <section className="card section">
        <h2 className="section-title">{isOwner ? 'Renter' : 'Your host'}</h2>
        <div className="booking-person">
          <Avatar user={other} size={52} />
          <div className="booking-person-text">
            <strong>{other.fullName}</strong>
            {/* Only the owner gets the renter's phone; the owner's phone is never shown (PLAN.md §0). */}
            {isOwner && other.phone && <a href={`tel:${other.phone}`}>{formatPhone(other.phone)}</a>}
            {!isOwner && <span className="hint">Use the chat to reach your host.</span>}
          </div>
          <div className="booking-person-actions">
            {isOwner ? (
              <MessageButton spaceId={booking.space.id} renterId={booking.renter.id} label="Message the renter" />
            ) : (
              <MessageButton spaceId={booking.space.id} label="Message your host" />
            )}
            <Link to={`/users/${other.id}`} className="btn btn-ghost btn-sm">View profile</Link>
          </div>
        </div>
      </section>

      <p className="hint">
        Booked {formatDate(booking.createdAt)}, {formatTime(booking.createdAt)}
        {booking.requiresApproval ? ' as a request.' : ' with instant booking.'}
      </p>
    </div>
  )
}

// What the next strike means (Phase 4.C): warnings for 1–3, a 7-day booking block on the 4th.
function strikeText(next) {
  if (next >= 4) return "it is your 4th strike: you won't be able to book or take bookings for 7 days"
  const nth = ['1st', '2nd', '3rd'][next - 1]
  return `it is your ${nth} strike (a warning; the 4th blocks booking for 7 days)`
}

// The sentence under the title: what the status means for this person.
function statusText(booking, other) {
  const isOwner = booking.myRole === 'owner'
  const when = (iso) => `${formatDate(iso)}, ${formatTime(iso)}`
  switch (booking.status) {
    case 'pending':
      return isOwner
        ? `${other.fullName} wants to book. Answer by ${when(booking.expiresAt)}, or the request expires.`
        : `Waiting for ${other.fullName} to answer, until ${when(booking.expiresAt)}. The hours aren't held for you until then.`
    case 'accepted':
      if (isOwner) return `Confirmed. ${other.fullName} is coming on ${when(booking.startAt)}.`
      return booking.requiresApproval
        ? `${other.fullName} accepted your request. See you on ${when(booking.startAt)}.`
        : `You're booked. See you on ${when(booking.startAt)}.`
    case 'declined':
      return `Declined${booking.declineReason ? `: “${booking.declineReason}”` : '.'}`
    case 'expired':
      return isOwner ? 'This request expired before you answered it.' : `${other.fullName} didn't answer in time, so the request expired.`
    case 'cancelled': {
      const byMe = booking.cancelledBy === booking.myRole
      const who = byMe ? 'You' : booking.cancelledBy === 'owner' ? 'The owner' : 'The renter'
      const late = booking.isLateCancellation ? ' This was a late cancellation (less than 24 hours before the start).' : ''
      return `${who} cancelled${booking.cancelReason ? `: “${booking.cancelReason}”` : '.'}${late}`
    }
    case 'in_progress':
      return `Happening now, until ${formatTime(booking.endAt)}. Confirm the payment, then check out below.`
    case 'completed':
      return 'Completed. Thanks for using RoomBnB!'
    case 'timed_out':
      return 'Nobody checked out within 2 hours of the end, so this booking was closed automatically. The steps below show what was confirmed.'
    case 'missed':
      return "You didn't both check in before the end, so this booking was marked as missed."
    default:
      return ''
  }
}
