import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { admin, fakeApi, owner, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

// The links inside the main navigation, by their text.
async function navLinkNames() {
  const nav = await screen.findByRole('navigation', { name: 'Main' })
  await within(nav).findByRole('button', { name: 'Account menu' })
  return within(nav).getAllByRole('link').map((link) => link.getAttribute('aria-label') || link.textContent)
}

describe('Navbar', () => {
  it('shows a renter "List your space" and "My bookings", but no Admin link', async () => {
    fakeApi({ 'get /auth/me': { user: renter } })
    renderApp('/')
    const names = await navLinkNames()
    expect(names).toEqual(expect.arrayContaining(['List your space', 'My bookings', 'Your profile']))
    expect(names).not.toContain('Host dashboard')
    expect(names).not.toContain('Admin')
    expect(names).not.toContain('Log in')
  })

  it('shows an owner "Host dashboard" instead of "List your space"', async () => {
    fakeApi({ 'get /auth/me': { user: owner } })
    renderApp('/')
    const names = await navLinkNames()
    expect(names).toContain('Host dashboard')
    expect(names).not.toContain('List your space')
  })

  it('shows an admin the Admin link', async () => {
    fakeApi({ 'get /auth/me': { user: admin } })
    renderApp('/')
    expect(await navLinkNames()).toContain('Admin')
  })

  it('opens the account menu with the user name and logs out', async () => {
    fakeApi({ 'get /auth/me': { user: renter }, 'post /auth/logout': { ok: true } })
    renderApp('/')
    const avatarButton = await screen.findByRole('button', { name: 'Account menu' })
    await userEvent.click(avatarButton)
    expect(avatarButton).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Dara Kamal')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Log out' }))

    expect(apiCall).toHaveBeenCalledWith('post', '/auth/logout')
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument()
  })
})
