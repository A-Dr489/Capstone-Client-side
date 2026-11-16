import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import apiCall from '../../../utils/apiCall'
import { formatDate, formatTime } from '../../../utils/format'
import StatusBadge from '../display/StatusBadge'

// FR-17: "Problem with this booking?" on a closed booking's page (completed, timed out or missed).
//   <DisputeBox bookingId={booking.id} depositKept={booking.depositKept} />
// It asks GET /bookings/:id/dispute: a dispute → a link to it with its status; none, and still
// within 48 h of the booking closing → "Report a problem"; otherwise nothing.
// Either side may report (your choice). Keeping the deposit doesn't open one by itself.
export default function DisputeBox({ bookingId, depositKept }) {
  const [info, setInfo] = useState({ bookingId: null, dispute: null, canOpen: false, openUntil: null })

  useEffect(() => {
    let outdated = false
    apiCall('get', `/bookings/${bookingId}/dispute`)
      .then((data) => {
        if (!outdated) setInfo({ bookingId, ...data })
      })
      .catch(() => {}) // the page works without it
    return () => {
      outdated = true
    }
  }, [bookingId])

  if (info.bookingId !== bookingId || (!info.dispute && !info.canOpen)) return null

  return (
    <section className="card section" aria-label="Problem with this booking">
      <h2 className="section-title">Problem with this booking?</h2>
      {info.dispute ? (
        <div className="booking-actions" style={{ alignItems: 'center' }}>
          <StatusBadge status={info.dispute.status} />
          <Link to={`/disputes/${info.dispute.id}`} className="btn btn-secondary btn-sm">See the dispute</Link>
        </div>
      ) : (
        <>
          <p className="hint">
            {depositKept ? 'The owner kept the deposit. If you disagree, or something else went wrong, ' : 'If something went wrong, '}
            you can report it until {formatDate(info.openUntil)}, {formatTime(info.openUntil)}. The other person can reply, and
            our team decides.
          </p>
          <div className="booking-actions">
            <Link to={`/bookings/${bookingId}/report`} className="btn btn-secondary btn-sm">Report a problem</Link>
          </div>
        </>
      )}
    </section>
  )
}
