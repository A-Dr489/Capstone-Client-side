import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../../utils/apiCall'
import { backendError, fakeApi, renderApp, renter } from '../../../testUtils'

vi.mock('../../../../utils/apiCall', () => ({ default: vi.fn() }))

const profile = { id: 'u9', fullName: 'Hana Rauf', profilePhotoUrl: null, isOwner: false, lateCancellations: 0, memberSince: '2026-09-01T00:00:00Z' }

describe('ReportButton (Phase 4.B)', () => {
  it('reports a profile with a reason, and says thanks', async () => {
    fakeApi({
      'get /auth/me': { user: renter },
      'get /users/u9': { user: profile },
      'get /users/u9/spaces': { items: [], total: 0 },
      'post /reports': { report: { id: 'rep1' } },
    })
    renderApp('/users/u9')
    await userEvent.click(await screen.findByRole('button', { name: 'Report this profile' }))
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }))
    expect(screen.getByText('Choose a reason.')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Why are you reporting this?'), 'harassment')
    await userEvent.type(screen.getByLabelText('Details (optional)'), ' Rude messages ')
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }))
    expect(apiCall).toHaveBeenCalledWith('post', '/reports', { targetType: 'user', targetId: 'u9', reason: 'harassment', details: 'Rude messages' })
    expect(await screen.findByText('Thanks, our team will look at it.')).toBeInTheDocument()
  })

  it('shows the backend refusal, and is hidden on your own profile and when logged out', async () => {
    fakeApi({
      'get /auth/me': { user: renter },
      'get /users/u9': { user: profile },
      'get /users/u9/spaces': { items: [], total: 0 },
      'post /reports': () => { throw backendError(409, 'You already reported this. Our team will look at it.') },
    })
    const { unmount } = renderApp('/users/u9')
    await userEvent.click(await screen.findByRole('button', { name: 'Report this profile' }))
    await userEvent.selectOptions(screen.getByLabelText('Why are you reporting this?'), 'scam')
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('You already reported this.')
    unmount()

    fakeApi({ 'get /auth/me': { user: renter }, 'get /users/1': { user: { ...profile, id: 1 } }, 'get /users/1/spaces': { items: [], total: 0 } })
    const own = renderApp('/users/1')
    expect(await screen.findByRole('heading', { name: 'Hana Rauf' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Report this profile' })).not.toBeInTheDocument()
    own.unmount()

    fakeApi({ 'get /users/u9': { user: profile }, 'get /users/u9/spaces': { items: [], total: 0 } }) // logged out
    renderApp('/users/u9')
    expect(await screen.findByRole('heading', { name: 'Hana Rauf' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Report this profile' })).not.toBeInTheDocument()
  })
})
