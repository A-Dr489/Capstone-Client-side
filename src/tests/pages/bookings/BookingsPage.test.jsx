import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { emitSocket, fakeApi, owner, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

function item(n, extra) {
  return {
    id: `b${n}`, status: 'accepted', startAt: '2030-01-07T15:00:00Z', endAt: '2030-01-07T17:00:00Z', hours: 2, attendees: 3,
    totalPriceIqd: 20000, requiresApproval: true, expiresAt: null,
    space: { id: 's1', title: `Room ${n}`, coverPhotoUrl: null, city: 'Sulaimani' },
    otherPerson: { id: 'u5', fullName: 'Shilan Ahmed', profilePhotoUrl: null },
    ...extra,
  }
}

// The query of the last GET /bookings.
function lastQuery() {
  return apiCall.mock.calls.filter(([m, u]) => m === 'get' && u === '/bookings').at(-1)[3]
}

describe('BookingsPage', () => {
  it("shows a renter's upcoming bookings, without the owner switch", async () => {
    fakeApi({ 'get /auth/me': { user: renter }, 'get /bookings': { items: [item(1)], total: 1 } })
    renderApp('/bookings')

    const row = await screen.findByRole('link', { name: /Room 1/ })
    expect(row).toHaveAttribute('href', '/bookings/b1')
    expect(within(row).getByText('Confirmed')).toBeInTheDocument()
    expect(within(row).getByText(/Mon 7 Jan 2030, 18:00 – 20:00 · 2 hours/)).toBeInTheDocument()
    expect(within(row).getByText(/Hosted by Shilan Ahmed · 3 people · 20,000 IQD/)).toBeInTheDocument()
    expect(lastQuery()).toEqual({ as: 'renter', tab: 'upcoming', page: 1, limit: 20 })
    expect(screen.queryByRole('group', { name: 'Whose bookings' })).not.toBeInTheDocument()
  })

  it('changes tab, and says when a tab is empty', async () => {
    fakeApi({ 'get /auth/me': { user: renter }, 'get /bookings': (data, query) => ({ items: query.tab === 'upcoming' ? [item(1)] : [], total: query.tab === 'upcoming' ? 1 : 0 }) })
    renderApp('/bookings')
    await screen.findByRole('link', { name: /Room 1/ })

    await userEvent.click(screen.getByRole('button', { name: 'Past' }))
    expect(await screen.findByText(/Your finished, declined and cancelled bookings/)).toBeInTheDocument()
    expect(lastQuery()).toMatchObject({ as: 'renter', tab: 'past' })
    expect(screen.getByRole('button', { name: 'Past' })).toHaveAttribute('aria-current', 'page')
  })

  it("opens an owner on their spaces' bookings, with the answer-by time, and switches to the ones they made", async () => {
    fakeApi({
      'get /auth/me': { user: owner },
      'get /bookings': (data, query) =>
        query.as === 'owner'
          ? { items: [item(2, { status: 'pending', expiresAt: '2030-01-06T09:00:00Z', otherPerson: { id: 'u7', fullName: 'Sara Mahmoud' } })], total: 1 }
          : { items: [], total: 0 },
    })
    renderApp('/bookings?tab=requests')

    const row = await screen.findByRole('link', { name: /Room 2/ })
    expect(screen.getByRole('button', { name: 'Bookings of my spaces' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(row).getByText('Needs your answer')).toBeInTheDocument()
    expect(within(row).getByText(/Booked by Sara Mahmoud/)).toBeInTheDocument()
    expect(within(row).getByText(/Answer by Sun 6 Jan 2030, 12:00/)).toBeInTheDocument()
    expect(lastQuery()).toMatchObject({ as: 'owner', tab: 'requests' })

    await userEvent.click(screen.getByRole('button', { name: 'Bookings I made' }))
    expect(await screen.findByText(/no requests waiting for an owner's answer/)).toBeInTheDocument()
    expect(lastQuery()).toMatchObject({ as: 'renter', tab: 'requests' })
  })

  it('loads the tab again, keeping the list on screen, when a booking changes live', async () => {
    let items = [item(1)]
    fakeApi({ 'get /auth/me': { user: renter }, 'get /bookings': () => ({ items, total: items.length }) })
    renderApp('/bookings')
    await screen.findByRole('link', { name: /Room 1/ })
    items = [item(1), item(2)]
    emitSocket('booking:updated', { bookingId: 'b2' })
    expect(screen.getByRole('link', { name: /Room 1/ })).toBeInTheDocument() // no spinner in between
    expect(await screen.findByRole('link', { name: /Room 2/ })).toBeInTheDocument()
  })

  it('"Show more bookings" adds the next page', async () => {
    const all = Array.from({ length: 23 }, (_, i) => item(i + 1))
    fakeApi({ 'get /auth/me': { user: renter }, 'get /bookings': (data, query) => ({ items: all.slice((query.page - 1) * 20, query.page * 20), total: 23 }) })
    renderApp('/bookings')
    await screen.findByText('Showing 20 of 23')
    await userEvent.click(screen.getByRole('button', { name: 'Show more bookings' }))
    await waitFor(() => expect(screen.getAllByRole('link', { name: /Room \d+/ })).toHaveLength(23))
  })
})
