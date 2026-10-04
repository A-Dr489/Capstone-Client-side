import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import apiCall from '../../utils/apiCall'
import { formatDate, formatTime, formatTimeRange, sulaimaniDate, toUtcIso } from '../../utils/format'
import Button from '../../components/ui/Button'
import ErrorMessage from '../../components/ui/ErrorMessage'
import Icon from '../../components/ui/Icon'
import Input from '../../components/ui/Input'
import Select from '../../components/ui/Select'
import Spinner from '../../components/ui/Spinner'
import StatusBadge from '../../components/ui/StatusBadge'
import './SpaceAvailabilityPage.css'

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

// "00:00", "00:30" … "24:00": times go in 30-minute steps and never cross midnight.
// (Bookings last whole hours but may start on :00 or :30; see PLAN.md decision 1.)
const TIMES = Array.from({ length: 49 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
const START_OPTIONS = TIMES.slice(0, 48).map((t) => ({ value: t, label: t }))
const END_OPTIONS = TIMES.slice(1).map((t) => ({ value: t, label: t }))

const MIN_HOUR_OPTIONS = Array.from({ length: 12 }, (_, i) => hoursOption(i + 1))
const MAX_HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => hoursOption(i + 1))
const NOTICE_OPTIONS = [0, 1, 2, 3, 6, 12, 24, 48].map((h) => ({
  value: String(h),
  label: h === 0 ? 'No notice (up to the start)' : `${h} ${h === 1 ? 'hour' : 'hours'} before the start`,
}))
const BUFFER_OPTIONS = [
  { value: '0', label: 'No buffer' },
  { value: '30', label: '30 minutes' },
  { value: '60', label: '1 hour' },
]

function hoursOption(h) {
  return { value: String(h), label: `${h} ${h === 1 ? 'hour' : 'hours'}` }
}

// "17:30" -> 1050 (minutes after midnight); "24:00" -> 1440
function minutesOf(time) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
}

// 1170 -> "19:30"
function timeOf(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

function rangesOverlap(a, b) {
  return minutesOf(a.startTime) < minutesOf(b.endTime) && minutesOf(b.startTime) < minutesOf(a.endTime)
}

// The weekly hours as the API stores them: only open days, one entry per range.
function daysToRules(days) {
  return days.flatMap((d, day) => (d.open ? d.ranges.map((r) => ({ dayOfWeek: day, ...r })) : []))
}

// "2026-10-18" -> 0 (Sunday) … 6 (Saturday). Noon in Sulaimani is the same date in UTC.
function dayOfWeek(date) {
  return new Date(`${date}T12:00:00+03:00`).getUTCDay()
}

// The API's rules -> one entry per day: { open, ranges: [{ startTime, endTime }] }, ranges sorted.
function rulesToDays(rules) {
  return DAY_NAMES.map((_, day) => {
    const ranges = rules
      .filter((r) => r.dayOfWeek === day)
      .map(({ startTime, endTime }) => ({ startTime, endTime }))
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
    return { open: ranges.length > 0, ranges }
  })
}

// The sentence in the blue box under the buffer, worked out for the chosen buffer.
// Bookings can start on :00 or :30, so the next booking starts right when the buffer ends.
function bufferExample(bufferMinutes) {
  if (bufferMinutes === 0) return 'Example: after a booking from 17:00 to 19:00, the next booking can start at 19:00.'
  const until = timeOf(19 * 60 + bufferMinutes)
  return `Example: a booking from 17:00 to 19:00 keeps the room blocked until ${until}, so the next booking can start at ${until}.`
}

// How an exception's time is shown: one day or a range of days, "All day" or the hours.
function describeException(exception) {
  const allDay = formatTime(exception.startsAt) === '00:00' && formatTime(exception.endsAt) === '00:00'
  const firstDay = formatDate(exception.startsAt)
  if (!allDay) return { dates: firstDay, hours: formatTimeRange(exception.startsAt, exception.endsAt) }
  // An all-day period ends at midnight, so the last day is the day before the end.
  const lastDay = formatDate(new Date(new Date(exception.endsAt).getTime() - 1).toISOString())
  return { dates: firstDay === lastDay ? firstDay : `${firstDay} – ${lastDay}`, hours: 'All day' }
}

const emptyExceptionForm = { kind: 'blocked', startDate: '', endDate: '', startTime: 'all', endTime: '24:00', note: '' }

// FR-08: weekly opening hours, blocked dates / extra hours, and the booking rules
// (shortest/longest booking, advance notice, buffer). All times are Sulaimani time.
// Weekly hours and booking rules are saved with "Save availability"; blocked dates and
// extra hours are saved as soon as they are added or removed.
export default function SpaceAvailabilityPage() {
  const { id } = useParams()
  const [space, setSpace] = useState(null)
  const [loadError, setLoadError] = useState('')

  // Weekly hours + booking rules (saved together)
  const [days, setDays] = useState(null)
  const [adding, setAdding] = useState(null) // { day, startTime, endTime, error } while a day's add row is open
  const [bookingRules, setBookingRules] = useState(null)
  const [dayErrors, setDayErrors] = useState({})
  const [ruleErrors, setRuleErrors] = useState({})
  const [saved, setSaved] = useState(null) // { rules, bookingRules } as last loaded or saved
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')

  // Blocked dates and extra hours (saved one by one)
  const [exceptions, setExceptions] = useState([])
  const [exceptionForm, setExceptionForm] = useState(emptyExceptionForm)
  const [exceptionErrors, setExceptionErrors] = useState({})
  const [exceptionError, setExceptionError] = useState('')
  const [exceptionBusy, setExceptionBusy] = useState(false)

  useEffect(() => {
    Promise.all([
      apiCall('get', `/spaces/${id}/manage`),
      apiCall('get', `/spaces/${id}/availability-rules`),
      apiCall('get', `/spaces/${id}/exceptions`),
    ])
      .then(([spaceData, rulesData, exceptionData]) => {
        const s = spaceData.space
        const loadedDays = rulesToDays(rulesData.rules)
        const loadedRules = {
          minHours: String(s.minHours),
          maxHours: String(s.maxHours),
          advanceNoticeHours: String(s.advanceNoticeHours),
          bufferMinutes: String(s.bufferMinutes),
        }
        setSpace(s)
        setDays(loadedDays)
        setBookingRules(loadedRules)
        setSaved({ rules: daysToRules(loadedDays), bookingRules: loadedRules })
        setExceptions(exceptionData.items)
      })
      .catch((err) => setLoadError(err.message))
  }, [id])

  if (loadError) {
    return (
      <div className="page page-narrow">
        <Link to="/host" className="back-link">← Your spaces</Link>
        <ErrorMessage message={loadError} />
      </div>
    )
  }
  if (!days) return <Spinner />

  // Unsaved = what would be saved differs from what was last saved. Changing something and
  // changing it back counts as no change, so Save stays disabled.
  const unsaved = JSON.stringify({ rules: daysToRules(days), bookingRules }) !== JSON.stringify(saved)

  // ---------- Weekly hours ----------
  function changeDays(newDays) {
    setDays(newDays)
    setSaveMessage('')
  }

  function toggleOpen(day) {
    changeDays(days.map((d, i) => (i === day ? { ...d, open: !d.open } : d)))
    if (adding && adding.day === day) setAdding(null)
  }

  function removeRange(day, range) {
    changeDays(days.map((d, i) => (i === day ? { ...d, ranges: d.ranges.filter((r) => r !== range) } : d)))
  }

  function addRange() {
    const { day, startTime, endTime } = adding
    if (minutesOf(endTime) <= minutesOf(startTime)) {
      setAdding({ ...adding, error: 'The end must be after the start.' })
      return
    }
    if (minutesOf(endTime) - minutesOf(startTime) < 60) {
      setAdding({ ...adding, error: 'Open for at least 1 hour, since bookings last whole hours.' })
      return
    }
    if (days[day].ranges.some((r) => rangesOverlap(r, { startTime, endTime }))) {
      setAdding({ ...adding, error: 'These hours overlap hours you already added for this day.' })
      return
    }
    const ranges = [...days[day].ranges, { startTime, endTime }].sort((a, b) => a.startTime.localeCompare(b.startTime))
    changeDays(days.map((d, i) => (i === day ? { ...d, ranges } : d)))
    setDayErrors({ ...dayErrors, [day]: '' })
    setAdding(null)
  }

  function changeRule(event) {
    setBookingRules({ ...bookingRules, [event.target.name]: event.target.value })
    setSaveMessage('')
  }

  async function saveAvailability() {
    // An open day needs at least one range; the shortest booking can't be longer than the longest.
    const foundDayErrors = {}
    days.forEach((d, day) => {
      if (d.open && d.ranges.length === 0) foundDayErrors[day] = 'Add hours, or untick Open.'
    })
    const foundRuleErrors = {}
    if (Number(bookingRules.minHours) > Number(bookingRules.maxHours)) {
      foundRuleErrors.maxHours = "The longest booking can't be shorter than the shortest."
    }
    setDayErrors(foundDayErrors)
    setRuleErrors(foundRuleErrors)
    setSaveError('')
    setSaveMessage('')
    if (Object.keys(foundDayErrors).length > 0 || Object.keys(foundRuleErrors).length > 0) {
      setSaveError('Fix the highlighted parts, then save again.')
      return
    }

    const rules = daysToRules(days)
    setSaving(true)
    try {
      await apiCall('put', `/spaces/${id}/availability-rules`, { rules })
      await apiCall('patch', `/spaces/${id}`, {
        minHours: Number(bookingRules.minHours),
        maxHours: Number(bookingRules.maxHours),
        advanceNoticeHours: Number(bookingRules.advanceNoticeHours),
        bufferMinutes: Number(bookingRules.bufferMinutes),
      })
      setSaved({ rules, bookingRules })
      setSaveMessage('Availability saved.')
    } catch (err) {
      setSaveError(err.message)
      setRuleErrors(err.fields)
    }
    setSaving(false)
  }

  // ---------- Blocked dates and extra hours ----------
  const isRange = exceptionForm.kind === 'blocked' && exceptionForm.endDate && exceptionForm.endDate !== exceptionForm.startDate
  const allDay = isRange || exceptionForm.startTime === 'all'

  function changeException(event) {
    const { name, value } = event.target
    const next = { ...exceptionForm, [name]: value }
    if (name === 'kind' && value === 'extra') next.endDate = '' // extra hours are always one day
    setExceptionForm(next)
  }

  async function addException(event) {
    event.preventDefault()
    const { kind, startDate, startTime, endTime, note } = exceptionForm
    const endDate = kind === 'blocked' && exceptionForm.endDate ? exceptionForm.endDate : startDate
    const found = {}
    if (!startDate) found.startDate = 'Choose a date.'
    else if (startDate < sulaimaniDate()) found.startDate = "This date has passed."
    if (startDate && endDate < startDate) found.endDate = "The end date can't be before the start date."
    if (!allDay && minutesOf(endTime) <= minutesOf(startTime)) found.endTime = 'The end must be after the start.'
    setExceptionErrors(found)
    setExceptionError('')
    if (Object.keys(found).length > 0) return

    const body = {
      kind,
      startsAt: allDay ? toUtcIso(startDate, '00:00') : toUtcIso(startDate, startTime),
      endsAt: allDay ? toUtcIso(endDate, '24:00') : toUtcIso(startDate, endTime),
      note: note.trim(),
    }

    // No two periods may overlap (this also stops the same day being blocked twice).
    const clash = exceptions.find((e) => e.startsAt < body.endsAt && body.startsAt < e.endsAt)
    if (clash) {
      const { dates, hours } = describeException(clash)
      const name = clash.kind === 'blocked' ? 'a blocked period' : 'extra hours'
      setExceptionError(`This overlaps ${name} you already added (${dates}, ${hours}). Remove that one first, or choose other times.`)
      return
    }

    // Extra hours only make sense when the space is normally closed, so they may not touch the
    // saved weekly hours of that day.
    if (kind === 'extra') {
      const weekday = dayOfWeek(startDate)
      const extra = allDay ? { startTime: '00:00', endTime: '24:00' } : { startTime, endTime }
      const normal = saved.rules.filter((r) => r.dayOfWeek === weekday)
      if (normal.some((r) => rangesOverlap(r, extra))) {
        const normalHours = normal.map((r) => `${r.startTime} – ${r.endTime}`).join(' and ')
        setExceptionErrors({
          endTime: `${DAY_NAMES[weekday]} is normally open ${normalHours}. Extra hours must be outside these times.`,
        })
        return
      }
    }
    setExceptionBusy(true)
    try {
      const data = await apiCall('post', `/spaces/${id}/exceptions`, body)
      setExceptions([...exceptions, data.exception].sort((a, b) => a.startsAt.localeCompare(b.startsAt)))
      setExceptionForm({ ...emptyExceptionForm, kind })
    } catch (err) {
      setExceptionError(err.message)
    }
    setExceptionBusy(false)
  }

  async function removeException(exception) {
    setExceptionError('')
    setExceptionBusy(true)
    try {
      await apiCall('delete', `/spaces/${id}/exceptions/${exception.id}`)
      setExceptions(exceptions.filter((e) => e.id !== exception.id))
    } catch (err) {
      setExceptionError(err.message)
    }
    setExceptionBusy(false)
  }

  // Only periods that haven't ended yet are worth showing.
  const now = new Date().toISOString()
  const upcoming = exceptions.filter((e) => e.endsAt > now)

  const saveBar = (
    <div className="availability-save">
      {unsaved ? <span className="hint">You have unsaved changes.</span> : <span className="hint">No unsaved changes.</span>}
      <Button onClick={saveAvailability} loading={saving} disabled={!unsaved}>Save availability</Button>
    </div>
  )

  return (
    <div className="page">
      <div className="availability-header">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Link to="/host" className="back-link">← {space.title}</Link>
          <h1 className="page-title">Availability</h1>
          <p className="hint" style={{ fontSize: 15 }}>
            Renters can only request hours inside these times. All times are Sulaimani time. Changes apply to new
            requests only.
          </p>
        </div>
        <div className="availability-save-top">{saveBar}</div>
      </div>

      <ErrorMessage message={saveError} />
      {saveMessage && <p className="success-message" role="status">{saveMessage}</p>}

      <div className="availability-layout">
        {/* Weekly hours */}
        <section className="card section availability-weekly">
          <div>
            <h2 className="section-title">Weekly hours</h2>
            <p className="hint">
              Times go in 30-minute steps and end at midnight (24:00) at the latest. Bookings last whole hours and can
              start on the hour or the half hour.
            </p>
          </div>
          <div>
            {days.map((d, day) => (
              <div key={DAY_NAMES[day]} className="availability-day">
                <span className="availability-day-name">{DAY_NAMES[day]}</span>
                <label className="availability-open">
                  <input type="checkbox" checked={d.open} onChange={() => toggleOpen(day)} aria-label={`${DAY_NAMES[day]} open`} />
                  Open
                </label>

                <div className="availability-day-hours">
                  {!d.open && <span className="availability-closed">Closed all day</span>}
                  {d.open && (
                    <div className="availability-chips">
                      {d.ranges.map((range) => (
                        <span key={range.startTime} className="feature-chip">
                          {range.startTime} – {range.endTime}
                          <button
                            type="button"
                            aria-label={`Remove ${DAY_NAMES[day]} ${range.startTime} to ${range.endTime}`}
                            onClick={() => removeRange(day, range)}
                          >
                            <Icon name="close" size={14} strokeWidth={2.5} />
                          </button>
                        </span>
                      ))}
                      {(!adding || adding.day !== day) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Add hours on ${DAY_NAMES[day]}`}
                          onClick={() => setAdding({ day, startTime: '09:00', endTime: '17:00', error: '' })}
                        >
                          + Add hours
                        </Button>
                      )}
                    </div>
                  )}

                  {adding && adding.day === day && (
                    <div className="availability-add-row">
                      <Select
                        label="From"
                        id={`from-${day}`}
                        name="startTime"
                        options={START_OPTIONS}
                        value={adding.startTime}
                        onChange={(e) => setAdding({ ...adding, startTime: e.target.value, error: '' })}
                      />
                      <Select
                        label="To"
                        id={`to-${day}`}
                        name="endTime"
                        options={END_OPTIONS}
                        value={adding.endTime}
                        onChange={(e) => setAdding({ ...adding, endTime: e.target.value, error: '' })}
                      />
                      <div className="availability-add-buttons">
                        <Button size="sm" onClick={addRange}>Add</Button>
                        <Button variant="ghost" size="sm" onClick={() => setAdding(null)}>Cancel</Button>
                      </div>
                      {adding.error && <span className="field-error availability-add-error">{adding.error}</span>}
                    </div>
                  )}
                  {dayErrors[day] && <span className="field-error">{dayErrors[day]}</span>}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Booking rules */}
        <aside className="card section availability-rules">
          <h2 className="section-title">Booking rules</h2>
          <Select label="Shortest booking" name="minHours" options={MIN_HOUR_OPTIONS} value={bookingRules.minHours} onChange={changeRule} />
          <Select
            label="Longest booking"
            name="maxHours"
            options={MAX_HOUR_OPTIONS}
            value={bookingRules.maxHours}
            onChange={changeRule}
            error={ruleErrors.maxHours}
          />
          <Select
            label="Advance notice"
            name="advanceNoticeHours"
            options={NOTICE_OPTIONS}
            value={bookingRules.advanceNoticeHours}
            onChange={changeRule}
            hint="How soon before the start a renter can still request."
          />
          <Select
            label="Buffer between bookings"
            name="bufferMinutes"
            options={BUFFER_OPTIONS}
            value={bookingRules.bufferMinutes}
            onChange={changeRule}
            hint="Time kept free after each booking for cleaning and setup. It doesn't change your opening hours: it is applied to the bookings themselves, so renters can't book it."
          />
          <div className="info-box">
            <Icon name="info" size={20} color="var(--navy)" />
            <p>{bufferExample(Number(bookingRules.bufferMinutes))}</p>
          </div>
        </aside>

        {/* Blocked dates and extra hours */}
        <section className="card section availability-exceptions">
          <div>
            <h2 className="section-title">Blocked dates and extra hours</h2>
            <p className="hint">
              Close the space when it's normally open, or open it at a time it's normally closed. These are saved as
              soon as you add or remove them.
            </p>
          </div>

          {upcoming.length === 0 ? (
            <p className="hint" style={{ fontSize: 15 }}>No blocked dates or extra hours coming up.</p>
          ) : (
            <div>
              {upcoming.map((exception) => {
                const { dates, hours } = describeException(exception)
                return (
                  <div key={exception.id} className="exception-row">
                    <StatusBadge status={exception.kind} />
                    <strong className="exception-dates">{dates}</strong>
                    <span className="exception-hours">{hours}</span>
                    <span className="exception-note">{exception.note}</span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => removeException(exception)}
                      disabled={exceptionBusy}
                      aria-label={`Remove ${exception.kind === 'blocked' ? 'blocked' : 'extra hours'} ${dates}`}
                    >
                      Remove
                    </Button>
                  </div>
                )
              })}
            </div>
          )}

          <form className="exception-form" onSubmit={addException} noValidate>
            <Select
              label="Type"
              name="kind"
              options={[
                { value: 'blocked', label: 'Blocked' },
                { value: 'extra', label: 'Extra hours' },
              ]}
              value={exceptionForm.kind}
              onChange={changeException}
            />
            <Input
              label={exceptionForm.kind === 'blocked' ? 'From date' : 'Date'}
              name="startDate"
              type="date"
              min={sulaimaniDate()}
              value={exceptionForm.startDate}
              onChange={changeException}
              error={exceptionErrors.startDate}
            />
            {exceptionForm.kind === 'blocked' && (
              <Input
                label="To date (optional)"
                name="endDate"
                type="date"
                min={exceptionForm.startDate || sulaimaniDate()}
                value={exceptionForm.endDate}
                onChange={changeException}
                error={exceptionErrors.endDate}
              />
            )}
            <Select
              label="From"
              id="exceptionStart"
              name="startTime"
              options={[{ value: 'all', label: 'All day' }, ...START_OPTIONS]}
              value={allDay ? 'all' : exceptionForm.startTime}
              onChange={changeException}
              disabled={isRange}
              hint={isRange ? 'Several days are always whole days.' : undefined}
            />
            <Select
              label="To"
              id="exceptionEnd"
              name="endTime"
              options={END_OPTIONS}
              value={exceptionForm.endTime}
              onChange={changeException}
              disabled={allDay}
              error={exceptionErrors.endTime}
            />
            <Input
              label="Note (optional)"
              name="note"
              placeholder="Only you can see this"
              value={exceptionForm.note}
              onChange={changeException}
            />
            <Button type="submit" variant="secondary" loading={exceptionBusy}>Add</Button>
          </form>
          <ErrorMessage message={exceptionError} />
        </section>
      </div>

      <div className="availability-save-bottom">{saveBar}</div>
    </div>
  )
}
