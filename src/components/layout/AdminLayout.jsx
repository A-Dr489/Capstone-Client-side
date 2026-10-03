import { Link, NavLink, Outlet } from 'react-router-dom'
import Icon from '../ui/Icon'
import './AdminLayout.css'

// Wraps every /admin page: the navy sidebar from the design, then the page.
// Only the Sprint 1 admin pages are listed; Sprint 4 adds users, listings, disputes and reports.
export default function AdminLayout() {
  return (
    <div className="admin-layout">
      <nav className="admin-side" aria-label="Admin">
        <Link to="/" className="admin-logo">
          <Icon name="logo" size={26} />
          RoomBnB <span className="admin-tag">ADMIN</span>
        </Link>
        <div className="admin-links">
          <NavLink to="/admin/identity">Identity checks</NavLink>
          <NavLink to="/admin/spaces">Spaces before visit</NavLink>
          <NavLink to="/admin/visits">Visits</NavLink>
        </div>
      </nav>
      <main className="admin-main">
        <Outlet />
      </main>
    </div>
  )
}
