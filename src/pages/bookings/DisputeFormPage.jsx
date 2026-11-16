import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import apiCall from '../../utils/apiCall'
import { MAX_EVIDENCE_PHOTOS, OWNER_KINDS, RENTER_KINDS } from '../../utils/disputes'
import { formatDate, formatTime } from '../../utils/format'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import PhotoPicker from '../../components/ui/form/PhotoPicker'
import Select from '../../components/ui/form/Select'
import Spinner from '../../components/ui/display/Spinner'
import TextArea from '../../components/ui/form/TextArea'
import './DisputePages.css'

// FR-17: "Report a problem" with a booking (Phase 4.B), at /bookings/:id/report.
// Either side, within 48 h of the booking closing (completed, timed out or missed). A type (each
// side has its own list: a renter doesn't report "house rules broken"), what happened, and up to
// 5 photos, sent together (multipart). The other side then has 48 h to reply.
export default function DisputeFormPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  // `id` says which booking the answers belong to; while it differs, the page is loading.
  const [page, setPage] = useState({ id: null, booking: null, info: null, error: null })
  const [kind, setKind] = useState('')
  const [text, setText] = useState('')
  const [photos, setPhotos] = useState([])
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    let outdated = false
    Promise.all([apiCall('get', `/bookings/${id}`), apiCall('get', `/bookings/${id}/dispute`)])
      .then(([b, info]) => {
        if (!outdated) setPage({ id, booking: b.booking, info, error: null })
      })
      .catch((err) => {
        if (!outdated) setPage({ id, booking: null, info: null, error: err })
      })
    return () => {
      outdated = true
    }
  }, [id])

  async function send(event) {
    event.preventDefault()
    const found = {}
    if (!kind) found.kind = 'Choose what the problem is about.'
    if (!text.trim()) found.description = 'Describe what happened.'
    setErrors(found)
    setError('')
    if (Object.keys(found).length > 0) return

    setSending(true)
    try {
      const formData = new FormData()
      formData.append('kind', kind)
      formData.append('description', text.trim())
      photos.forEach((file) => formData.append('photos', file))
      const data = await apiCall('post', `/bookings/${id}/dispute`, formData)
      navigate(`/disputes/${data.dispute.id}`)
    } catch (err) {
      setErrors(err.fields)
      if (Object.keys(err.fields).length === 0) setError(err.message)
      setSending(false)
    }
  }

  if (page.id !== id) return <Spinner />

  const back = <Link to={`/bookings/${id}`} className="back-link">← The booking</Link>
  if (page.error) {
    return (
      <div className="page page-narrow">
        {back}
        <ErrorMessage message={[400, 403, 404].includes(page.error.status) ? "This booking isn't available." : page.error.message} />
      </div>
    )
  }

  const { booking, info } = page
  if (info.dispute || !info.canOpen) {
    return (
      <div className="page page-narrow">
        {back}
        <div className="card section" style={{ alignItems: 'flex-start' }}>
          <h1 className="page-title">{info.dispute ? 'A problem was already reported' : "This booking can't be reported now"}</h1>
          <p className="hint" style={{ fontSize: 15 }}>
            {info.dispute
              ? 'Each booking has one dispute, opened by either of you.'
              : 'Problems can be reported up to 48 hours after a booking ends (completed, timed out or missed).'}
          </p>
          {info.dispute && <Link to={`/disputes/${info.dispute.id}`} className="btn btn-primary">See the dispute</Link>}
        </div>
      </div>
    )
  }

  const other = booking.myRole === 'owner' ? booking.renter : booking.owner
  return (
    <div className="page page-narrow">
      {back}
      <h1 className="page-title">Report a problem</h1>
      <p className="hint" style={{ fontSize: 15 }}>
        {booking.space.title}, {formatDate(booking.startAt)}. {other.fullName} will see your report and can reply within 48 hours;
        then our team decides. You can report until {formatDate(info.openUntil)}, {formatTime(info.openUntil)}.
      </p>

      <form className="card section dispute-form" onSubmit={send} noValidate>
        <Select
          label="What is it about?"
          name="kind"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          options={booking.myRole === 'owner' ? OWNER_KINDS : RENTER_KINDS}
          placeholder="Choose one"
          error={errors.kind}
        />
        <TextArea
          label={`What happened? ${other.fullName.split(' ')[0]} and our team will read this.`}
          name="description"
          rows={6}
          maxLength={2000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          error={errors.description}
          hint={`${text.length} / 2,000`}
        />
        <PhotoPicker label="Photos (optional)" files={photos} onChange={setPhotos} max={MAX_EVIDENCE_PHOTOS} error={errors.photos} />
        <ErrorMessage message={error} />
        <div className="booking-actions">
          <Button type="submit" loading={sending}>Send report</Button>
          <Link to={`/bookings/${id}`} className="btn btn-ghost">Cancel</Link>
        </div>
      </form>
    </div>
  )
}
