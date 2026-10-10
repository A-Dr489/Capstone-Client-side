import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import { formatDate } from '../../utils/format'
import { imageFileError } from '../../utils/validation'
import Button from '../../components/ui/Button'
import ErrorMessage from '../../components/ui/ErrorMessage'
import FileInput from '../../components/ui/FileInput'
import Icon from '../../components/ui/Icon'
import Spinner from '../../components/ui/Spinner'

// FR-03: a future owner uploads the front and back of their national ID (no selfie).
// Shows one of: the upload form (first time, or after a rejection), "in review", or "verified".
export default function IdentityVerificationPage() {
  const { user, setUser } = useContext(AuthContext)
  const [verification, setVerification] = useState(null) // the latest submission, or null
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [front, setFront] = useState(null)
  const [back, setBack] = useState(null)
  const [fileErrors, setFileErrors] = useState({})
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    apiCall('get', '/verification/identity')
      .then((data) => setVerification(data.verification))
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoading(false))
  }, [])

  // Checks the photo as soon as it is chosen, so a wrong file is reported straight away.
  function choosePhoto(side, file) {
    const problem = imageFileError(file)
    setFileErrors({ ...fileErrors, [side]: problem })
    if (side === 'front') setFront(problem ? null : file)
    else setBack(problem ? null : file)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!front || !back) return

    setError('')
    setSubmitting(true)
    try {
      const formData = new FormData()
      formData.append('idFront', front)
      formData.append('idBack', back)
      const data = await apiCall('post', '/verification/identity', formData)
      setVerification(data.verification)
      setUser({ ...user, identityStatus: 'pending' }) // updates the banner and the profile
    } catch (err) {
      setError(err.message)
      // The backend names the photo that is wrong (not an image, too big, missing)
      setFileErrors({ front: err.fields.idFront, back: err.fields.idBack })
    }
    setSubmitting(false)
  }

  if (loading) return <Spinner />

  // The account's own status wins: an account can be verified without a submission on record
  // (e.g. one set up by an admin), and must not be shown the upload form.
  let status = verification ? verification.status : 'none'
  if (user.identityStatus === 'verified') status = 'approved'

  return (
    <div className="page page-narrow">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h1 className="page-title">Verify your identity to list a space</h1>
        <p style={{ fontSize: 16, lineHeight: 1.6, color: 'var(--text-2)', maxWidth: 720 }}>
          Space owners confirm who they are before their first space can be submitted. Upload clear photos of the
          front and back of your national ID. Renters don't need to do this. An admin usually reviews it within one
          working day.
        </p>
      </div>

      <ErrorMessage message={loadError} />

      {status === 'approved' && (
        <div className="card section" style={{ alignItems: 'flex-start' }}>
          <p className="success-message" style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 17 }}>
            <Icon name="check" strokeWidth={2.5} /> Your ID is verified
          </p>
          <p className="hint" style={{ fontSize: 15 }}>
            {verification && verification.reviewedAt && `Approved on ${formatDate(verification.reviewedAt)}. `}
            You can submit your spaces for their verification visit.
          </p>
          <Link to="/host" className="btn btn-primary">Go to your spaces</Link>
        </div>
      )}

      {status === 'pending' && (
        <div className="card section" style={{ alignItems: 'flex-start' }}>
          <p style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 17, fontWeight: 700 }}>
            <Icon name="clock" color="#7a4f00" /> Your ID is being reviewed
          </p>
          <p className="hint" style={{ fontSize: 15 }}>
            Submitted on {formatDate(verification.createdAt)}. You can already create draft listings; you can submit
            them once the ID is approved. We'll let you know when it's reviewed.
          </p>
          <Link to="/host" className="btn btn-secondary">Go to your spaces</Link>
        </div>
      )}

      {(status === 'none' || status === 'rejected') && !loadError && (
        <>
          {status === 'rejected' && (
            <ErrorMessage
              title="Your last submission was rejected."
              message={`Reason from the admin: "${verification.rejectionReason}"`}
            />
          )}

          <form className="card section" onSubmit={handleSubmit} noValidate>
            <div className="grid-2">
              <FileInput label="1. ID card – front" file={front} onChange={(file) => choosePhoto('front', file)} error={fileErrors.front} />
              <FileInput label="2. ID card – back" file={back} onChange={(file) => choosePhoto('back', file)} error={fileErrors.back} />
            </div>

            <div className="info-box">
              <Icon name="shield" size={22} color="var(--navy)" />
              <p>
                Your documents are stored privately. Only RoomBnB admins can open them, through links that expire
                after 5 minutes. They are never shown to other users.
              </p>
            </div>

            <ErrorMessage message={error} />

            <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', borderTop: '1px solid #edf0f5', paddingTop: 22 }}>
              <Button type="submit" disabled={!front || !back} loading={submitting}>Submit for review</Button>
              {(!front || !back) && <span className="hint">Add both sides to submit.</span>}
            </div>
          </form>
        </>
      )}
    </div>
  )
}
