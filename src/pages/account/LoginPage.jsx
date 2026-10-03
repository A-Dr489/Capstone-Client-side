import { useContext, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import Button from '../../components/ui/Button'
import ErrorMessage from '../../components/ui/ErrorMessage'
import Icon from '../../components/ui/Icon'
import Input from '../../components/ui/Input'
import DemoAccounts from '../../utils/mock/DemoAccounts' // MOCK: delete this line when the mocks are removed
import './LoginPage.css'

// Where each kind of user lands after logging in.
function landingPageFor(user) {
  if (user.role === 'admin') return '/admin/identity'
  if (user.role === 'owner') return '/host'
  return '/profile'
}

// FR-01: log in with email and password. The backend sets the httpOnly cookie;
// the page only stores the returned user in AuthContext.
export default function LoginPage() {
  const { user, setUser } = useContext(AuthContext)
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Already logged in (e.g. the user typed /login): go straight to their page.
  if (user) return <Navigate to={landingPageFor(user)} replace />

  async function handleSubmit(event) {
    event.preventDefault()
    if (!email.trim() || !password) {
      setError('Enter your email and password.')
      return
    }
    setError('')
    setSubmitting(true)
    try {
      const data = await apiCall('post', '/auth/login', { email: email.trim(), password })
      setUser(data.user)
      navigate(landingPageFor(data.user))
    } catch (err) {
      setError(err.message) // e.g. "Wrong email or password." or the 429 "too many attempts" message
      setSubmitting(false)
    }
  }

  return (
    <div className="login-page">
      <aside className="login-brand">
        <Link to="/" className="login-logo">
          <Icon name="logo" size={30} />
          RoomBnB
        </Link>
        <div className="login-pitch">
          <p className="login-headline">Rooms by the hour, from people nearby.</p>
          <p className="login-subline">Study rooms, meeting rooms, studios and halls, booked for exactly the hours you need.</p>
          <ul className="login-points">
            <li><Icon name="shield" size={22} color="#9cc0f0" /> Every space owner's identity is verified</li>
            <li><Icon name="pin" size={22} color="#9cc0f0" /> Every space is visited before it goes live</li>
            <li><Icon name="clock" size={22} color="#9cc0f0" /> Book by the hour, pay in cash on the day</li>
          </ul>
        </div>
      </aside>

      <div className="login-form-side">
        <form className="login-form" onSubmit={handleSubmit} noValidate>
          <div className="login-heading">
            <h1>Log in</h1>
            <p className="hint" style={{ fontSize: 15 }}>Welcome back. Enter your email and password.</p>
          </div>

          <DemoAccounts onPick={(demoEmail, demoPassword) => { setEmail(demoEmail); setPassword(demoPassword) }} /> {/* MOCK: delete this line */}

          <ErrorMessage message={error} />

          <Input
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <div className="field">
            <Input
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Link to="/forgot-password" className="login-forgot">Forgot password?</Link>
          </div>

          <Button type="submit" fullWidth loading={submitting}>Log in</Button>
          <p className="hint" style={{ fontSize: 15, textAlign: 'center' }}>
            New to RoomBnB? <Link to="/register" style={{ fontWeight: 700 }}>Create an account</Link>
          </p>
        </form>
      </div>
    </div>
  )
}
