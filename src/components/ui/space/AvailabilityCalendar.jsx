import { useEffect, useState } from 'react'
import apiCall from '../../../utils/apiCall'
import { formatShortDate, sulaimaniDate, toUtcIso } from '../../../utils/format'
import { timeOf } from '../../../utils/time'
import ErrorMessage from '../display/ErrorMessage'
import Icon from '../display/Icon'
import Spinner from '../display/Spinner'
import './AvailabilityCalendar.css'

const STATUS_TEXT = { free: 'Free', booked: 'Booked', closed: 'Closed' }
// How many weeks after the current one "Next week" can reach. Bookings that far ahead
// aren't offered, so the calendar doesn't suggest them (the backend applies the same limit in Sprint 3).
const MAX_WEEKS_AHEAD = 4

// FR-11: a week of a space's hours, half an hour per row, one column per day (Sulaimani time).
//   <AvailabilityCalendar spaceId={space.id} />
// The backend works out every slot (GET /spaces/:id/calendar), so this only draws it:
// free (can be booked), booked (a booking or the break after one), closed (not open, or already past).
// Only the hours that are open on at least one day of the week are drawn, so the table stays short.
export default function AvailabilityCalendar({ spaceId }) {
  const today = sulaimaniDate()
  const [from, setFrom] = useState(today) // the first day shown
  // `from` says which week the days belong to; while it differs, the new week is loading.
  const [calendar, setCalendar] = useState({ from: null, days: [], error: '' })

  useEffect(() => {
    let outdated = false
    apiCall('get', `/spaces/${spaceId}/calendar`, null, { from, days: 7 })
      .then((data) => {
        if (!outdated) setCalendar({ from, days: data.days, error: '' })
      })
      .catch((err) => {
        if (!outdated) setCalendar({ from, days: [], error: err.message })
      })
    return () => {
      outdated = true
    }
  }, [spaceId, from])

  const loading = calendar.from !== from
  const lastWeek = from >= addDays(today, MAX_WEEKS_AHEAD * 7)
  const days = calendar.days
  const rows = openRows(days)

  return (
    <div className="calendar">
      <div className="calendar-head">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setFrom(addDays(from, -7))}
          disabled={from <= today || loading}
        >
          <Icon name="chevronLeft" size={16} />
          Previous week
        </button>
        <strong className="calendar-range">
          {dayLabel(from)} – {dayLabel(addDays(from, 6))}
        </strong>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setFrom(addDays(from, 7))}
          disabled={lastWeek || loading}
        >
          Next week
          <Icon name="chevronRight" size={16} />
        </button>
      </div>

      {lastWeek && (
        <p className="hint">You can see up to {MAX_WEEKS_AHEAD + 1} weeks ahead, the furthest a booking can be made.</p>
      )}
      <ErrorMessage message={calendar.error} />
      {loading && <Spinner text="Loading the calendar…" />}

      {!loading && !calendar.error && rows.length === 0 && (
        <p className="hint" style={{ fontSize: 15 }}>The space isn't open on any of these days. Try the next week.</p>
      )}

      {!loading && rows.length > 0 && (
        <>
          <div className="calendar-scroll">
            <table className="calendar-table">
              <caption className="sr-only">Free and booked hours from {dayLabel(from)} to {dayLabel(addDays(from, 6))}</caption>
              <thead>
                <tr>
                  <th scope="col"><span className="sr-only">Time</span></th>
                  {days.map((day) => {
                    const [weekday, number] = dayLabel(day.date).split(' ')
                    return (
                      <th key={day.date} scope="col" className={day.date === today ? 'calendar-today' : undefined}>
                        <span className="calendar-weekday">{weekday}</span>
                        <span className="calendar-daynum">{number}</span>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row} className={row % 2 === 0 ? 'calendar-hour' : undefined}>
                    <th scope="row">{row % 2 === 0 ? timeOf(row * 30) : <span className="sr-only">{timeOf(row * 30)}</span>}</th>
                    {days.map((day) => {
                      const status = day.slots[row].status
                      const label = `${dayLabel(day.date)}, ${timeOf(row * 30)}: ${STATUS_TEXT[status]}`
                      return <td key={day.date} className={`calendar-slot calendar-${status}`} title={label} aria-label={label} />
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="calendar-legend">
            <span><i className="calendar-free" /> Free</span>
            <span><i className="calendar-booked" /> Booked</span>
            <span><i className="calendar-closed" /> Closed</span>
            <span className="hint">Sulaimani time. Bookings start on the hour or half hour.</span>
          </div>
        </>
      )}
    </div>
  )
}

// The half-hour rows to draw: from the first to the last one that isn't closed on some day,
// widened to whole hours.
function openRows(days) {
  const open = days.flatMap((day) => day.slots.map((slot, i) => (slot.status === 'closed' ? -1 : i))).filter((i) => i >= 0)
  if (open.length === 0) return []
  const first = Math.min(...open) - (Math.min(...open) % 2)
  const last = Math.max(...open) + (1 - (Math.max(...open) % 2))
  return Array.from({ length: last - first + 1 }, (_, i) => first + i)
}

// "2026-10-20" -> "Tue 20 Oct"
function dayLabel(date) {
  return formatShortDate(toUtcIso(date, '12:00'))
}

// "2026-10-20" + 7 -> "2026-10-27"
function addDays(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
}
