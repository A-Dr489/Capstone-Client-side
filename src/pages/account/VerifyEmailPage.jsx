import { useContext, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'

// FR-01: confirm the email address. Opened from the email link: /verify-email?token=...
// The user presses a button instead of the page confirming on load, because email
// security scanners open links automatically and would use the token up.
export default function VerifyEmailPage() {
  const { user, setUser } = useContext(AuthContext)
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function confirm() {
    setError('')
    setSubmitting(true)
    try {
      await apiCall('post', '/auth/verify-email', { token })
      setDone(true)
      // If this browser is logged in, refresh the user so the yellow banner disappears.
      if (user) {
        const data = await apiCall('get', '/auth/me')
        setUser(data.user)
      }
    } catch (err) {
      setError(err.message)
    }
    setSubmitting(false)
  }

  let content
  if (!token) {
    content = <ErrorMessage message="This link is incomplete. Open the link from your email again." />
  } else if (done) {
    content = (
      <>
        <p className="success-message" role="status">Your email is confirmed. You can now book, message and list spaces.</p>
        <Link to={user ? '/profile' : '/login'} className="btn btn-primary btn-full">
          {user ? 'Go to your profile' : 'Log in'}
        </Link>
      </>
    )
  } else {
    content = (
      <>
        <p className="hint" style={{ fontSize: 15 }}>Press the button to confirm this email address for your RoomBnB account.</p>
        <ErrorMessage message={error} />
        <Button fullWidth loading={submitting} onClick={confirm}>Confirm my email</Button>
      </>
    )
  }

  return (
    <div className="page" style={{ padding: 0 }}>
      <div className="card auth-card">
        <h1 className="auth-card-title">Confirm your email</h1>
        {content}
      </div>
    </div>
  )
}
