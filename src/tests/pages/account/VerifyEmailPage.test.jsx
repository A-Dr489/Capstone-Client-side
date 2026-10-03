import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { fakeApi, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

describe('VerifyEmailPage', () => {
  it('confirms only after the button is pressed, then refreshes the logged-in user', async () => {
    fakeApi({
      'get /auth/me': { user: { ...renter, emailVerified: false } },
      'post /auth/verify-email': { ok: true },
    })
    renderApp('/verify-email?token=tok1')
    const button = await screen.findByRole('button', { name: 'Confirm my email' })
    expect(apiCall).not.toHaveBeenCalledWith('post', '/auth/verify-email', expect.anything())

    await userEvent.click(button)

    expect(apiCall).toHaveBeenCalledWith('post', '/auth/verify-email', { token: 'tok1' })
    expect(await screen.findByText(/Your email is confirmed/)).toBeInTheDocument()
    expect(apiCall.mock.calls.filter(([method, url]) => method === 'get' && url === '/auth/me')).toHaveLength(2)
  })
})
