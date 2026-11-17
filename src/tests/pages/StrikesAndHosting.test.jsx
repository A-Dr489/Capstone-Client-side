import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../utils/apiCall'
import { fakeApi, owner, renderApp, renter } from '../testUtils'

vi.mock('../../utils/apiCall', () => ({ default: vi.fn() }))

const HOUR = 3600000
const inHours = (h) => new Date(Date.now() + h * HOUR).toISOString()
const blocked = { strikes: 4, blocked: true, bookingBlockedUntil: '2026-11-23T10:00:00Z' }
const steps = Object.fromEntries(['check_in', 'deposit_paid', 'payment', 'deposit_returned', 'check_out'].map((s) => [s, { renter: null, owner: null }]))
const booking = {
  id: 'b1', status: 'accepted', myRole: 'renter', startAt: inHours(5), endAt: inHours(7), hours: 2, attendees: 2, purpose: '',
  totalPriceIqd: 20000, depositIqd: 0, paymentTiming: 'end', requiresApproval: false, expiresAt: null, createdAt: inHours(-48),
  declineReason: null, cancelReason: null, cancelledBy: null, isLateCancellation: false, confirmations: steps, depositKept: null,
  space: { id: 's1', title: 'Workshop room', coverPhotoUrl: null, city: 'Sulaimani', landmark: 'x', addressText: 'y', lat: 35.5, lng: 45.4 },
  renter: { id: 1, fullName: 'Dara Kamal', profilePhotoUrl: null }, owner: { id: 2, fullName: 'Shilan Omer', profilePhotoUrl: null },
}
const card = (id, status, extra) => ({ id, title: `Space ${id}`, status, categoryName: 'Study room', capacity: 4, city: 'Erbil', hourlyPriceIqd: 10000, coverPhotoUrl: null, publishedAt: '2026-10-01T00:00:00Z', ...extra })

describe('the strike system (Phase 4.C)', () => {
  it('shows a red banner while blocked from booking', async () => {
    fakeApi({ 'get /auth/me': { user: renter }, 'get /users/me/standing': blocked, 'get /bookings': { items: [], total: 0 } })
    renderApp('/bookings')
    expect(await screen.findByText(/You can't book or take bookings until/)).toBeInTheDocument()
  })

  it('says which strike a late cancellation will be', async () => {
    fakeApi({ 'get /auth/me': { user: renter }, 'get /users/me/standing': { strikes: 1, blocked: false, bookingBlockedUntil: null }, 'get /bookings/b1': { booking } })
    renderApp('/bookings/b1')
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel booking' }))
    expect(await screen.findByText(/it is your 2nd strike \(a warning; the 4th blocks booking for 7 days\)/)).toBeInTheDocument()
  })
})

describe('host dashboard changes (Phase 4.C)', () => {
  it('asks before pausing a space with upcoming bookings, and lets a paused space without bookings be deleted', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    fakeApi({
      'get /auth/me': { user: owner },
      'get /spaces/mine': { items: [card('a', 'published'), card('b', 'paused'), card('c', 'paused'), card('d', 'removed', { removedReason: 'Fake photos.' })], total: 4 },
      'get /bookings': (data, query) => (query.tab === 'upcoming' ? { items: [{ id: 'k1', space: { id: 'a' } }, { id: 'k2', space: { id: 'c' } }], total: 2 } : { items: [], total: 0 }),
      'delete /spaces/b': { ok: true, status: 'deleted' },
    })
    renderApp('/host')
    const cards = await screen.findAllByRole('article')

    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('You have 1 upcoming booking for this space.'))
    expect(apiCall.mock.calls.some(([m, u]) => m === 'post' && u === '/spaces/a/pause')).toBe(false)

    const deletes = screen.getAllByRole('button', { name: 'Delete' })
    expect(deletes).toHaveLength(2) // the two paused spaces
    expect(deletes[1]).toBeDisabled() // space c has a booking to come
    expect(screen.getByText('Cancel or finish its upcoming bookings first to delete it.')).toBeInTheDocument()
    confirm.mockReturnValue(true)
    await userEvent.click(deletes[0])
    expect(apiCall).toHaveBeenCalledWith('delete', '/spaces/b')
    expect(cards[3]).toHaveTextContent('Removed by RoomBnB: “Fake photos.” It can\'t be published again.')
  })
})
