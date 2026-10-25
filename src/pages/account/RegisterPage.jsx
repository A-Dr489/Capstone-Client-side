import { useContext, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import { emailError, passwordError, phoneError, toFullPhone } from '../../utils/validation'
import Button from '../../components/ui/form/Button'
import Checkbox from '../../components/ui/form/Checkbox'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Input from '../../components/ui/form/Input'
import PhoneInput from '../../components/ui/form/PhoneInput'

// FR-01: create an account. The backend sends the confirmation email and logs the new user in.
export default function RegisterPage() {
  const { user, setUser } = useContext(AuthContext)
  const navigate = useNavigate()
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '', confirmPassword: '' })
  const [agreed, setAgreed] = useState(false)
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // A new account is always a renter, so the profile is the right place to land.
  if (user) return <Navigate to="/profile" replace />

  function handleChange(event) {
    setForm({ ...form, [event.target.name]: event.target.value })
  }

  // Returns the errors per field; an empty object means the form is fine.
  function validate() {
    const found = {}
    if (!form.fullName.trim()) found.fullName = 'Enter your full name.'
    if (emailError(form.email)) found.email = emailError(form.email)
    if (phoneError(form.phone)) found.phone = phoneError(form.phone)
    if (passwordError(form.password)) found.password = passwordError(form.password)
    if (form.confirmPassword !== form.password) found.confirmPassword = "The passwords don't match."
    if (!agreed) found.terms = 'Please accept the terms of use to continue.'
    return found
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const found = validate()
    setErrors(found)
    setError('')
    if (Object.keys(found).length > 0) return

    setSubmitting(true)
    try {
      const data = await apiCall('post', '/auth/register', {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: toFullPhone(form.phone),
        password: form.password,
      })
      setUser(data.user)
      navigate('/profile')
    } catch (err) {
      setError(err.message)
      setErrors(err.fields) // e.g. { email: 'An account with this email already exists.' }
      setSubmitting(false)
    }
  }

  return (
    <div className="page" style={{ padding: 0 }}>
      <form className="card auth-card" onSubmit={handleSubmit} noValidate>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h1 className="auth-card-title">Create your account</h1>
          <p className="hint" style={{ fontSize: 15 }}>One account lets you book spaces and, later, list your own.</p>
        </div>

        <ErrorMessage message={error} />

        <Input label="Full name" name="fullName" autoComplete="name" value={form.fullName} onChange={handleChange} error={errors.fullName} />
        <Input label="Email" name="email" type="email" autoComplete="email" value={form.email} onChange={handleChange} error={errors.email} />
        <PhoneInput
          value={form.phone}
          onChange={handleChange}
          error={errors.phone}
          hint="Shown on the spaces you list, and to the owners of the spaces you book."
        />
        <Input
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={handleChange}
          error={errors.password}
          hint="At least 8 characters, with a letter and a number."
        />
        <Input
          label="Confirm password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          value={form.confirmPassword}
          onChange={handleChange}
          error={errors.confirmPassword}
        />
        <Checkbox checked={agreed} onChange={(e) => setAgreed(e.target.checked)} error={errors.terms}>
          I agree to the terms of use, including that admins may read messages when a dispute is reported.
        </Checkbox>

        <Button type="submit" fullWidth loading={submitting}>Create account</Button>
        <p className="hint" style={{ textAlign: 'center' }}>We'll email you a link to confirm your address.</p>
        <p className="hint" style={{ fontSize: 15, textAlign: 'center' }}>
          Already have an account? <Link to="/login" style={{ fontWeight: 700 }}>Log in</Link>
        </p>
      </form>
    </div>
  )
}
