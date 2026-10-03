import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { fakeApi, renderApp } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

describe('ForgotPasswordPage', () => {
  it('sends the email and shows the same message whether or not the account exists', async () => {
    fakeApi({ 'post /auth/forgot-password': { ok: true } })
    renderApp('/forgot-password')
    await userEvent.type(await screen.findByLabelText('Email'), 'someone@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }))

    expect(apiCall).toHaveBeenCalledWith('post', '/auth/forgot-password', { email: 'someone@example.com' })
    expect(await screen.findByText(/If an account exists for someone@example.com/)).toBeInTheDocument()
  })

  it('checks the email format first', async () => {
    fakeApi({})
    renderApp('/forgot-password')
    await userEvent.type(await screen.findByLabelText('Email'), 'not-an-email')
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(screen.getByText('Enter a valid email address, like you@example.com.')).toBeInTheDocument()
  })
})
