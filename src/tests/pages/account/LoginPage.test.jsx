import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { admin, backendError, fakeApi, owner, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

async function logIn(email, password) {
  await userEvent.type(await screen.findByLabelText('Email'), email)
  await userEvent.type(screen.getByLabelText('Password'), password)
  await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
}

describe('LoginPage', () => {
  it('asks for both fields without calling the backend', async () => {
    fakeApi({})
    renderApp('/login')
    await userEvent.click(await screen.findByRole('button', { name: 'Log in' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your email and password.')
    expect(apiCall).not.toHaveBeenCalledWith('post', '/auth/login', expect.anything())
  })

  it('shows the backend message when the password is wrong', async () => {
    fakeApi({
      'post /auth/login': () => {
        throw backendError(401, 'Wrong email or password.')
      },
    })
    renderApp('/login')
    await logIn('renter@roombnb.test', 'nope')
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password.')
  })

  it.each([
    ['a renter', renter, 'Your profile'],
    ['an owner', owner, 'Your spaces'],
    ['an admin', admin, 'Owner identity checks'],
  ])('sends the email and password, then takes %s to their page', async (_, user, heading) => {
    fakeApi({ 'post /auth/login': { user } })
    renderApp('/login')
    await logIn(user.email, 'password1')

    expect(apiCall).toHaveBeenCalledWith('post', '/auth/login', { email: user.email, password: 'password1' })
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
  })

  it('sends a user who is already logged in straight to their page', async () => {
    fakeApi({ 'get /auth/me': { user: owner } })
    renderApp('/login')
    expect(await screen.findByRole('heading', { level: 1, name: 'Your spaces' })).toBeInTheDocument()
  })

  it('links to the password reset and register pages', async () => {
    fakeApi({})
    renderApp('/login')
    expect(await screen.findByRole('link', { name: 'Forgot password?' })).toHaveAttribute('href', '/forgot-password')
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/register')
  })
})
