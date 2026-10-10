import { describe, expect, it, vi } from 'vitest'
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { admin, backendError, fakeApi, owner, renderApp, renter } from './testUtils'

vi.mock('../utils/apiCall', () => ({ default: vi.fn() }))

describe('App routes', () => {
  it('shows the home page with the navbar to a logged-out visitor', async () => {
    fakeApi({})
    renderApp('/')
    expect(screen.getByRole('heading', { name: 'Find a space by the hour' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument()
  })

  it('sends a logged-out visitor from a protected page to the login page', async () => {
    fakeApi({})
    renderApp('/profile')
    expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument()
  })

  it.each([
    ['/host', 'Your spaces'],
    ['/host/verify-id', 'Verify your identity to list a space'],
    ['/host/spaces/new', 'List a new space'],
    ['/bookings', 'My bookings'],
    ['/messages', 'Messages'],
    ['/notifications', 'Notifications'],
  ])('%s shows the "%s" page to a logged-in user', async (url, heading) => {
    fakeApi({ 'get /auth/me': { user: owner } })
    renderApp(url)
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
  })

  it('asks a user with an unconfirmed email to confirm it before hosting', async () => {
    fakeApi({ 'get /auth/me': { user: { ...renter, emailVerified: false } } })
    renderApp('/host')
    expect(await screen.findByRole('heading', { name: 'Confirm your email first' })).toBeInTheDocument()
    // the yellow banner offers a new link
    expect(screen.getByRole('button', { name: 'Send a new link' })).toBeInTheDocument()
  })

  it('shows the not-found page for an unknown URL', () => {
    fakeApi({})
    renderApp('/nothing-here')
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('uses the admin sidebar instead of the navbar on admin pages', async () => {
    fakeApi({ 'get /auth/me': { user: admin } })
    renderApp('/admin/visits')
    expect(await screen.findByRole('heading', { level: 1, name: 'Verification visits' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Admin' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
  })

  it('sends /admin to the identity checks page', async () => {
    fakeApi({ 'get /auth/me': { user: admin } })
    renderApp('/admin')
    expect(await screen.findByRole('heading', { level: 1, name: 'Owner identity checks' })).toBeInTheDocument()
  })

  it('keeps non-admins out of the admin pages', async () => {
    fakeApi({ 'get /auth/me': { user: owner } })
    renderApp('/admin/identity')
    expect(await screen.findByRole('heading', { name: "You can't open this page" })).toBeInTheDocument()
  })

  it('opens and closes the phone menu with the hamburger button', async () => {
    fakeApi({})
    renderApp('/')
    const toggle = screen.getByRole('button', { name: 'Open menu' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('sends the user to the login page when the backend says the session has ended', async () => {
    fakeApi({ 'get /auth/me': { user: renter } })
    renderApp('/profile')
    await screen.findByRole('heading', { level: 1, name: 'Your profile' })
    act(() => {
      window.dispatchEvent(new Event('roombnb:session-ended')) // what apiCall sends on a 401
    })
    expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument()
  })

  it('hides the "confirm your email" banner when resending finds the email already confirmed', async () => {
    let calls = 0
    fakeApi({
      'get /auth/me': () => ({ user: { ...renter, emailVerified: calls++ > 0 } }),
      'post /auth/resend-verification': () => {
        throw backendError(409, 'Your email is already confirmed')
      },
    })
    renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Send a new link' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Send a new link' })).not.toBeInTheDocument())
  })
})
