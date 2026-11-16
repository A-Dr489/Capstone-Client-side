import { useContext } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import Icon from '../ui/display/Icon'
import './AdminLayout.css'

// Wraps every /admin page: the navy sidebar from the design, then the page.
// The dashboard is still "coming soon" (4.C); the disputes came first, in 4.B. 4.C adds users,
// listings and reports. (The Sprint 1 identity, spaces and visit queues were removed on 18 Oct 2026.)
export default function AdminLayout() {
  const { user, logout } = useContext(AuthContext)
  const navigate = useNavigate()

  async function handleLogout() {
    await logout()
    navigate('/')
  }

  return (
    <div className="admin-layout">
      <nav className="admin-side" aria-label="Admin">
        <Link to="/" className="admin-logo">
          <Icon name="logo" size={26} />
          RoomBnB <span className="admin-tag">ADMIN</span>
        </Link>
        <div className="admin-links">
          <NavLink to="/admin" end>Dashboard</NavLink>
          <NavLink to="/admin/disputes">Disputes</NavLink>
        </div>
        {user && (
          <div className="admin-account">
            <span>{user.fullName}</span>
            <button type="button" onClick={handleLogout}>Log out</button>
          </div>
        )}
      </nav>
      <main className="admin-main">
        <Outlet />
      </main>
    </div>
  )
}
