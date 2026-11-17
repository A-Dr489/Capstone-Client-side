import { beforeEach, describe, expect, it, vi } from 'vitest'
import apiCall from '../../../utils/apiCall'
import { db } from '../../../utils/mock/mockAdmin'
import { findMockRoute } from '../../../utils/mock/mockRoutes'

// The admin mock reads who is logged in through apiCall; fake it here.
vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

const me = { id: 'real-1', fullName: 'Dara Kamal', email: 'dara@x.test', phone: '+9647701234567', role: 'user', lateCancellations: 0, createdAt: '2026-10-01T00:00:00Z' }
const admin = { id: 'admin-1', fullName: 'Admin', role: 'admin' }
let current = me

beforeEach(() => {
  db.users = null
  db.spaces = null
  db.reports = null
  current = me
  apiCall.mockImplementation(async (method, url) => {
    if (url === '/auth/me') return { user: current }
    throw new Error(`unexpected ${url}`)
  })
})

function call(method, url, query, body) {
  const route = findMockRoute(method, url)
  if (!route) throw new Error(`No mock route for ${method} ${url}`)
  return route(query, body)
}

describe('mock admin (Phase 4.C)', () => {
  it("gives everyone their standing, and lets the admin suspend, lift and ban a real account seen in this tab", async () => {
    expect(await call('get', '/users/me/standing')).toEqual({ strikes: 0, blocked: false, bookingBlockedUntil: null })
    await expect(call('get', '/admin/users', {})).rejects.toMatchObject({ status: 403 })

    current = admin
    const found = await call('get', '/admin/users', { q: 'dara' })
    expect(found.items.map((u) => u.id)).toEqual(['real-1'])
    await expect(call('post', '/admin/users/real-1/status', {}, { action: 'suspend', days: 0, reason: '' })).rejects.toMatchObject({
      status: 400, fields: { days: 'Enter 1 to 365 days.', reason: expect.any(String) },
    })
    const suspended = await call('post', '/admin/users/real-1/status', {}, { action: 'suspend', days: 3, reason: 'Two no-shows.' })
    expect(suspended.user).toMatchObject({ blocked: true, accountStatus: 'active' })

    current = me
    expect(await call('get', '/users/me/standing')).toMatchObject({ blocked: true })

    current = admin
    expect((await call('post', '/admin/users/real-1/status', {}, { action: 'lift', reason: 'Sorted out.' })).user.blocked).toBe(false)
    await expect(call('post', '/admin/users/real-1/status', {}, { action: 'lift', reason: 'Again' })).rejects.toMatchObject({ status: 409 })
    expect((await call('post', '/admin/users/real-1/status', {}, { action: 'ban', reason: 'Threats.' })).user.accountStatus).toBe('banned')
    await expect(call('post', '/admin/users/real-1/status', {}, { action: 'lift', reason: 'Undo' })).rejects.toMatchObject({ status: 409 }) // final
    expect((await call('get', '/admin/users', { status: 'banned' })).items.map((u) => u.id)).toContain('real-1')
  })

  it('lets the admin change the strike count: 4 starts the 7-day block, lowering keeps it', async () => {
    current = admin
    const post = (body) => call('post', '/admin/users/mock-user-3/status', {}, body) // Sara: 2 strikes
    await expect(post({ action: 'strikes', strikes: 2, reason: 'x' })).rejects.toMatchObject({ fields: { strikes: 'Choose a different number.' } })
    await expect(post({ action: 'strikes', strikes: 5, reason: 'x' })).rejects.toMatchObject({ fields: { strikes: 'Choose 0 to 4.' } })
    await expect(post({ action: 'strikes', strikes: 3, reason: '' })).rejects.toMatchObject({ fields: { reason: expect.any(String) } })

    expect((await post({ action: 'strikes', strikes: 3, reason: 'Missed the dispute one.' })).user).toMatchObject({ strikes: 3, blocked: false })
    const four = (await post({ action: 'strikes', strikes: 4, reason: 'Another no-show.' })).user
    expect(four).toMatchObject({ strikes: 4, blocked: true })
    expect(Date.parse(four.bookingBlockedUntil) - Date.now()).toBeGreaterThan(6.9 * 24 * 3600000)
    expect((await post({ action: 'strikes', strikes: 1, reason: 'Was a mistake.' })).user).toMatchObject({ strikes: 1, blocked: true })
  })

  it('pauses, removes (cancelling its bookings) and republishes a listing, always with a reason', async () => {
    current = admin
    await expect(call('post', '/admin/spaces/mock-space-7/status', {}, { status: 'removed', reason: ' ' })).rejects.toMatchObject({ status: 400 })
    const removed = await call('post', '/admin/spaces/mock-space-7/status', {}, { status: 'removed', reason: 'Fake photos.' })
    expect(removed.space).toMatchObject({ status: 'removed', removedReason: 'Fake photos.', upcomingBookings: 0 })
    await expect(call('post', '/admin/spaces/mock-space-9/status', {}, { status: 'published' })).rejects.toMatchObject({ status: 409 }) // a draft
    expect((await call('post', '/admin/spaces/mock-space-7/status', {}, { status: 'published' })).space.status).toBe('published')
    expect((await call('get', '/admin/spaces', { status: 'removed' })).items.map((s) => s.id)).toEqual(['mock-space-8'])
  })

  it('lists the open reports and closes one with a note; counts everything for the dashboard', async () => {
    current = admin
    const open = await call('get', '/admin/reports', { status: 'open' })
    expect(open.items.length).toBe(2)
    // Who reported whom, with roles: the space report is against the space's owner, with the space
    const [spaceReport, messageReport] = open.items
    expect(spaceReport).toMatchObject({
      targetType: 'space', reporter: { fullName: 'Sara Mahmoud', role: 'user' },
      reportedUser: { id: 'mock-user-6', fullName: 'Rebaz Kareem', strikes: 1 }, reportedSpace: { id: 'mock-space-7', status: 'published' },
    })
    expect(messageReport).toMatchObject({ targetType: 'message', reporter: { role: 'owner' }, reportedUser: { id: 'mock-user-6' }, reportedSpace: null })
    await expect(call('post', `/admin/reports/${open.items[0].id}/close`, {}, { adminNote: '' })).rejects.toMatchObject({ status: 400 })
    expect((await call('post', `/admin/reports/${open.items[0].id}/close`, {}, { adminNote: 'Removed the space.' })).report.status).toBe('closed')
    const stats = await call('get', '/admin/stats')
    expect(stats.openReports).toBe(1)
    expect(stats.users).toMatchObject({ banned: 1, blocked: 1 })
    expect(stats.spaces).toMatchObject({ published: 4, paused: 1, removed: 1, draft: 1 })
  })
})
