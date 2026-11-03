import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import apiCall from '../../../utils/apiCall'
import { addDays, sulaimaniDate } from '../../../utils/format'
import { findMockRoute } from '../../../utils/mock/mockRoutes'
import { OTHER_SIDE_DELAY, db } from '../../../utils/mock/mockBookings'
import { fakeSocket } from '../../../utils/mock/fakeSocket'
import { timeOf } from '../../../utils/time'

// The booking mock reads the real space, its calendar and the user through apiCall; fake those here.
vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

const start = structuredClone(db.bookings) // the starting data, restored before each test
beforeEach(() => {
  db.bookings.splice(0, db.bookings.length, ...structuredClone(start))
})
afterEach(() => {
  vi.useRealTimers()
})

// Calls a mock route the way apiCall does.
function call(method, url, query, body) {
  const route = findMockRoute(method, url)
  if (!route) throw new Error(`No mock route for ${method} ${url}`)
  return route(query, body)
}

const tomorrow = addDays(sulaimaniDate(), 1)
const realSpace = {
  id: 'real-1', title: 'Real room', city: 'Erbil', capacity: 4, minHours: 1, maxHours: 4, hourlyPriceIqd: 10000,
  securityDepositIqd: 5000, paymentTiming: 'start', bufferMinutes: 0, landmark: 'Mall', addressText: 'Street 1',
  lat: 36.2, lng: 44, photos: [], owner: { id: 'owner-1', fullName: 'Karwan Omer', profilePhotoUrl: null },
}
// The real backend: the space, its calendar (free 17:00–21:00 tomorrow) and the logged-in user.
function realBackend(space = realSpace, user = { id: 'me-1', emailVerified: true }) {
  apiCall.mockImplementation(async (method, url) => {
    if (url === '/auth/me') return { user }
    if (url === `/spaces/${space.id}`) return { space }
    if (url === `/spaces/${space.id}/calendar`) {
      const day = (date, free) => ({ date, slots: Array.from({ length: 48 }, (_, i) => ({ start: timeOf(i * 30), status: free(i) ? 'free' : 'closed' })) })
      return { days: [day(tomorrow, (i) => i >= 34 && i < 42), day(addDays(tomorrow, 1), () => false)] }
    }
    throw new Error(`unexpected ${url}`)
  })
}
// 18:00–20:00 tomorrow, Sulaimani time
const window = { spaceId: 'real-1', startAt: `${tomorrow}T15:00:00.000Z`, endAt: `${tomorrow}T17:00:00.000Z` }

describe('mock bookings: lists and details', () => {
  it('lists each side and tab, soonest first (past: latest first)', async () => {
    const requests = await call('get', '/bookings', { as: 'owner', tab: 'requests' })
    expect(requests.total).toBe(3)
    expect(requests.items.map((b) => b.otherPerson.fullName)).toEqual(['Sara Mahmoud', 'Aram Ali', 'Lana Hussein'])
    const past = await call('get', '/bookings', { as: 'renter', tab: 'past' })
    expect(past.items.map((b) => b.status)).toEqual(['timed_out', 'completed', 'declined', 'cancelled', 'expired'])
    expect(Object.keys(past.items[0]).sort()).toEqual(
      ['attendees', 'endAt', 'expiresAt', 'hours', 'id', 'otherPerson', 'requiresApproval', 'space', 'startAt', 'status', 'totalPriceIqd'].sort(),
    )
  })

  it('gives the owner the renter phone, and never gives anyone the owner phone', async () => {
    const [ownerSide] = (await call('get', '/bookings', { as: 'owner', tab: 'requests' })).items
    const { booking } = await call('get', `/bookings/${ownerSide.id}`)
    expect(booking.myRole).toBe('owner')
    expect(booking.renter.phone).toBe('+9647501112233')

    const [renterSide] = (await call('get', '/bookings', { as: 'renter', tab: 'requests' })).items
    const mine = (await call('get', `/bookings/${renterSide.id}`)).booking
    expect(mine.myRole).toBe('renter')
    expect(mine.renter.phone).toBeUndefined()
    expect(mine.owner.phone).toBeUndefined()
  })

  it('turns waiting requests past their expiry into expired ones', async () => {
    const request = db.bookings.find((b) => b.role === 'owner' && b.status === 'pending')
    request.expiresAt = new Date(Date.now() - 1000).toISOString()
    const { booking } = await call('get', `/bookings/${request.id}`)
    expect(booking.status).toBe('expired')
    await expect(call('post', `/bookings/${request.id}/accept`)).rejects.toMatchObject({ status: 409 })
  })

  it('answers 404 for an unknown booking', async () => {
    await expect(call('get', '/bookings/mock-booking-999')).rejects.toMatchObject({ status: 404 })
  })
})

describe('mock bookings: answering and cancelling', () => {
  it('accepting a request declines the waiting requests that overlap it', async () => {
    const [sara, aram, lana] = (await call('get', '/bookings', { as: 'owner', tab: 'requests' })).items
    const { booking } = await call('post', `/bookings/${sara.id}/accept`)
    expect(booking.status).toBe('accepted')
    expect((await call('get', `/bookings/${aram.id}`)).booking).toMatchObject({ status: 'declined', declineReason: expect.stringMatching(/Another booking/) })
    expect((await call('get', `/bookings/${lana.id}`)).booking.status).toBe('pending') // another day
  })

  it('declining needs a reason', async () => {
    const [request] = (await call('get', '/bookings', { as: 'owner', tab: 'requests' })).items
    await expect(call('post', `/bookings/${request.id}/decline`, {}, { reason: ' ' })).rejects.toMatchObject({ status: 400, fields: { reason: 'Tell the renter why.' } })
    const { booking } = await call('post', `/bookings/${request.id}/decline`, {}, { reason: 'Closed' })
    expect(booking).toMatchObject({ status: 'declined', declineReason: 'Closed' })
  })

  it('a renter cannot answer their own request', async () => {
    const [mine] = (await call('get', '/bookings', { as: 'renter', tab: 'requests' })).items
    await expect(call('post', `/bookings/${mine.id}/accept`)).rejects.toMatchObject({ status: 403 })
  })

  it('cancelling less than 24 hours before the start is late', async () => {
    const soon = db.bookings.find((b) => b.role === 'renter' && b.status === 'accepted' && Date.parse(b.startAt) - Date.now() < 24 * 3600000)
    const later = db.bookings.find((b) => b.role === 'renter' && b.status === 'accepted' && b !== soon)
    expect((await call('post', `/bookings/${soon.id}/cancel`, {}, { reason: 'Sick' })).booking).toMatchObject({ status: 'cancelled', cancelledBy: 'renter', isLateCancellation: true })
    expect((await call('post', `/bookings/${later.id}/cancel`, {}, { reason: 'Busy' })).booking.isLateCancellation).toBe(false)
    await expect(call('post', `/bookings/${later.id}/cancel`, {}, { reason: 'Again' })).rejects.toMatchObject({ status: 409 })
  })
})

describe('mock bookings: quote and booking a real space', () => {
  it('quotes the price and checks the free hours on the real calendar', async () => {
    realBackend()
    expect(await call('post', '/bookings/quote', {}, window)).toEqual({
      hours: 2, totalPriceIqd: 20000, depositIqd: 5000, requiresApproval: false, available: true, reason: null,
    })
    const late = { ...window, startAt: `${tomorrow}T17:30:00.000Z`, endAt: `${tomorrow}T19:30:00.000Z` } // 20:30–22:30, partly closed
    expect(await call('post', '/bookings/quote', {}, late)).toMatchObject({ available: false, reason: expect.stringMatching(/aren't free/) })
    const tooLong = { ...window, endAt: `${tomorrow}T20:00:00.000Z` } // 5 hours
    expect(await call('post', '/bookings/quote', {}, tooLong)).toMatchObject({ available: false, reason: 'Bookings for this space last 1 to 4 hours.' })
  })

  it('books instantly by default, and then those hours are taken', async () => {
    realBackend()
    const { booking } = await call('post', '/bookings', {}, { ...window, attendees: 2, purpose: ' Study ' })
    expect(booking).toMatchObject({ status: 'accepted', myRole: 'renter', expiresAt: null, purpose: 'Study', requiresApproval: false, totalPriceIqd: 20000 })
    await expect(call('post', '/bookings', {}, { ...window, attendees: 2 })).rejects.toMatchObject({ status: 409 })
    expect((await call('get', '/bookings', { as: 'renter', tab: 'upcoming' })).items.map((b) => b.id)).toContain(booking.id)
  })

  it('makes a 12-hour request when the space requires approval', async () => {
    realBackend({ ...realSpace, requiresApproval: true })
    const { booking } = await call('post', '/bookings', {}, { ...window, attendees: 1 })
    expect(booking.status).toBe('pending')
    const expiry = Date.parse(booking.expiresAt)
    expect(expiry).toBeLessThanOrEqual(Math.min(Date.now() + 12 * 3600000, Date.parse(window.startAt)))
  })

  it('refuses too many people, an unconfirmed email and your own space', async () => {
    realBackend()
    await expect(call('post', '/bookings', {}, { ...window, attendees: 5 })).rejects.toMatchObject({ status: 400, fields: { attendees: 'Enter 1 to 4 people.' } })
    realBackend(realSpace, { id: 'me-1', emailVerified: false })
    await expect(call('post', '/bookings', {}, { ...window, attendees: 1 })).rejects.toMatchObject({ status: 403 })
    realBackend(realSpace, { id: 'owner-1', emailVerified: true })
    await expect(call('post', '/bookings', {}, { ...window, attendees: 1 })).rejects.toMatchObject({ status: 403 })
  })
})

describe('mock bookings: check-in, payment and check-out (Phase 3.B)', () => {
  const find = (test) => db.bookings.find(test)
  const confirm = (b, step) => call('post', `/bookings/${b.id}/confirm`, {}, { step })

  it('checks in; the fake other person follows 5 s later and the booking is in progress', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] }) // only the delay; the clock stays real
    const now = find((b) => b.role === 'renter' && b.purpose === 'Group study')
    const { booking } = await confirm(now, 'check_in')
    expect(booking.status).toBe('accepted')
    expect(booking.confirmations.check_in).toEqual({ renter: expect.any(String), owner: null })

    const events = []
    fakeSocket.onAny((event, data) => events.push([event, data]))
    vi.advanceTimersByTime(OTHER_SIDE_DELAY)
    expect(events).toEqual([['booking:updated', { bookingId: now.id }]]) // the open page reloads (3.D)
    fakeSocket.disconnect()
    const after = (await call('get', `/bookings/${now.id}`)).booking
    expect(after.status).toBe('in_progress')
    expect(after.confirmations.check_in.owner).toEqual(expect.any(String))
  })

  it('keeps the order: no payment before check-in, no check-out before the money', async () => {
    const now = find((b) => b.role === 'renter' && b.purpose === 'Group study')
    await expect(confirm(now, 'payment')).rejects.toMatchObject({ status: 409, message: 'You both need to check in first.' })
    const meeting = find((b) => b.role === 'renter' && b.status === 'in_progress')
    await expect(confirm(meeting, 'check_out')).rejects.toMatchObject({ status: 409, message: 'You both need to confirm the payment first.' })
    const later = find((b) => b.role === 'renter' && b.status === 'accepted' && Date.parse(b.startAt) > Date.now() + 3600000)
    await expect(confirm(later, 'check_in')).rejects.toMatchObject({ status: 409, message: 'Check-in opens 15 minutes before the start.' })
    await expect(confirm(meeting, 'dance')).rejects.toMatchObject({ status: 400 })
  })

  it('returns the deposit before check-out, then completes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const sara = find((b) => b.role === 'owner' && b.status === 'in_progress')
    await confirm(sara, 'deposit_paid') // Sara already confirmed it, so it is done now
    await confirm(sara, 'payment')
    await expect(confirm(sara, 'check_out')).rejects.toMatchObject({ status: 409, message: 'The deposit must be returned (or kept by the owner) first.' })
    await confirm(sara, 'deposit_returned')
    vi.advanceTimersByTime(OTHER_SIDE_DELAY) // Sara confirms she got it back
    const { booking } = await confirm(sara, 'check_out')
    expect(booking.status).toBe('in_progress') // waiting for Sara's check-out
    vi.advanceTimersByTime(OTHER_SIDE_DELAY)
    expect((await call('get', `/bookings/${sara.id}`)).booking.status).toBe('completed')
  })

  it('lets the owner keep the deposit with a reason instead, which opens check-out', async () => {
    const sara = find((b) => b.role === 'owner' && b.status === 'in_progress')
    const keep = (body) => call('post', `/bookings/${sara.id}/keep-deposit`, {}, body)
    await expect(keep({ reason: 'Broken' })).rejects.toMatchObject({ status: 409 }) // deposit and payment not done yet
    await confirm(sara, 'deposit_paid')
    await confirm(sara, 'payment')
    await expect(keep({ reason: '' })).rejects.toMatchObject({ status: 400, fields: { reason: 'Say why you are keeping the deposit.' } })
    const { booking } = await keep({ reason: 'The table is broken' })
    expect(booking.depositKept).toEqual({ reason: 'The table is broken', at: expect.any(String) })
    await expect(confirm(sara, 'deposit_returned')).rejects.toMatchObject({ status: 409, message: 'The owner kept the deposit.' })
    expect((await confirm(sara, 'check_out')).booking.confirmations.check_out.owner).toEqual(expect.any(String))

    const mine = find((b) => b.role === 'renter' && b.status === 'in_progress')
    await expect(call('post', `/bookings/${mine.id}/keep-deposit`, {}, { reason: 'x' })).rejects.toMatchObject({ status: 403 })
  })

  it('confirming twice changes nothing', async () => {
    const now = find((b) => b.role === 'renter' && b.purpose === 'Group study')
    const first = (await confirm(now, 'check_in')).booking.confirmations.check_in.renter
    expect((await confirm(now, 'check_in')).booking.confirmations.check_in.renter).toBe(first)
  })

  it('marks a booking without both check-ins as missed, and auto-completes 2 h after the end with one check-out', async () => {
    const now = find((b) => b.role === 'renter' && b.purpose === 'Group study')
    now.endAt = new Date(Date.now() - 1000).toISOString()
    expect((await call('get', `/bookings/${now.id}`)).booking.status).toBe('missed')

    const meeting = find((b) => b.role === 'renter' && b.status === 'in_progress')
    meeting.endAt = new Date(Date.now() - 2 * 3600000 - 1000).toISOString()
    meeting.confirmations.check_out.renter = new Date().toISOString()
    expect((await call('get', `/bookings/${meeting.id}`)).booking.status).toBe('completed')
  })

  it('times out an in-progress booking nobody checked out of, 2 h after the end', async () => {
    const sara = find((b) => b.role === 'owner' && b.status === 'in_progress')
    sara.endAt = new Date(Date.now() - 3600000).toISOString()
    expect((await call('get', `/bookings/${sara.id}`)).booking.status).toBe('in_progress') // only 1 h past
    sara.endAt = new Date(Date.now() - 2 * 3600000 - 1000).toISOString()
    expect((await call('get', `/bookings/${sara.id}`)).booking.status).toBe('timed_out')
    const past = await call('get', '/bookings', { as: 'owner', tab: 'past' })
    expect(past.items.map((b) => b.id)).toContain(sara.id)
  })
})
