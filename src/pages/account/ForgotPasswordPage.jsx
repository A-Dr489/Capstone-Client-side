import { useState } from 'react'
import { Link } from 'react-router-dom'
import apiCall from '../../utils/apiCall'
import { emailError } from '../../utils/validation'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Input from '../../components/ui/form/Input'

// FR-01: ask for a password reset link.
// The backend always answers 200, so this page never reveals whether an email has an account.
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    const problem = emailError(email)
    setFieldError(problem)
    setError('')
    if (problem) return

    setSubmitting(true)
    try {
      await apiCall('post', '/auth/forgot-password', { email: email.trim() })
      setSent(true)
    } catch (err) {
      setError(err.message)
    }
    setSubmitting(false)
  }

  return (
    <div className="page" style={{ padding: 0 }}>
      <form className="card auth-card" onSubmit={handleSubmit} noValidate>
        <h1 className="auth-card-title">Reset your password</h1>
        {sent ? (
          <>
            <p className="success-message" role="status">
              If an account exists for {email.trim()}, we've sent it a link to choose a new password.
            </p>
            <p className="hint" style={{ fontSize: 15 }}>Check your spam folder if it doesn't arrive in a few minutes.</p>
          </>
        ) : (
          <>
            <p className="hint" style={{ fontSize: 15 }}>Enter your email and we'll send you a link to choose a new password.</p>
            <ErrorMessage message={error} />
            <Input
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldError}
            />
            <Button type="submit" fullWidth loading={submitting}>Send reset link</Button>
          </>
        )}
        <Link to="/login" style={{ fontWeight: 700, textAlign: 'center' }}>Back to log in</Link>
      </form>
    </div>
  )
}
