import { useContext, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import Avatar from '../ui/display/Avatar'
import Icon from '../ui/display/Icon'
import './Navbar.css'

// Top bar on every non-admin page.
// Logged out: "Log in" and "Sign up". Logged in: links that depend on user.role, then
// messages, notifications and the avatar menu (profile, log out).
// On phones (≤ 800 px) everything moves into the menu behind the ☰ button.
export default function Navbar() {
  const { user, loading, logout } = useContext(AuthContext)
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)

  function closeMenus() {
    setMenuOpen(false)
    setUserMenuOpen(false)
  }

  async function handleLogout() {
    closeMenus()
    await logout()
    navigate('/')
  }

  return (
    <header className="navbar">
      <Link to="/" className="navbar-logo" onClick={closeMenus}>
        <Icon name="logo" size={28} />
        RoomBnB
      </Link>

      <button
        type="button"
        className="navbar-toggle"
        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen(!menuOpen)}
      >
        <Icon name={menuOpen ? 'close' : 'menu'} size={22} />
      </button>

      <nav className={menuOpen ? 'navbar-menu open' : 'navbar-menu'} aria-label="Main">
        <div className="navbar-links">
          <NavLink to="/" end onClick={closeMenus}>Find a space</NavLink>
          {user && (
            <NavLink to="/host" onClick={closeMenus}>
              {user.role === 'owner' ? 'Host dashboard' : 'List your space'}
            </NavLink>
          )}
          {user && <NavLink to="/bookings" onClick={closeMenus}>My bookings</NavLink>}
          {user?.role === 'admin' && <NavLink to="/admin" onClick={closeMenus}>Admin</NavLink>}
        </div>

        {/* Nothing on the right until we know whether someone is logged in, so the buttons don't flicker */}
        {!loading && !user && (
          <div className="navbar-actions">
            <Link to="/login" className="btn btn-secondary btn-sm" onClick={closeMenus}>Log in</Link>
            <Link to="/register" className="btn btn-primary btn-sm" onClick={closeMenus}>Sign up</Link>
          </div>
        )}

        {user && (
          <div className="navbar-actions">
            <Link to="/messages" className="icon-button" aria-label="Messages" onClick={closeMenus}>
              <Icon name="message" size={22} />
              <span className="navbar-phone-label">Messages</span>
            </Link>
            <Link to="/notifications" className="icon-button" aria-label="Notifications" onClick={closeMenus}>
              <Icon name="bell" size={22} />
              <span className="navbar-phone-label">Notifications</span>
            </Link>

            <div className="navbar-user">
              <button
                type="button"
                className="navbar-avatar-button"
                aria-label="Account menu"
                aria-expanded={userMenuOpen}
                onClick={() => setUserMenuOpen(!userMenuOpen)}
              >
                <Avatar user={user} size={36} />
              </button>
              <div className={userMenuOpen ? 'navbar-user-menu open' : 'navbar-user-menu'}>
                <div className="navbar-user-name">
                  <strong>{user.fullName}</strong>
                  <span className="hint">{user.email}</span>
                </div>
                <Link to="/profile" onClick={closeMenus}>Your profile</Link>
                <button type="button" onClick={handleLogout}>Log out</button>
              </div>
            </div>
          </div>
        )}
      </nav>
    </header>
  )
}
