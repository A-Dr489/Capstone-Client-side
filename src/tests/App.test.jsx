import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'

// Render the whole app at a given URL.
function renderAt(url) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <App />
    </MemoryRouter>,
  )
}

describe('App routes', () => {
  it('shows the home page with the navbar', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { name: 'Find a space by the hour' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Log in' })).toBeInTheDocument()
  })

  it.each([
    ['/login', 'Log in'],
    ['/register', 'Create your account'],
    ['/profile', 'Your profile'],
    ['/host', 'Your spaces'],
    ['/host/verify-id', 'Verify your identity to list a space'],
    ['/host/spaces/new', 'List a new space'],
    ['/host/spaces/7/edit', 'List a new space'],
    ['/host/spaces/7/availability', 'Availability'],
    ['/host/spaces/7/visit', 'Book your verification visit'],
  ])('%s shows the "%s" page', (url, heading) => {
    renderAt(url)
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
  })

  it('shows the not-found page for an unknown URL', () => {
    renderAt('/nothing-here')
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('uses the admin sidebar instead of the navbar on admin pages', () => {
    renderAt('/admin/visits')
    expect(screen.getByRole('navigation', { name: 'Admin' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Verification visits' })).toBeInTheDocument()
  })

  it('sends /admin to the identity checks page', () => {
    renderAt('/admin')
    expect(screen.getByRole('heading', { level: 1, name: 'Owner identity checks' })).toBeInTheDocument()
  })

  it('opens and closes the phone menu with the hamburger button', async () => {
    renderAt('/')
    const toggle = screen.getByRole('button', { name: 'Open menu' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true')
  })
})
