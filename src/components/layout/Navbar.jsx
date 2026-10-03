import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import Icon from '../ui/Icon'
import './Navbar.css'

// Top bar on every non-admin page.
// Phase 1.A: logged-out version only. Phase 1.B adds the user menu from AuthContext.
export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  return (
    <header className="navbar">
      <Link to="/" className="navbar-logo" onClick={closeMenu}>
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
          <NavLink to="/" end onClick={closeMenu}>Find a space</NavLink>
        </div>
        <div className="navbar-actions">
          <Link to="/login" className="btn btn-secondary btn-sm" onClick={closeMenu}>Log in</Link>
          <Link to="/register" className="btn btn-primary btn-sm" onClick={closeMenu}>Sign up</Link>
        </div>
      </nav>
    </header>
  )
}
