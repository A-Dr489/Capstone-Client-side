import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { backendError, emitSocket, fakeApi, owner, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

const HOUR = 3600000
const inHours = (h) => new Date(Date.now() + h * HOUR).toISOString()

function booking(extra) {
  return {
    id: 'b1', status: 'pending', myRole: 'owner', startAt: inHours(72), endAt: inHours(74), hours: 2, attendees: 3,
    purpose: 'Pottery class', totalPriceIqd: 24000, depositIqd: 20000, paymentTiming: 'start', requiresApproval: true,
    expiresAt: inHours(10), createdAt: inHours(-2), declineReason: null, cancelReason: null, cancelledBy: null,
    isLateCancellation: false,
    confirmations: Object.fromEntries(['check_in', 'deposit_paid', 'payment', 'deposit_returned', 'check_out'].map((s) => [s, { renter: null, owner: null }])),
    depositKept: null,
    space: { id: 's1', title: 'Workshop room', coverPhotoUrl: null, city: 'Sulaimani', landmark: 'Behind Azadi Park', addressText: 'Sarchinar Road 40', lat: 35.57, lng: 45.4 },
    renter: { id: 'u3', fullName: 'Sara Mahmoud', profilePhotoUrl: null, phone: '+9647501112233' },
    owner: { id: 'u2', fullName: 'Shilan Omer', profilePhotoUrl: null },
    ...extra,
  }
}

describe('BookingDetailsPage', () => {
  it("shows the owner the request, the renter's phone, and accepts it", async () => {
    fakeApi({
      'get /auth/me': { user: owner },
      'get /bookings/b1': { booking: booking() },
      'post /bookings/b1/accept': { booking: booking({ status: 'accepted', expiresAt: null }) },
    })
    renderApp('/bookings/b1')

    expect(await screen.findByRole('heading', { level: 1, name: 'Workshop room' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(/Sara Mahmoud wants to book. Answer by/)
    expect(screen.getByRole('link', { name: '+964 750 111 2233' })).toHaveAttribute('href', 'tel:+9647501112233')
    expect(screen.getByText('Pottery class')).toBeInTheDocument()
    expect(screen.getByText('24,000 IQD')).toBeInTheDocument()
    expect(screen.getByText('Sarchinar Road 40, Sulaimani')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Message the renter' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Accept request' }))
    expect(await screen.findByText('Confirmed')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(/Confirmed. Sara Mahmoud is coming on/)
    expect(screen.queryByRole('button', { name: 'Accept request' })).not.toBeInTheDocument()
  })

  it('asks the owner for a reason before declining', async () => {
    fakeApi({
      'get /auth/me': { user: owner },
      'get /bookings/b1': { booking: booking() },
      'post /bookings/b1/decline': (body) => ({ booking: booking({ status: 'declined', declineReason: body.reason }) }),
    })
    renderApp('/bookings/b1')
    await userEvent.click(await screen.findByRole('button', { name: 'Decline' }))
    await userEvent.click(screen.getByRole('button', { name: 'Decline request' }))
    expect(screen.getByText('Tell the renter why.')).toBeInTheDocument()
    expect(apiCall.mock.calls.some(([, u]) => u === '/bookings/b1/decline')).toBe(false)

    await userEvent.type(screen.getByLabelText(/Why\? Sara Mahmoud will see this/), 'Closed for repairs')
    await userEvent.click(screen.getByRole('button', { name: 'Decline request' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Declined: “Closed for repairs”')
  })

  it('shows the renter no phone and no answer buttons, only "Cancel request"', async () => {
    const mine = booking({ myRole: 'renter', renter: { id: 'u1', fullName: 'Dara Kamal', profilePhotoUrl: null } })
    fakeApi({ 'get /auth/me': { user: renter }, 'get /bookings/b1': { booking: mine } })
    renderApp('/bookings/b1')
    await screen.findByRole('heading', { level: 1, name: 'Workshop room' })
    expect(screen.getByRole('status')).toHaveTextContent(/Waiting for Shilan Omer to answer/)
    expect(screen.queryByText(/\+964/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Accept request' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel request' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Message your host' })).toBeInTheDocument()
  })

  it('warns about a late cancellation less than 24 hours before the start', async () => {
    const soon = booking({ myRole: 'renter', status: 'accepted', startAt: inHours(5), endAt: inHours(7), expiresAt: null })
    fakeApi({
      'get /auth/me': { user: renter },
      'get /bookings/b1': { booking: soon },
      'post /bookings/b1/cancel': (body) => ({
        booking: { ...soon, status: 'cancelled', cancelledBy: 'renter', cancelReason: body.reason, isLateCancellation: true },
      }),
    })
    renderApp('/bookings/b1')
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel booking' }))
    expect(screen.getByText(/late cancellation/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/The owner will see this/), 'Sick')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel it' }))
    expect(await screen.findByRole('status')).toHaveTextContent('You cancelled: “Sick” This was a late cancellation')
  })

  it("can't cancel a booking that has started", async () => {
    fakeApi({ 'get /auth/me': { user: renter }, 'get /bookings/b1': { booking: booking({ myRole: 'renter', status: 'accepted', startAt: inHours(-1), endAt: inHours(1) }) } })
    renderApp('/bookings/b1')
    await screen.findByRole('heading', { level: 1, name: 'Workshop room' })
    expect(screen.queryByRole('button', { name: /Cancel/ })).not.toBeInTheDocument()
  })

  it('checks in from the checklist, and shows only the steps that are open', async () => {
    const now = booking({ myRole: 'renter', status: 'accepted', startAt: inHours(-0.2), endAt: inHours(1.8), expiresAt: null })
    fakeApi({
      'get /auth/me': { user: renter },
      'get /bookings/b1': { booking: now },
      'post /bookings/b1/confirm': (body) => ({
        booking: { ...now, confirmations: { ...now.confirmations, [body.step]: { renter: new Date().toISOString(), owner: null } } },
      }),
    })
    renderApp('/bookings/b1')
    const steps = await screen.findByRole('region', { name: 'Check-in and payment' })
    expect(steps).toHaveTextContent('Deposit (20,000 IQD)')
    expect(screen.getAllByText('After you both check in.')).toHaveLength(4) // deposit, payment, deposit back, check-out
    await userEvent.click(screen.getByRole('button', { name: "I've arrived" }))

    expect(apiCall).toHaveBeenCalledWith('post', '/bookings/b1/confirm', { step: 'check_in' })
    expect(await screen.findByText(/Waiting for Shilan to confirm/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: "I've arrived" })).not.toBeInTheDocument()
  })

  it('shows the checklist error from the backend', async () => {
    const now = booking({ status: 'accepted', startAt: inHours(-0.2), endAt: inHours(1.8), expiresAt: null })
    fakeApi({
      'get /auth/me': { user: owner },
      'get /bookings/b1': { booking: now },
      'post /bookings/b1/confirm': () => {
        throw backendError(409, 'The booking time is over.')
      },
    })
    renderApp('/bookings/b1')
    await userEvent.click(await screen.findByRole('button', { name: 'The renter has arrived' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The booking time is over.')
  })

  it('sends the reason when the owner keeps the deposit', async () => {
    const both = { renter: '2030-01-01T00:00:00Z', owner: '2030-01-01T00:00:00Z' }
    const now = booking({ status: 'in_progress', startAt: inHours(-1), endAt: inHours(1), expiresAt: null })
    now.confirmations = { ...now.confirmations, check_in: both, deposit_paid: both, payment: both }
    fakeApi({
      'get /auth/me': { user: owner },
      'get /bookings/b1': { booking: now },
      'post /bookings/b1/keep-deposit': (body) => ({ booking: { ...now, depositKept: { reason: body.reason, at: new Date().toISOString() } } }),
    })
    renderApp('/bookings/b1')
    await userEvent.click(await screen.findByRole('button', { name: "I'm keeping the deposit" }))
    await userEvent.type(screen.getByLabelText('Why? Sara will see this.'), 'Broken chair')
    await userEvent.click(screen.getByRole('button', { name: 'Keep the deposit' }))
    expect(await screen.findByText(/You kept the deposit at .*: “Broken chair”/)).toBeInTheDocument()
    expect(apiCall).toHaveBeenCalledWith('post', '/bookings/b1/keep-deposit', { reason: 'Broken chair' })
    expect(screen.getByRole('button', { name: 'The renter has left' })).toBeInTheDocument()
  })

  it("reloads itself when the backend says this booking changed, and ignores other bookings", async () => {
    let current = booking({ myRole: 'renter', status: 'accepted', startAt: inHours(-0.2), endAt: inHours(1.8), expiresAt: null })
    fakeApi({ 'get /auth/me': { user: renter }, 'get /bookings/b1': () => ({ booking: current }) })
    renderApp('/bookings/b1')
    await screen.findByRole('heading', { level: 1, name: 'Workshop room' })
    const loads = () => apiCall.mock.calls.filter(([, u]) => u === '/bookings/b1').length
    const before = loads()

    emitSocket('booking:updated', { bookingId: 'other' })
    expect(loads()).toBe(before)

    current = { ...current, status: 'in_progress' }
    emitSocket('booking:updated', { bookingId: 'b1' })
    expect(await screen.findByText('In progress')).toBeInTheDocument()
    expect(loads()).toBe(before + 1)
  })

  it('says the booking is not available to someone else', async () => {
    fakeApi({
      'get /auth/me': { user: renter },
      'get /bookings/b1': () => {
        throw backendError(403, 'This is not your booking')
      },
    })
    renderApp('/bookings/b1')
    expect(await screen.findByRole('heading', { name: "This booking isn't available" })).toBeInTheDocument()
  })

  describe('review (Phase 4.A)', () => {
    const done = (extra) => booking({ status: 'completed', myRole: 'renter', expiresAt: null, review: null, ...extra })
    const saved = { id: 'r1', rating: 4, comment: 'Quiet and clean.', createdAt: inHours(-1), updatedAt: inHours(-1) }

    it('lets the renter review the space: stars are required, the comment is not', async () => {
      fakeApi({
        'get /auth/me': { user: renter },
        'get /bookings/b1': { booking: done() },
        'get /spaces/s1/my-review': { review: null, canReview: true },
        'post /spaces/s1/review': (body) => ({ review: { ...saved, rating: body.rating, comment: body.comment || null } }),
      })
      renderApp('/bookings/b1')
      expect(await screen.findByRole('heading', { name: 'Review this space' })).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Post review' }))
      expect(screen.getByText('Choose 1 to 5 stars.')).toBeInTheDocument()

      await userEvent.click(screen.getByRole('radio', { name: '4 stars' }))
      await userEvent.type(screen.getByLabelText('Comment (optional)'), '  Quiet and clean. ')
      await userEvent.click(screen.getByRole('button', { name: 'Post review' }))
      expect(apiCall).toHaveBeenCalledWith('post', '/spaces/s1/review', { rating: 4, comment: 'Quiet and clean.' })
      expect(await screen.findByRole('heading', { name: 'Your review' })).toBeInTheDocument()
      expect(screen.getByRole('img', { name: '4 out of 5 stars' })).toBeInTheDocument()
      expect(screen.getByText('Quiet and clean.')).toBeInTheDocument()
    })

    it('shows an existing review instead of the form, with Edit and Delete', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true)
      fakeApi({
        'get /auth/me': { user: renter },
        'get /bookings/b1': { booking: done() },
        'get /spaces/s1/my-review': { review: saved, canReview: true },
        'patch /spaces/s1/review': (body) => ({ review: { ...saved, ...body, updatedAt: inHours(0) } }),
        'delete /spaces/s1/review': { ok: true },
      })
      renderApp('/bookings/b1')
      expect(await screen.findByRole('heading', { name: 'Your review' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Post review' })).not.toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
      expect(screen.getByRole('radio', { name: '4 stars' })).toBeChecked()
      expect(screen.getByLabelText('Comment (optional)')).toHaveValue('Quiet and clean.')
      await userEvent.click(screen.getByRole('radio', { name: '2 stars' }))
      await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
      expect(await screen.findByRole('img', { name: '2 out of 5 stars' })).toBeInTheDocument()
      expect(screen.getByText(/edited/)).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
      expect(apiCall).toHaveBeenCalledWith('delete', '/spaces/s1/review')
      expect(await screen.findByRole('heading', { name: 'Review this space' })).toBeInTheDocument()
    })

    it("shows the owner the renter's review read only, and nothing on a timed-out booking", async () => {
      fakeApi({ 'get /auth/me': { user: owner }, 'get /bookings/b1': { booking: done({ myRole: 'owner', review: saved }) } })
      const { unmount } = renderApp('/bookings/b1')
      expect(await screen.findByRole('heading', { name: "Sara's review" })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
      unmount()

      fakeApi({ 'get /auth/me': { user: renter }, 'get /bookings/b1': { booking: done({ status: 'timed_out' }) } })
      renderApp('/bookings/b1')
      expect(await screen.findByText('Timed out')).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Review this space' })).not.toBeInTheDocument()
      expect(apiCall.mock.calls.some(([, u]) => u === '/spaces/s1/my-review')).toBe(false)
    })
  })
})
