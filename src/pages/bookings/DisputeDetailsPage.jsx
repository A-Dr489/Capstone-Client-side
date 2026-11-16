import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import apiCall from '../../utils/apiCall'
import { kindLabel, MAX_EVIDENCE_PHOTOS } from '../../utils/disputes'
import { formatDate, formatTime } from '../../utils/format'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import PhotoPicker from '../../components/ui/form/PhotoPicker'
import Spinner from '../../components/ui/display/Spinner'
import StatusBadge from '../../components/ui/display/StatusBadge'
import TextArea from '../../components/ui/form/TextArea'
import { DisputeResolution, DisputeStatement } from '../../components/ui/space/DisputeParts'
import './DisputePages.css'

// FR-17: one dispute, for its two people (Phase 4.B), at /disputes/:id.
// The report; the other side's reply form (once, within 48 h of the report) or their reply; then
// "under review" and finally the team's decision. Statuses: awaiting_response → under_review → resolved.
export default function DisputeDetailsPage() {
  const { id } = useParams()
  const [page, setPage] = useState({ id: null, dispute: null, error: null })
  const [text, setText] = useState('')
  const [photos, setPhotos] = useState([])
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    let outdated = false
    apiCall('get', `/disputes/${id}`)
      .then((data) => {
        if (!outdated) setPage({ id, dispute: data.dispute, error: null })
      })
      .catch((err) => {
        if (!outdated) setPage({ id, dispute: null, error: err })
      })
    return () => {
      outdated = true
    }
  }, [id])

  async function reply(event) {
    event.preventDefault()
    if (!text.trim()) {
      setErrors({ text: 'Write your side of the story.' })
      return
    }
    setSending(true)
    setErrors({})
    setError('')
    try {
      const formData = new FormData()
      formData.append('text', text.trim())
      photos.forEach((file) => formData.append('photos', file))
      const data = await apiCall('post', `/disputes/${id}/reply`, formData)
      setPage({ id, dispute: data.dispute, error: null })
    } catch (err) {
      setErrors(err.fields)
      if (Object.keys(err.fields).length === 0) setError(err.message)
    }
    setSending(false)
  }

  if (page.id !== id) return <Spinner />
  if (page.error) {
    const notFound = [400, 403, 404].includes(page.error.status)
    return (
      <div className="page page-narrow">
        <Link to="/bookings" className="back-link">← My bookings</Link>
        {notFound ? (
          <div className="card section" style={{ alignItems: 'flex-start' }}>
            <h1 className="page-title">This dispute isn't available</h1>
            <p className="hint" style={{ fontSize: 15 }}>Only the two people of the booking can open it.</p>
          </div>
        ) : (
          <ErrorMessage message={page.error.message} />
        )}
      </div>
    )
  }

  const d = page.dispute
  const me = d.myRole
  const opener = d.openedBy
  const replier = opener === 'renter' ? 'owner' : 'renter'
  const first = (side) => d[side].fullName.split(' ')[0]
  const whose = (side, what) => (side === me ? `Your ${what}` : `${first(side)}'s ${what}`)

  return (
    <div className="page page-narrow">
      <Link to={`/bookings/${d.booking.id}`} className="back-link">← The booking</Link>
      <header className="booking-header">
        <div>
          <h1 className="page-title">Problem: {kindLabel(d.kind)}</h1>
          <p className="hint" style={{ fontSize: 15 }}>
            {d.booking.space.title}, {formatDate(d.booking.startAt)} · reported by {opener === me ? 'you' : d[opener].fullName}
          </p>
        </div>
        <StatusBadge status={d.status} />
      </header>

      <section className="card section">
        <DisputeStatement title={whose(opener, 'report')} person={d[opener]} statement={d.statement} />
      </section>

      <section className="card section" aria-label="Reply">
        {d.reply && <DisputeStatement title={whose(replier, 'reply')} person={d[replier]} statement={d.reply} />}

        {!d.reply && d.status === 'awaiting_response' && me === replier && (
          <form className="dispute-form" onSubmit={reply} noValidate>
            <h2 className="section-title">Your reply</h2>
            <p className="hint">
              You can reply once, until {formatDate(d.replyDueAt)}, {formatTime(d.replyDueAt)}. After that our team looks at both sides.
            </p>
            <TextArea
              label="Your side of the story"
              name="text"
              rows={5}
              maxLength={2000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              error={errors.text}
              hint={`${text.length} / 2,000`}
            />
            <PhotoPicker label="Photos (optional)" files={photos} onChange={setPhotos} max={MAX_EVIDENCE_PHOTOS} error={errors.photos} />
            <ErrorMessage message={error} />
            <div className="booking-actions">
              <Button type="submit" loading={sending}>Send reply</Button>
            </div>
          </form>
        )}
        {!d.reply && d.status === 'awaiting_response' && me === opener && (
          <p className="hint" style={{ fontSize: 15 }}>
            Waiting for {first(replier)} to reply, until {formatDate(d.replyDueAt)}, {formatTime(d.replyDueAt)}.
          </p>
        )}
        {!d.reply && d.status !== 'awaiting_response' && (
          <p className="hint" style={{ fontSize: 15 }}>{replier === me ? "You didn't" : `${first(replier)} didn't`} reply in time.</p>
        )}
      </section>

      {d.status === 'under_review' && (
        <div className="booking-status booking-status-pending" role="status">
          <p>Our team is looking at both sides, the check-in and payment times and your chat about this booking. You'll get a notification with the decision.</p>
        </div>
      )}
      {d.status === 'resolved' && (
        <section className="card section" aria-label="Decision">
          <h2 className="section-title">Our decision</h2>
          <DisputeResolution dispute={d} />
        </section>
      )}
    </div>
  )
}
