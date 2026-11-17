import { useContext, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthContext } from '../../../contexts/AuthContext'
import apiCall from '../../../utils/apiCall'
import { MAX_DAYS_AHEAD, addDays, formatDate, formatPrice, formatTime, sulaimaniDate, toUtcIso } from '../../../utils/format'
import { minutesOf, timeOf } from '../../../utils/time'
import Button from '../form/Button'
import ErrorMessage from '../display/ErrorMessage'
import Icon from '../display/Icon'
import Input from '../form/Input'
import Select from '../form/Select'
import TextArea from '../form/TextArea'
import './BookingPanel.css'

const HOUR = 3600000

// FR-12: book a space from its details page (inside the price box).
//   <BookingPanel space={space} />   (the answer of GET /spaces/:id)
// The renter picks a date, a length and one of the free start times, then sees the price
// (POST /bookings/quote) and books (POST /bookings). An instant-booking space is confirmed at once;
// otherwise the booking is a request the owner answers within 12 hours (PLAN.md, Phase 3.A).
export default function BookingPanel({ space }) {
  const { user, standing } = useContext(AuthContext)
  const navigate = useNavigate()
  const today = sulaimaniDate()
  const instant = !space.requiresApproval

  const [date, setDate] = useState('')
  const [hours, setHours] = useState(String(space.minHours))
  const [startTime, setStartTime] = useState('')
  const [attendees, setAttendees] = useState('1')
  const [purpose, setPurpose] = useState('')
  const [reload, setReload] = useState(0) // bumped to load the free times again (after a 409)

  // The free half hours of the chosen day and the next (a booking may run past midnight).
  // `key` says which day they belong to; while it differs, they are loading.
  const [calendar, setCalendar] = useState({ key: null, slots: [], error: '' })
  const [quote, setQuote] = useState({ key: null, data: null, error: '' })
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})

  const calendarKey = date ? `${date}/${reload}` : null
  useEffect(() => {
    if (!calendarKey) return
    let outdated = false
    apiCall('get', `/spaces/${space.id}/calendar`, null, { from: calendarKey.split('/')[0], days: 2 })
      .then((data) => {
        if (!outdated) setCalendar({ key: calendarKey, slots: data.days.flatMap((day) => day.slots), error: '' })
      })
      .catch((err) => {
        if (!outdated) setCalendar({ key: calendarKey, slots: [], error: err.message })
      })
    return () => {
      outdated = true
    }
  }, [space.id, calendarKey])

  const calendarLoading = calendarKey !== null && calendar.key !== calendarKey
  const freeStarts = calendarKey && !calendarLoading ? startsThatFit(calendar.slots, Number(hours)) : []
  // A start chosen earlier no longer counts if it doesn't fit the new date or length.
  const start = freeStarts.includes(startTime) ? startTime : ''
  const startAt = start ? toUtcIso(date, start) : null
  const endAt = startAt ? new Date(Date.parse(startAt) + Number(hours) * HOUR).toISOString() : null

  const quoteKey = startAt ? `${startAt}/${endAt}` : null
  useEffect(() => {
    if (!quoteKey) return
    let outdated = false
    const [from, to] = quoteKey.split('/')
    apiCall('post', '/bookings/quote', { spaceId: space.id, startAt: from, endAt: to })
      .then((data) => {
        if (!outdated) setQuote({ key: quoteKey, data, error: '' })
      })
      .catch((err) => {
        if (!outdated) setQuote({ key: quoteKey, data: null, error: err.message })
      })
    return () => {
      outdated = true
    }
  }, [space.id, quoteKey])

  const shownQuote = quote.key === quoteKey ? quote : null // never the price of an older choice
  const canBook = Boolean(shownQuote && shownQuote.data && shownQuote.data.available)

  async function book(event) {
    event.preventDefault()
    setSending(true)
    setSendError('')
    setFieldErrors({})
    try {
      const data = await apiCall('post', '/bookings', {
        spaceId: space.id,
        startAt,
        endAt,
        attendees: Number(attendees),
        purpose: purpose.trim(),
      })
      navigate(`/bookings/${data.booking.id}`)
    } catch (err) {
      setSendError(err.message)
      setFieldErrors(err.fields)
      if (err.status === 409) setReload(reload + 1) // someone else took the hours: show what is still free
      setSending(false)
    }
  }

  const kind = (
    <p className="booking-kind">
      <Icon name={instant ? 'check' : 'clock'} size={18} />
      {instant ? 'Instant booking: confirmed as soon as you book.' : 'The owner approves each request, within 12 hours.'}
    </p>
  )

  if (!user) {
    return (
      <div className="booking-panel">
        {kind}
        <Link to="/login" className="btn btn-primary btn-full">Log in to book</Link>
        <p className="hint" style={{ textAlign: 'center' }}>
          New here? <Link to="/register">Create an account</Link>
        </p>
      </div>
    )
  }
  if (user.id === space.owner.id) {
    return (
      <div className="booking-panel">
        <p className="hint">This is your space, so you can't book it.</p>
        <Link to={`/host/spaces/${space.id}/edit`} className="btn btn-secondary btn-full">Edit your space</Link>
      </div>
    )
  }
  if (!user.emailVerified) {
    return (
      <div className="booking-panel">
        {kind}
        <Button fullWidth disabled>{instant ? 'Book now' : 'Send request'}</Button>
        <p className="hint">Confirm your email address to book. The link is in the email we sent you.</p>
      </div>
    )
  }
  // Phase 4.C: blocked from booking (4 strikes or a suspension); the banner says until when.
  if (standing && standing.blocked) {
    return (
      <div className="booking-panel">
        {kind}
        <Button fullWidth disabled>{instant ? 'Book now' : 'Send request'}</Button>
        <p className="hint">
          You can't book until {formatDate(standing.bookingBlockedUntil)}, {formatTime(standing.bookingBlockedUntil)}.
        </p>
      </div>
    )
  }

  const hourOptions = []
  for (let h = space.minHours; h <= space.maxHours; h += 1) {
    hourOptions.push({ value: String(h), label: h === 1 ? '1 hour' : `${h} hours` })
  }
  let startHint = ''
  if (!date) startHint = 'Choose a date first.'
  else if (calendarLoading) startHint = 'Finding the free times…'
  else if (!calendar.error && freeStarts.length === 0) startHint = `No free ${hours}-hour slot on this day. Try another day or a shorter time.`

  return (
    <form className="booking-panel" onSubmit={book} noValidate aria-label="Book this space">
      {kind}
      <div className="booking-panel-row">
        <Input
          label="Date"
          name="bookingDate"
          type="date"
          min={today}
          max={addDays(today, MAX_DAYS_AHEAD)}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <Select label="For" name="bookingHours" options={hourOptions} value={hours} onChange={(e) => setHours(e.target.value)} />
      </div>
      <Select
        label="Start time"
        name="bookingStart"
        placeholder={freeStarts.length > 0 ? 'Choose a free time' : '—'}
        options={freeStarts.map((t) => ({ value: t, label: `${t} – ${endTime(t, Number(hours))}` }))}
        value={start}
        onChange={(e) => setStartTime(e.target.value)}
        disabled={freeStarts.length === 0}
        hint={startHint}
        error={fieldErrors.startAt}
      />
      <ErrorMessage message={calendar.key === calendarKey ? calendar.error : ''} />

      <Input
        label="People"
        name="attendees"
        type="number"
        min="1"
        max={space.capacity}
        value={attendees}
        onChange={(e) => setAttendees(e.target.value)}
        error={fieldErrors.attendees}
        hint={`Up to ${space.capacity}.`}
      />
      <TextArea
        label="What is it for? (optional)"
        name="purpose"
        rows={2}
        maxLength={300}
        value={purpose}
        onChange={(e) => setPurpose(e.target.value)}
        error={fieldErrors.purpose}
      />

      {shownQuote && shownQuote.data && (
        <div className="booking-quote" aria-live="polite">
          <div>
            <span>{shownQuote.data.hours} {shownQuote.data.hours === 1 ? 'hour' : 'hours'} × {formatPrice(space.hourlyPriceIqd)}</span>
            <strong>{formatPrice(shownQuote.data.totalPriceIqd)}</strong>
          </div>
          {shownQuote.data.depositIqd > 0 && (
            <div className="hint">
              <span>Deposit, returned after check-out</span>
              <span>{formatPrice(shownQuote.data.depositIqd)}</span>
            </div>
          )}
          {!shownQuote.data.available && <p className="field-error">{shownQuote.data.reason}</p>}
        </div>
      )}
      <ErrorMessage message={shownQuote ? shownQuote.error : ''} />
      <ErrorMessage message={sendError} />

      <Button type="submit" fullWidth loading={sending} disabled={!canBook}>
        {instant ? 'Book now' : 'Send request'}
      </Button>
      <p className="hint" style={{ textAlign: 'center' }}>
        {instant ? 'You pay the owner in cash, as shown above.' : "You won't pay anything until the owner accepts."}
      </p>
    </form>
  )
}

// The start times ("17:00") on the first day where `hours` hours in a row are free.
// `slots` has the 48 half hours of the chosen day followed by the 48 of the next day.
function startsThatFit(slots, hours) {
  const starts = []
  for (let i = 0; i < 48; i += 1) {
    const run = slots.slice(i, i + hours * 2)
    if (run.length === hours * 2 && run.every((slot) => slot.status === 'free')) starts.push(timeOf(i * 30))
  }
  return starts
}

// ("23:00", 2) -> "01:00"
function endTime(start, hours) {
  return timeOf((minutesOf(start) + hours * 60) % 1440)
}
