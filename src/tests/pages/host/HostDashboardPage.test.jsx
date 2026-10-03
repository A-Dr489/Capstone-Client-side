import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { fakeApi, owner, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

describe('HostDashboardPage', () => {
  it.each([
    ['unverified', 'Verify my ID'],
    ['pending', 'View status'],
    ['rejected', 'See why and upload again'],
  ])('links a user whose ID is %s to the ID page', async (identityStatus, linkText) => {
    fakeApi({ 'get /auth/me': { user: { ...renter, identityStatus } } })
    renderApp('/host')
    expect(await screen.findByRole('link', { name: linkText })).toHaveAttribute('href', '/host/verify-id')
  })

  it('shows no ID prompt once the ID is verified', async () => {
    fakeApi({ 'get /auth/me': { user: owner } })
    renderApp('/host')
    await screen.findByRole('heading', { level: 1, name: 'Your spaces' })
    expect(screen.queryByRole('link', { name: /ID|status|upload/ })).not.toBeInTheDocument()
  })
})
