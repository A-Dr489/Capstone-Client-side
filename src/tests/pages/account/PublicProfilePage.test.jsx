import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import apiCall from '../../../utils/apiCall'
import { backendError, fakeApi, renderApp } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

const host = {
  id: 'u1',
  fullName: 'Shilan Ahmed',
  profilePhotoUrl: null,
  isOwner: true,
  lateCancellations: 0,
  memberSince: '2026-09-14T09:00:00Z',
}
const card = (n) => ({
  id: `s${n}`, title: `Room ${n}`, categoryName: 'Study room', capacity: 4, city: 'Erbil',
  hourlyPriceIqd: 9000, avgRating: null, reviewCount: 0, coverPhotoUrl: null,
})

describe('PublicProfilePage', () => {
  it("shows the person's public details and their spaces", async () => {
    fakeApi({ 'get /users/u1': { user: host }, 'get /users/u1/spaces': { items: [card(1), card(2)], total: 2 } })
    renderApp('/users/u1')

    expect(await screen.findByRole('heading', { level: 1, name: 'Shilan Ahmed' })).toBeInTheDocument()
    expect(screen.getByText('Member since September 2026')).toBeInTheDocument()
    expect(screen.getByText('Hosts spaces on RoomBnB')).toBeInTheDocument()
    expect(screen.queryByText(/late cancellation/)).not.toBeInTheDocument()
    expect(screen.queryByText(/verified/i)).not.toBeInTheDocument() // no ID badges (may be dropped)

    const list = await screen.findByRole('region', { name: "Shilan's spaces" })
    expect(within(list).getByRole('link', { name: /Room 1/ })).toHaveAttribute('href', '/spaces/s1')
    expect(within(list).getAllByRole('link')).toHaveLength(2)
    expect(apiCall).toHaveBeenCalledWith('get', '/users/u1/spaces', null, { limit: 100 })
  })

  it('shows late cancellations, and says when the person has no spaces', async () => {
    fakeApi({
      'get /users/u2': { user: { ...host, id: 'u2', fullName: 'Dara Kamal', isOwner: false, lateCancellations: 2 } },
      'get /users/u2/spaces': { items: [], total: 0 },
    })
    renderApp('/users/u2')
    expect(await screen.findByText('2 late cancellations')).toBeInTheDocument()
    expect(screen.queryByText('Hosts spaces on RoomBnB')).not.toBeInTheDocument()
    expect(await screen.findByText('Dara has no spaces listed right now.')).toBeInTheDocument()
  })

  it('says the profile is not available for an unknown user', async () => {
    fakeApi({
      'get /users/nobody': () => {
        throw backendError(404, 'User not found')
      },
      'get /users/nobody/spaces': { items: [], total: 0 },
    })
    renderApp('/users/nobody')
    expect(await screen.findByRole('heading', { name: "This profile isn't available" })).toBeInTheDocument()
  })

  it('still shows the person when their spaces fail to load', async () => {
    fakeApi({
      'get /users/u1': { user: host },
      'get /users/u1/spaces': () => {
        throw backendError(500, 'Something went wrong. Please try again.')
      },
    })
    renderApp('/users/u1')
    expect(await screen.findByRole('heading', { level: 1, name: 'Shilan Ahmed' })).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong')
  })
})
