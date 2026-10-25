import { useContext, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import { passwordError } from '../../utils/validation'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Input from '../../components/ui/form/Input'

// FR-01: choose a new password. Opened from the email link: /reset-password?token=...
export default function ResetPasswordPage() {
  const { setUser } = useContext(AuthContext)
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    const found = {}
    if (passwordError(password)) found.password = passwordError(password)
    if (confirmPassword !== password) found.confirmPassword = "The passwords don't match."
    setErrors(found)
    setError('')
    if (Object.keys(found).length > 0) return

    setSubmitting(true)
    try {
      await apiCall('post', '/auth/reset-password', { token, password })
      setUser(null) // the backend ends every session of this account, including this browser's
      setDone(true)
    } catch (err) {
      setError(err.message)
    }
    setSubmitting(false)
  }

  let content
  if (!token) {
    content = (
      <ErrorMessage message="This link is incomplete. Open the link from your email again, or ask for a new one." />
    )
  } else if (done) {
    content = (
      <>
        <p className="success-message" role="status">Your password has been changed.</p>
        <Link to="/login" className="btn btn-primary btn-full">Log in</Link>
      </>
    )
  } else {
    content = (
      <>
        <ErrorMessage message={error} />
        <Input
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          hint="At least 8 characters, with a letter and a number."
        />
        <Input
          label="Confirm new password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={errors.confirmPassword}
        />
        <Button type="submit" fullWidth loading={submitting}>Save new password</Button>
      </>
    )
  }

  return (
    <div className="page" style={{ padding: 0 }}>
      <form className="card auth-card" onSubmit={handleSubmit} noValidate>
        <h1 className="auth-card-title">Choose a new password</h1>
        {content}
        {!done && <Link to="/forgot-password" style={{ fontWeight: 700, textAlign: 'center' }}>Ask for a new link</Link>}
      </form>
    </div>
  )
}
