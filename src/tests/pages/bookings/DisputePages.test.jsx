import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { backendError, fakeApi, owner, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

const HOUR = 3600000
const inHours = (h) => new Date(Date.now() + h * HOUR).toISOString()
const steps = Object.fromEntries(['check_in', 'deposit_paid', 'payment', 'deposit_returned', 'check_out'].map((s) => [s, { renter: null, owner: null }]))
const booking = {
  id: 'b1', status: 'missed', myRole: 'renter', startAt: inHours(-12), endAt: inHours(-10), hours: 2, attendees: 2, purpose: '',
  totalPriceIqd: 20000, depositIqd: 0, paymentTiming: 'end', requiresApproval: false, expiresAt: null, createdAt: inHours(-48),
  declineReason: null, cancelReason: null, cancelledBy: null, isLateCancellation: false, confirmations: steps, depositKept: null,
  space: { id: 's1', title: 'Workshop room', coverPhotoUrl: null, city: 'Sulaimani', landmark: 'x', addressText: 'y', lat: 35.5, lng: 45.4 },
  renter: { id: 1, fullName: 'Dara Kamal', profilePhotoUrl: null },
  owner: { id: 2, fullName: 'Shilan Omer', profilePhotoUrl: null },
}
const dispute = (extra) => ({
  id: 'd1', bookingId: 'b1', status: 'awaiting_response', kind: 'no_show', openedBy: 'renter', myRole: 'renter',
  openedAt: inHours(-2), statement: { text: 'The owner never came.', photos: [], at: inHours(-2) }, reply: null, replyDueAt: inHours(46), resolution: null,
  booking: { id: 'b1', status: 'missed', startAt: booking.startAt, endAt: booking.endAt, space: { id: 's1', title: 'Workshop room' } },
  renter: booking.renter, owner: booking.owner,
  ...extra,
})

describe('disputes (Phase 4.B)', () => {
  it('offers "Report a problem" on a closed booking, or the link to its dispute', async () => {
    fakeApi({ 'get /auth/me': { user: renter }, 'get /bookings/b1': { booking }, 'get /bookings/b1/dispute': { dispute: null, canOpen: true, openUntil: inHours(38) } })
    const { unmount } = renderApp('/bookings/b1')
    expect(await screen.findByRole('link', { name: 'Report a problem' })).toHaveAttribute('href', '/bookings/b1/report')
    unmount()

    fakeApi({ 'get /auth/me': { user: renter }, 'get /bookings/b1': { booking }, 'get /bookings/b1/dispute': { dispute: dispute(), canOpen: false, openUntil: inHours(38) } })
    renderApp('/bookings/b1')
    expect(await screen.findByRole('link', { name: 'See the dispute' })).toHaveAttribute('href', '/disputes/d1')
    expect(screen.getByText('Waiting for a reply')).toBeInTheDocument()
  })

  it('reports a problem: type and description required, sent with the photos as one form', async () => {
    fakeApi({
      'get /auth/me': { user: renter },
      'get /bookings/b1': { booking },
      'get /bookings/b1/dispute': { dispute: null, canOpen: true, openUntil: inHours(38) },
      'post /bookings/b1/dispute': { dispute: dispute() },
      'get /disputes/d1': { dispute: dispute() },
    })
    renderApp('/bookings/b1/report')
    await userEvent.click(await screen.findByRole('button', { name: 'Send report' }))
    expect(screen.getByText('Choose what the problem is about.')).toBeInTheDocument()
    expect(screen.getByText('Describe what happened.')).toBeInTheDocument()

    // The renter's own list: no "House rules broken" or "Damage"
    const kinds = screen.getByLabelText('What is it about?')
    expect(screen.getByRole('option', { name: 'Space not as described' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'House rules broken' })).not.toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Damage' })).not.toBeInTheDocument()
    await userEvent.selectOptions(kinds, 'no_show')
    await userEvent.type(screen.getByLabelText(/What happened\?/), 'The owner never came.')
    await userEvent.upload(screen.getByLabelText('Photos (optional)'), new File(['x'], 'door.jpg', { type: 'image/jpeg' }))
    expect(screen.getByRole('button', { name: 'Remove door.jpg' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }))

    const sent = apiCall.mock.calls.find(([m, u]) => m === 'post' && u === '/bookings/b1/dispute')[2]
    expect(sent.get('kind')).toBe('no_show')
    expect(sent.get('description')).toBe('The owner never came.')
    expect(sent.getAll('photos').map((f) => f.name)).toEqual(['door.jpg'])
    expect(await screen.findByRole('heading', { name: 'Problem: No-show' })).toBeInTheDocument() // the dispute page
  })

  it("shows the owner the owner's list of types", async () => {
    fakeApi({
      'get /auth/me': { user: owner },
      'get /bookings/b1': { booking: { ...booking, myRole: 'owner' } },
      'get /bookings/b1/dispute': { dispute: null, canOpen: true, openUntil: inHours(38) },
    })
    renderApp('/bookings/b1/report')
    expect(await screen.findByRole('option', { name: 'House rules broken' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Damage' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Space not as described' })).not.toBeInTheDocument()
  })

  it('lets the other side reply once; the reporter waits', async () => {
    fakeApi({
      'get /auth/me': { user: owner },
      'get /disputes/d1': { dispute: dispute({ myRole: 'owner' }) },
      'post /disputes/d1/reply': (form) => ({ dispute: dispute({ myRole: 'owner', status: 'under_review', reply: { text: form.get('text'), photos: [], at: inHours(0) } }) }),
    })
    const { unmount } = renderApp('/disputes/d1')
    expect(await screen.findByText('The owner never came.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Send reply' }))
    expect(screen.getByText('Write your side of the story.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Your side of the story'), 'I waited inside.')
    await userEvent.click(screen.getByRole('button', { name: 'Send reply' }))
    expect(await screen.findByText('I waited inside.')).toBeInTheDocument()
    expect(screen.getByText('Under review')).toBeInTheDocument()
    unmount()

    fakeApi({ 'get /auth/me': { user: renter }, 'get /disputes/d1': { dispute: dispute() } })
    renderApp('/disputes/d1')
    expect(await screen.findByText(/Waiting for Shilan to reply/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send reply' })).not.toBeInTheDocument()
  })

  it("shows the team's decision, and refuses someone else", async () => {
    const resolution = { decision: 'The owner was there; the renter never came.', action: 'strike', target: 'renter', suspendDays: null, at: inHours(-1) }
    fakeApi({ 'get /auth/me': { user: renter }, 'get /disputes/d1': { dispute: dispute({ status: 'resolved', resolution }) } })
    const { unmount } = renderApp('/disputes/d1')
    expect(await screen.findByText('The owner was there; the renter never came.')).toBeInTheDocument()
    expect(screen.getByText('Dara Kamal (the renter) received a strike.')).toBeInTheDocument()
    expect(screen.queryByText(/owes/)).not.toBeInTheDocument()
    expect(screen.getByText("Shilan didn't reply in time.")).toBeInTheDocument() // the renter reported; the owner didn't answer
    unmount()

    fakeApi({ 'get /auth/me': { user: renter }, 'get /disputes/d1': () => { throw backendError(403, 'Not yours') } })
    renderApp('/disputes/d1')
    expect(await screen.findByRole('heading', { name: "This dispute isn't available" })).toBeInTheDocument()
  })
})
