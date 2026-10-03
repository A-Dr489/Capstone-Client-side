import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { backendError, fakeApi, renderApp } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

describe('ResetPasswordPage', () => {
  it('sends the token from the link with the new password', async () => {
    fakeApi({ 'post /auth/reset-password': { ok: true } })
    renderApp('/reset-password?token=abc123')
    await userEvent.type(await screen.findByLabelText('New password'), 'newpass123')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'newpass123')
    await userEvent.click(screen.getByRole('button', { name: 'Save new password' }))

    expect(apiCall).toHaveBeenCalledWith('post', '/auth/reset-password', { token: 'abc123', password: 'newpass123' })
    expect(await screen.findByText('Your password has been changed.')).toBeInTheDocument()
  })

  it('shows the backend message for an expired link', async () => {
    fakeApi({
      'post /auth/reset-password': () => {
        throw backendError(400, 'This link has expired. Ask for a new one.')
      },
    })
    renderApp('/reset-password?token=old')
    await userEvent.type(await screen.findByLabelText('New password'), 'newpass123')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'newpass123')
    await userEvent.click(screen.getByRole('button', { name: 'Save new password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This link has expired.')
  })

  it('explains a link without a token', async () => {
    fakeApi({})
    renderApp('/reset-password')
    expect(await screen.findByRole('alert')).toHaveTextContent('This link is incomplete.')
  })
})
