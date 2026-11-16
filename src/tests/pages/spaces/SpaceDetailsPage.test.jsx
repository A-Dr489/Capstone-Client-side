import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { backendError, fakeApi, owner, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))
vi.mock('../../../components/ui/map/MapPicker', () => ({
  default: ({ lat, lng }) => <div>Map pin at {lat}, {lng}</div>,
}))
// The calendar has its own tests; here it only has to appear with the right space.
vi.mock('../../../components/ui/space/AvailabilityCalendar', () => ({
  default: ({ spaceId }) => <div>Calendar of {spaceId}</div>,
}))

const space = {
  id: 'mock-space-3',
  title: 'Quiet study room – Azadi',
  description: 'A calm room for studying.',
  categoryId: 2,
  categoryName: 'Study room',
  capacity: 4,
  areaM2: 20,
  city: 'Sulaimani',
  lat: 35.56,
  lng: 45.43,
  landmark: 'Next to the blue pharmacy',
  addressText: 'Azadi, building 12, floor 2',
  amenities: [{ id: 1, name: 'Wi-Fi' }, { id: 3, name: 'Whiteboard' }],
  extraFeatures: ['Tea and water'],
  hourlyPriceIqd: 8000,
  securityDepositIqd: 25000,
  paymentTiming: 'end',
  houseRules: 'No smoking.',
  minHours: 1,
  maxHours: 4,
  advanceNoticeHours: 2,
  bufferMinutes: 30,
  photos: [
    { id: 'p1', url: '/uploads/p1.jpg', position: 0 },
    { id: 'p2', url: '/uploads/p2.jpg', position: 1 },
  ],
  avgRating: 4.5,
  reviewCount: 2,
  publishedAt: '2026-10-01T09:00:00Z',
  owner: { id: 'mock-user-1', fullName: 'Shilan Ahmed', profilePhotoUrl: null, memberSince: '2026-09-14T09:00:00Z' },
}

function review(n, rating) {
  return { id: `r${n}`, rating, comment: `Comment ${n}`, renterName: `Renter ${n}`, renterPhoto: null, createdAt: '2026-10-10T15:00:00Z' }
}

describe('SpaceDetailsPage', () => {
  it('shows the space: details, amenities, rules, price, location and owner', async () => {
    fakeApi({ 'get /spaces/mock-space-3': { space }, 'get /spaces/mock-space-3/reviews': { items: [], total: 0 } })
    renderApp('/spaces/mock-space-3')

    expect(await screen.findByRole('heading', { level: 1, name: 'Quiet study room – Azadi' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Rated 4.5 out of 5 from 2 reviews' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Photo 1 of 2: Quiet study room – Azadi' })).toBeInTheDocument()
    expect(screen.getByText('A calm room for studying.')).toBeInTheDocument()
    expect(screen.getByText('Up to 4 people')).toBeInTheDocument()
    expect(screen.getByText('Wi-Fi')).toBeInTheDocument()
    expect(screen.getByText('Tea and water')).toBeInTheDocument()
    expect(screen.getByText('Book at least 2 hours before the start.')).toBeInTheDocument()
    expect(screen.getByText(/keeps 30 minutes free after each booking/)).toBeInTheDocument()
    expect(screen.getByText('No smoking.')).toBeInTheDocument()
    expect(screen.getByText('Calendar of mock-space-3')).toBeInTheDocument()

    // location: pin, landmark, address, Google Maps
    expect(screen.getByText('Map pin at 35.56, 45.43')).toBeInTheDocument()
    expect(screen.getByText('Next to the blue pharmacy')).toBeInTheDocument()
    expect(screen.getByText('Azadi, building 12, floor 2, Sulaimani')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute(
      'href', 'https://www.google.com/maps/search/?api=1&query=35.56,45.43',
    )

    // owner: name and profile link, never a phone number
    expect(screen.getByText('Member since September 2026')).toBeInTheDocument()
    expect(screen.queryByText(/\+964/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /call|phone/i })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View profile' })).toHaveAttribute('href', '/users/mock-user-1')

    // price box: price, deposit, payment; logged out, so booking and messages ask to log in
    const priceBox = screen.getByRole('complementary', { name: 'Price' })
    expect(within(priceBox).getByText('8,000 IQD')).toBeInTheDocument()
    expect(within(priceBox).getByText('25,000 IQD')).toBeInTheDocument()
    expect(within(priceBox).getByText('In cash, at the end of the booking')).toBeInTheDocument()
    expect(within(priceBox).getByRole('link', { name: 'Log in to book' })).toHaveAttribute('href', '/login')
    expect(within(priceBox).getByText(/Instant booking/)).toBeInTheDocument()
    expect(within(priceBox).getByRole('link', { name: 'Log in to message the owner' })).toHaveAttribute('href', '/login')

    expect(screen.getByText(/No reviews yet/)).toBeInTheDocument()
  })

  it('moves through the photos with the arrows and thumbnails', async () => {
    fakeApi({ 'get /spaces/mock-space-3': { space }, 'get /spaces/mock-space-3/reviews': { items: [], total: 0 } })
    renderApp('/spaces/mock-space-3')
    await userEvent.click(await screen.findByRole('button', { name: 'Next photo' }))
    expect(screen.getByRole('img', { name: /Photo 2 of 2/ })).toHaveAttribute('src', '/uploads/p2.jpg')
    await userEvent.click(screen.getByRole('button', { name: 'Show photo 1' }))
    expect(screen.getByRole('img', { name: /Photo 1 of 2/ })).toBeInTheDocument()
  })

  it('shows "No deposit", payment at the start, and fewer details when the owner left them out', async () => {
    const plain = { ...space, securityDepositIqd: 0, paymentTiming: 'start', houseRules: null, description: null, amenities: [], extraFeatures: [], landmark: null, bufferMinutes: 0, advanceNoticeHours: 0, minHours: 2, maxHours: 2 }
    fakeApi({ 'get /spaces/mock-space-3': { space: plain }, 'get /spaces/mock-space-3/reviews': { items: [], total: 0 } })
    renderApp('/spaces/mock-space-3')
    expect(await screen.findByText('No deposit')).toBeInTheDocument()
    expect(screen.getByText('In cash, at the start of the booking')).toBeInTheDocument()
    expect(screen.getByText('You can book right up to the start time.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Amenities' })).not.toBeInTheDocument()
    expect(screen.queryByText(/minutes free after each booking/)).not.toBeInTheDocument()
    expect(screen.getAllByText(/Exactly 2 hours/).length).toBeGreaterThan(0)
  })

  it('lists reviews and loads more of them', async () => {
    const all = Array.from({ length: 12 }, (_, i) => review(i + 1, i % 2 ? 4 : 5))
    fakeApi({
      'get /spaces/mock-space-3': { space },
      'get /spaces/mock-space-3/reviews': (data, query) => ({ items: all.slice((query.page - 1) * 10, query.page * 10), total: 12 }),
    })
    renderApp('/spaces/mock-space-3')

    expect(await screen.findByText('Comment 1')).toBeInTheDocument()
    expect(screen.getByText('(12)')).toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: '5 out of 5 stars' }).length).toBeGreaterThan(0)
    expect(screen.queryByText('Comment 11')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Show more reviews' }))
    expect(await screen.findByText('Comment 12')).toBeInTheDocument()
    expect(apiCall).toHaveBeenCalledWith('get', '/spaces/mock-space-3/reviews', null, { page: 2, limit: 10 })
    expect(screen.queryByRole('button', { name: 'Show more reviews' })).not.toBeInTheDocument()
  })

  it('says the space is not available when it is not published or does not exist', async () => {
    fakeApi({
      'get /spaces/gone': () => {
        throw backendError(404, 'Space not found')
      },
    })
    renderApp('/spaces/gone')
    expect(await screen.findByRole('heading', { name: "This space isn't available" })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Find another space' })).toHaveAttribute('href', '/')
  })

  it('shows other errors as they are', async () => {
    fakeApi({
      'get /spaces/mock-space-3': () => {
        throw backendError(0, 'Cannot reach the server. Check your internet connection.')
      },
    })
    renderApp('/spaces/mock-space-3')
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server')
  })

  it('"Back to search" goes to the home page when the space was opened directly', async () => {
    fakeApi({ 'get /spaces/mock-space-3': { space }, 'get /spaces/mock-space-3/reviews': { items: [], total: 0 } })
    renderApp('/spaces/mock-space-3')
    await userEvent.click(await screen.findByRole('button', { name: 'Back to search' }))
    expect(await screen.findByLabelText('Category')).toBeInTheDocument() // the search page
  })

  describe('your review (Phase 4.A)', () => {
    const mine = { id: 'r9', rating: 5, comment: 'Loved it.', createdAt: '2026-11-10T10:00:00Z', updatedAt: '2026-11-10T10:00:00Z' }

    it('lets a renter with a completed booking post a review, and loads the list again', async () => {
      let posted = null
      fakeApi({
        'get /auth/me': { user: renter },
        'get /spaces/mock-space-3': { space },
        'get /spaces/mock-space-3/reviews': () => (posted ? { items: [review(9, 4)], total: 1 } : { items: [], total: 0 }),
        'get /spaces/mock-space-3/my-review': { review: null, canReview: true },
        'post /spaces/mock-space-3/review': (body) => (posted = { review: { ...mine, ...body } }),
      })
      renderApp('/spaces/mock-space-3')
      expect(await screen.findByRole('heading', { name: 'Review this space' })).toBeInTheDocument()
      await userEvent.click(screen.getByRole('radio', { name: '4 stars' }))
      await userEvent.click(screen.getByRole('button', { name: 'Post review' }))
      expect(await screen.findByRole('heading', { name: 'Your review' })).toBeInTheDocument()
      expect(await screen.findByText('Comment 9')).toBeInTheDocument() // the list, loaded again
    })

    it('shows the review already written, with Edit and Delete, instead of the form', async () => {
      fakeApi({
        'get /auth/me': { user: renter },
        'get /spaces/mock-space-3': { space },
        'get /spaces/mock-space-3/reviews': { items: [], total: 0 },
        'get /spaces/mock-space-3/my-review': { review: mine, canReview: true },
      })
      renderApp('/spaces/mock-space-3')
      expect(await screen.findByRole('heading', { name: 'Your review' })).toBeInTheDocument()
      expect(screen.getByText('Loved it.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Post review' })).not.toBeInTheDocument()
    })

    it('shows nothing to someone without a completed booking, and never asks for the owner or a visitor', async () => {
      fakeApi({
        'get /auth/me': { user: renter },
        'get /spaces/mock-space-3': { space },
        'get /spaces/mock-space-3/reviews': { items: [], total: 0 },
        'get /spaces/mock-space-3/my-review': { review: null, canReview: false },
      })
      const { unmount } = renderApp('/spaces/mock-space-3')
      expect(await screen.findByRole('heading', { level: 1, name: space.title })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Review this space' })).not.toBeInTheDocument()
      unmount()

      fakeApi({ 'get /auth/me': { user: { ...owner, id: 'mock-user-1' } }, 'get /spaces/mock-space-3': { space }, 'get /spaces/mock-space-3/reviews': { items: [], total: 0 } })
      renderApp('/spaces/mock-space-3')
      expect(await screen.findByRole('heading', { level: 1, name: space.title })).toBeInTheDocument()
      expect(apiCall.mock.calls.some(([, u]) => u === '/spaces/mock-space-3/my-review')).toBe(false)
    })
  })
})
