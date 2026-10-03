import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { backendError, fakeApi, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

// Fills the form; pass any value as '' to leave that field empty.
async function fillForm({ name = 'Dara Kamal', email = 'dara@example.com', phone = '0770 123 4567', password = 'password1', confirm = 'password1', agree = true } = {}) {
  await screen.findByRole('heading', { name: 'Create your account' })
  if (name) await userEvent.type(screen.getByLabelText('Full name'), name)
  if (email) await userEvent.type(screen.getByLabelText('Email'), email)
  if (phone) await userEvent.type(screen.getByLabelText('Phone number'), phone)
  if (password) await userEvent.type(screen.getByLabelText('Password'), password)
  if (confirm) await userEvent.type(screen.getByLabelText('Confirm password'), confirm)
  if (agree) await userEvent.click(screen.getByRole('checkbox'))
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
}

function registerWasCalled() {
  return apiCall.mock.calls.some(([method, url]) => method === 'post' && url === '/auth/register')
}

describe('RegisterPage', () => {
  it('blocks a weak password', async () => {
    fakeApi({})
    renderApp('/register')
    await fillForm({ password: 'short', confirm: 'short' })
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument()
    expect(registerWasCalled()).toBe(false)
  })

  it('blocks a password without a number', async () => {
    fakeApi({})
    renderApp('/register')
    await fillForm({ password: 'onlyletters', confirm: 'onlyletters' })
    expect(screen.getByText('Use at least one letter and one number.')).toBeInTheDocument()
    expect(registerWasCalled()).toBe(false)
  })

  it('blocks a confirmation that does not match', async () => {
    fakeApi({})
    renderApp('/register')
    await fillForm({ confirm: 'password2' })
    expect(screen.getByText("The passwords don't match.")).toBeInTheDocument()
    expect(registerWasCalled()).toBe(false)
  })

  it('needs a valid phone number and the terms to be accepted', async () => {
    fakeApi({})
    renderApp('/register')
    await fillForm({ phone: '123', agree: false })
    expect(screen.getByText('Enter an Iraqi mobile number, like 770 123 4567.')).toBeInTheDocument()
    expect(screen.getByText('Please accept the terms of use to continue.')).toBeInTheDocument()
    expect(registerWasCalled()).toBe(false)
  })

  it('sends the form with the full +964 phone number and opens the profile', async () => {
    fakeApi({ 'post /auth/register': { user: renter } })
    renderApp('/register')
    await fillForm()

    expect(apiCall).toHaveBeenCalledWith('post', '/auth/register', {
      fullName: 'Dara Kamal',
      email: 'dara@example.com',
      phone: '+9647701234567',
      password: 'password1',
    })
    expect(await screen.findByRole('heading', { level: 1, name: 'Your profile' })).toBeInTheDocument()
  })

  it('shows the backend error under the email field', async () => {
    fakeApi({
      'post /auth/register': () => {
        throw backendError(400, 'Please fix the highlighted fields.', { email: 'An account with this email already exists.' })
      },
    })
    renderApp('/register')
    await fillForm()
    expect(await screen.findByText('An account with this email already exists.')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
  })
})
