import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthContext } from '../../../contexts/AuthContext'
import ProtectedRoute from '../../../components/layout/ProtectedRoute'
import { admin, renter } from '../../testUtils'

// Renders /secret behind a ProtectedRoute with the given props, with `auth` as the AuthContext value.
function renderProtected(auth, props = {}) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/secret']}>
        <Routes>
          <Route path="/login" element={<h1>Login page</h1>} />
          <Route element={<ProtectedRoute {...props} />}>
            <Route path="/secret" element={<h1>Secret page</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('ProtectedRoute', () => {
  it('shows "Loading…" while the user is still being checked', () => {
    renderProtected({ user: null, loading: true })
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
  })

  it('redirects a logged-out visitor to /login', () => {
    renderProtected({ user: null, loading: false })
    expect(screen.getByRole('heading', { name: 'Login page' })).toBeInTheDocument()
  })

  it('shows the page to a logged-in user', () => {
    renderProtected({ user: renter, loading: false })
    expect(screen.getByRole('heading', { name: 'Secret page' })).toBeInTheDocument()
  })

  it('blocks a user whose role is not in `roles`', () => {
    renderProtected({ user: renter, loading: false }, { roles: ['admin'] })
    expect(screen.getByRole('heading', { name: "You can't open this page" })).toBeInTheDocument()
  })

  it('lets a user with an allowed role through', () => {
    renderProtected({ user: admin, loading: false }, { roles: ['admin'] })
    expect(screen.getByRole('heading', { name: 'Secret page' })).toBeInTheDocument()
  })

  it('asks for a confirmed email when `needEmail` is set', () => {
    renderProtected({ user: { ...renter, emailVerified: false }, loading: false }, { needEmail: true })
    expect(screen.getByRole('heading', { name: 'Confirm your email first' })).toBeInTheDocument()
    expect(screen.getByText('renter@roombnb.test')).toBeInTheDocument()
  })
})
