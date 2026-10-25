import { useContext } from 'react'
import { Link, Navigate, Outlet } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import Spinner from '../ui/display/Spinner'

// Wraps routes that need a logged-in user (see App.jsx):
//   <Route element={<ProtectedRoute />}>                     any logged-in user
//   <Route element={<ProtectedRoute needEmail />}>           + a confirmed email
//   <Route element={<ProtectedRoute roles={['admin']} />}>   + one of these roles
// The backend checks the same rules; this only decides what the page shows.
export default function ProtectedRoute({ needEmail = false, roles }) {
  const { user, loading } = useContext(AuthContext)

  if (loading) return <Spinner />

  if (!user) return <Navigate to="/login" replace />

  if (roles && !roles.includes(user.role)) {
    return (
      <div className="page page-narrow" style={{ alignItems: 'flex-start' }}>
        <h1 className="page-title">You can't open this page</h1>
        <p className="hint" style={{ fontSize: 15 }}>Your account doesn't have access to it.</p>
        <Link to="/" className="btn btn-primary">Go to the home page</Link>
      </div>
    )
  }

  if (needEmail && !user.emailVerified) {
    return (
      <div className="page page-narrow" style={{ alignItems: 'flex-start' }}>
        <h1 className="page-title">Confirm your email first</h1>
        <p className="hint" style={{ fontSize: 15 }}>
          We sent a confirmation link to <strong>{user.email}</strong>. Open it to start booking, messaging and
          listing spaces. You can ask for a new link from the yellow bar above.
        </p>
      </div>
    )
  }

  return <Outlet />
}
