import { useContext, useState } from 'react'
import { AuthContext } from '../../../contexts/AuthContext'
import apiCall from '../../../utils/apiCall'
import { REPORT_REASONS } from '../../../utils/disputes'
import Button from './Button'
import Icon from '../display/Icon'
import Select from './Select'
import TextArea from './TextArea'
import './ReportButton.css'

// "Report" for a fake listing, a rude user or a bad message (Phase 4.B; separate from booking
// disputes). Logged-in users only; the caller hides it on your own profile, space or message.
//   <ReportButton targetType="space" targetId={space.id} label="Report this space" />
//   <ReportButton targetType="message" targetId={m.id} compact />   (a small link under a chat bubble)
// Opens a small form below itself: a reason + optional details → POST /reports. The admin sees
// reports in 4.C.
export default function ReportButton({ targetType, targetId, label = 'Report', compact }) {
  const { user } = useContext(AuthContext)
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  if (!user) return null
  if (sent) return <span className="report-sent" role="status">Thanks, our team will look at it.</span>

  async function send(event) {
    event.preventDefault()
    if (!reason) {
      setErrors({ reason: 'Choose a reason.' })
      return
    }
    setSending(true)
    setErrors({})
    setError('')
    try {
      await apiCall('post', '/reports', { targetType, targetId, reason, details: details.trim() })
      setSent(true)
    } catch (err) {
      setErrors(err.fields)
      if (Object.keys(err.fields).length === 0) setError(err.message)
      setSending(false)
    }
  }

  return (
    <div className={compact ? 'report report-compact' : 'report'}>
      {!open && (
        <button type="button" className="report-toggle" onClick={() => setOpen(true)}>
          <Icon name="flag" size={compact ? 12 : 15} />
          {label}
        </button>
      )}
      {open && (
        <form className="report-form" onSubmit={send} noValidate>
          <Select
            label="Why are you reporting this?"
            name={`reason-${targetId}`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            options={REPORT_REASONS}
            placeholder="Choose a reason"
            error={errors.reason}
          />
          <TextArea
            label="Details (optional)"
            name={`details-${targetId}`}
            rows={2}
            maxLength={500}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            error={errors.details}
          />
          {error && <span className="field-error" role="alert">{error}</span>}
          <div className="report-buttons">
            <Button type="submit" size="sm" variant="danger" loading={sending}>Send report</Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)} disabled={sending}>Cancel</Button>
          </div>
        </form>
      )}
    </div>
  )
}
