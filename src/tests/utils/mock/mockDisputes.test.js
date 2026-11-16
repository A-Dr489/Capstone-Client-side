import { beforeEach, describe, expect, it, vi } from 'vitest'
import apiCall from '../../../utils/apiCall'
import { db } from '../../../utils/mock/mockDisputes'
import { findMockRoute } from '../../../utils/mock/mockRoutes'

// The dispute mock reads the user, the (real) booking and the chat through apiCall; fake them here.
vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

const HOUR = 3600000
const iso = (h) => new Date(Date.now() + h * HOUR).toISOString()
const steps = Object.fromEntries(['check_in', 'deposit_paid', 'payment', 'deposit_returned', 'check_out'].map((s) => [s, { renter: null, owner: null }]))
const sara = { id: 'u-sara', fullName: 'Sara Mahmoud', role: 'user' }
const karwan = { id: 'u-karwan', fullName: 'Karwan Omer', role: 'owner' }
const admin = { id: 'u-admin', fullName: 'Admin', role: 'admin' }
const booking = (myRole, extra) => ({
  id: 'b1', myRole, status: 'missed', startAt: iso(-12), endAt: iso(-10), confirmations: steps, depositKept: null,
  space: { id: 's1', title: 'Workshop room' }, renter: { ...sara, profilePhotoUrl: null, phone: '+964' }, owner: { ...karwan, profilePhotoUrl: null },
  ...extra,
})

let current = sara
let theBooking = booking('renter')
beforeEach(() => {
  db.disputes = []
  db.reports = []
  current = sara
  theBooking = booking('renter')
  apiCall.mockImplementation(async (method, url) => {
    if (url === '/auth/me') return { user: current }
    if (url === '/bookings/b1') return { booking: { ...theBooking, myRole: current === sara ? 'renter' : 'owner' } }
    if (url === '/conversations') return { items: [{ id: 'c1', space: { id: 's1' }, otherPerson: { id: karwan.id } }], total: 1 }
    if (url === '/conversations/c1/messages') return { items: [{ id: 'm1', senderId: sara.id, body: 'Hello', createdAt: iso(-20) }], hasMore: false }
    throw new Error(`unexpected ${url}`)
  })
})

function call(method, url, query, body) {
  const route = findMockRoute(method, url)
  if (!route) throw new Error(`No mock route for ${method} ${url}`)
  return route(query, body)
}
function form(values) {
  const data = new FormData()
  Object.entries(values).forEach(([k, v]) => data.append(k, v))
  return data
}

describe('mock disputes', () => {
  it('opens a dispute within 48 h of a closed booking, then the other side replies once', async () => {
    const info = await call('get', '/bookings/b1/dispute')
    expect(info).toMatchObject({ dispute: null, canOpen: true })
    await expect(call('post', '/bookings/b1/dispute', {}, form({ kind: 'nope', description: ' ' }))).rejects.toMatchObject({
      status: 400, fields: { kind: expect.any(String), description: 'Describe what happened.' },
    })
    const { dispute } = await call('post', '/bookings/b1/dispute', {}, form({ kind: 'no_show', description: ' The owner never came. ' }))
    expect(dispute).toMatchObject({ status: 'awaiting_response', openedBy: 'renter', myRole: 'renter', statement: { text: 'The owner never came.' } })
    expect(dispute.renter.phone).toBeUndefined()
    expect((await call('get', '/bookings/b1/dispute')).dispute.id).toBe(dispute.id)
    await expect(call('post', '/bookings/b1/dispute', {}, form({ kind: 'other', description: 'Again' }))).rejects.toMatchObject({ status: 409 })
    await expect(call('post', `/disputes/${dispute.id}/reply`, {}, form({ text: 'Me' }))).rejects.toMatchObject({ status: 403 }) // the opener

    current = karwan
    const replied = await call('post', `/disputes/${dispute.id}/reply`, {}, form({ text: 'I waited the whole time.' }))
    expect(replied.dispute).toMatchObject({ status: 'under_review', myRole: 'owner', reply: { text: 'I waited the whole time.' } })
    await expect(call('post', `/disputes/${dispute.id}/reply`, {}, form({ text: 'Again' }))).rejects.toMatchObject({ status: 409 })
  })

  it("can't be opened while the booking is open or 48 h after it closed", async () => {
    theBooking = booking('renter', { status: 'accepted' })
    expect((await call('get', '/bookings/b1/dispute')).canOpen).toBe(false)
    theBooking = booking('renter', { endAt: iso(-49) })
    expect((await call('get', '/bookings/b1/dispute')).canOpen).toBe(false)
    await expect(call('post', '/bookings/b1/dispute', {}, form({ kind: 'other', description: 'Late' }))).rejects.toMatchObject({ status: 409 })
  })

  it('goes to review by itself when nobody replies in 48 h', async () => {
    await expect(call('post', '/bookings/b1/dispute', {}, form({ kind: 'house_rules', description: 'Loud' }))).rejects.toMatchObject({
      status: 400, fields: { kind: expect.any(String) }, // an owner's type: not on the renter's list
    })
    const { dispute } = await call('post', '/bookings/b1/dispute', {}, form({ kind: 'not_as_described', description: 'No projector' }))
    db.disputes[0].replyDueAt = iso(-1)
    expect((await call('get', `/disputes/${dispute.id}`)).dispute.status).toBe('under_review')
  })

  it('lets only an admin list, read (with the chat) and resolve, with an optional strike, suspension or ban', async () => {
    const { dispute } = await call('post', '/bookings/b1/dispute', {}, form({ kind: 'deposit', description: 'Unfair' }))
    await expect(call('get', '/admin/disputes', {})).rejects.toMatchObject({ status: 403 })

    current = admin
    expect((await call('get', '/admin/disputes', { status: 'awaiting_response' })).items.map((d) => d.id)).toEqual([dispute.id])
    const full = await call('get', `/admin/disputes/${dispute.id}`)
    expect(full.messages).toEqual([expect.objectContaining({ body: 'Hello' })])
    expect(full.booking.confirmations).toBeDefined()
    await expect(call('post', `/admin/disputes/${dispute.id}/resolve`, {}, { decision: ' ', action: 'suspend', target: 'owner', suspendDays: 0 })).rejects.toMatchObject({
      status: 400, fields: { decision: expect.any(String), suspendDays: 'Enter 1 to 365 days.' },
    })
    await expect(call('post', `/admin/disputes/${dispute.id}/resolve`, {}, { decision: 'x', action: 'ban' })).rejects.toMatchObject({
      status: 400, fields: { target: 'Choose who it applies to.' },
    })
    const done = await call('post', `/admin/disputes/${dispute.id}/resolve`, {}, { decision: 'Kept unfairly.', action: 'suspend', target: 'owner', suspendDays: 14 })
    expect(done.dispute).toMatchObject({ status: 'resolved', resolution: { action: 'suspend', target: 'owner', suspendDays: 14 } })
    await expect(call('post', `/admin/disputes/${dispute.id}/resolve`, {}, { decision: 'Again' })).rejects.toMatchObject({ status: 409 })
  })

  it('takes a report once per person and thing, with a reason', async () => {
    await expect(call('post', '/reports', {}, { targetType: 'space', targetId: 's1' })).rejects.toMatchObject({ status: 400, fields: { reason: 'Choose a reason.' } })
    expect((await call('post', '/reports', {}, { targetType: 'space', targetId: 's1', reason: 'misleading' })).report.status).toBe('open')
    await expect(call('post', '/reports', {}, { targetType: 'space', targetId: 's1', reason: 'scam' })).rejects.toMatchObject({ status: 409 })
    await expect(call('post', '/reports', {}, { targetType: 'user', targetId: sara.id, reason: 'other' })).rejects.toMatchObject({ status: 400 })
  })
})
