import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { fakeApi, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))
vi.mock('../../../components/ui/map/MapPicker', () => ({ default: () => <div>Map</div> }))

describe('NewSpacePage', () => {
  it('needs a title', async () => {
    fakeApi({ 'get /auth/me': { user: renter } })
    renderApp('/host/spaces/new')
    await userEvent.click(await screen.findByRole('button', { name: 'Create draft' }))
    expect(screen.getByText('Give your space a title.')).toBeInTheDocument()
    expect(apiCall).not.toHaveBeenCalledWith('post', '/spaces', expect.anything())
  })

  it('creates the draft and opens the full form', async () => {
    const draft = {
      id: 9, status: 'draft', title: 'Music room', description: '', categoryId: null, capacity: null, areaM2: null,
      city: 'Sulaimani', lat: null, lng: null, landmark: '', addressText: '', amenityIds: [], extraFeatures: [],
      hourlyPriceIqd: null, securityDepositIqd: null, paymentTiming: 'start', houseRules: '', photos: [],
      updatedAt: '2026-10-04T09:00:00Z',
    }
    fakeApi({
      'get /auth/me': { user: renter },
      'post /spaces': { space: draft },
      'get /spaces/9/manage': { space: draft },
      'get /categories': { items: [] },
      'get /amenities': { items: [] },
    })
    renderApp('/host/spaces/new')
    await userEvent.type(await screen.findByLabelText('Title'), '  Music room ')
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }))

    expect(apiCall).toHaveBeenCalledWith('post', '/spaces', { title: 'Music room' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Music room' })).toBeInTheDocument()
  })
})
