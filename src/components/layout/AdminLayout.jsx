import { useContext } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import Icon from '../ui/display/Icon'
import './AdminLayout.css'

// Wraps every /admin page: the navy sidebar from the design, then the page.
// Sprint 4: the dashboard, disputes (4.B), reports, users and listings (4.C).
// (The Sprint 1 identity, spaces and visit queues were removed on 18 Oct 2026.)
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
          <NavLink to="/admin/reports">Reports</NavLink>
          <NavLink to="/admin/users">Users</NavLink>
          <NavLink to="/admin/listings">Listings</NavLink>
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
