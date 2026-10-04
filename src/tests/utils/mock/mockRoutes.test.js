// MOCK: tests for the mock layer itself. Delete with the utils/mock/ folder.
import { beforeEach, describe, expect, it } from 'vitest'
import { fail, findMockHandler } from '../../../utils/mock/mockRoutes'
import { db, resetMockDb } from '../../../utils/mock/mockData'

describe('findMockHandler', () => {
  beforeEach(() => resetMockDb())

  it('finds a route by method and path, ignoring the query string', async () => {
    const handler = findMockHandler('GET', '/amenities?x=1')
    const result = await handler()
    expect(result.items).toHaveLength(10)
  })

  it('returns null for an unknown path or a different method', () => {
    expect(findMockHandler('get', '/does-not-exist')).toBeNull()
    expect(findMockHandler('post', '/categories')).toBeNull()
  })

  it('returns a copy, so changing the result does not change the fake database', async () => {
    const result = await findMockHandler('get', '/categories')()
    result.items[0].name = 'Changed'
    expect(db.categories[0].name).toBe('Meeting room')
  })
})

// Calls a mock route the way apiCall does.
function call(method, url, data) {
  return findMockHandler(method, url)(data)
}

describe('mock auth routes', () => {
  beforeEach(() => resetMockDb())

  it('logs a demo account in and never returns the password', async () => {
    const { user } = await call('post', '/auth/login', { email: 'Owner@RoomBnB.test', password: 'password1' })
    expect(user.role).toBe('owner')
    expect(user).not.toHaveProperty('password')

    const me = await call('get', '/auth/me')
    expect(me.user.email).toBe('owner@roombnb.test')
  })

  it('refuses a wrong password with 401', async () => {
    await expect(call('post', '/auth/login', { email: 'owner@roombnb.test', password: 'nope' })).rejects.toMatchObject({
      status: 401,
    })
  })

  it('remembers who is logged in for the tab, so a reload keeps you logged in', async () => {
    await call('post', '/auth/login', { email: 'renter@roombnb.test', password: 'password1' })
    expect(sessionStorage.getItem('roombnb-mock-user-id')).toBe('1')
    await call('post', '/auth/logout')
    expect(sessionStorage.getItem('roombnb-mock-user-id')).toBeNull()
  })

  it('answers /auth/me with 401 after logout', async () => {
    await call('post', '/auth/login', { email: 'renter@roombnb.test', password: 'password1' })
    await call('post', '/auth/logout')
    await expect(call('get', '/auth/me')).rejects.toMatchObject({ status: 401 })
  })

  it('registers a confirmed renter and refuses a used email', async () => {
    const newUser = { fullName: 'New Person', email: 'new@example.com', phone: '+9647700000000', password: 'password1' }
    const { user } = await call('post', '/auth/register', newUser)
    expect(user).toMatchObject({ role: 'user', emailVerified: true, identityStatus: 'unverified' })

    await expect(call('post', '/auth/register', newUser)).rejects.toMatchObject({
      status: 400,
      fields: { email: 'An account with this email already exists.' },
    })
  })

  it('changes the password only when the current one is right', async () => {
    await call('post', '/auth/login', { email: 'renter@roombnb.test', password: 'password1' })
    await expect(
      call('patch', '/users/me/password', { currentPassword: 'wrong', newPassword: 'newpass123' }),
    ).rejects.toMatchObject({ fields: { currentPassword: 'This is not your current password.' } })

    await call('patch', '/users/me/password', { currentPassword: 'password1', newPassword: 'newpass123' })
    expect(db.users[0].password).toBe('newpass123')
  })
})

describe('mock identity routes', () => {
  beforeEach(() => resetMockDb())

  const logInAs = (email) => call('post', '/auth/login', { email, password: 'password1' })

  it('runs the whole flow: submit → admin queue → approve → verified', async () => {
    await logInAs('renter@roombnb.test')
    const formData = new FormData()
    formData.append('idFront', new File(['x'], 'f.jpg', { type: 'image/jpeg' }))
    formData.append('idBack', new File(['x'], 'b.jpg', { type: 'image/jpeg' }))
    const { verification } = await call('post', '/verification/identity', formData)
    expect(verification.status).toBe('pending')
    expect(verification).not.toHaveProperty('idFrontUrl') // the owner never gets the photo links

    await logInAs('admin@roombnb.test')
    const queue = await findMockHandler('get', '/admin/identity')(null, { status: 'pending' })
    expect(queue.items.map((item) => item.user.fullName)).toContain('Dara Kamal')

    await call('post', `/admin/identity/${verification.id}/approve`)
    expect(db.users[0].identityStatus).toBe('verified')
  })

  it('marks a second submission as a resubmission and returns the last rejection reason', async () => {
    await logInAs('admin@roombnb.test')
    const { verification } = await call('get', '/admin/identity/3') // Lana's second try
    expect(verification.isResubmission).toBe(true)
    expect(verification.previousRejectionReason).toMatch(/blurry/)
  })

  it('needs a reason to reject, and refuses non-admins', async () => {
    await logInAs('admin@roombnb.test')
    await expect(call('post', '/admin/identity/4/reject', { reason: ' ' })).rejects.toMatchObject({ status: 400 })

    await logInAs('owner@roombnb.test')
    await expect(call('get', '/admin/identity')).rejects.toMatchObject({ status: 403 })
  })

  it('refuses a submission with only one side', async () => {
    await logInAs('renter@roombnb.test')
    const formData = new FormData()
    formData.append('idFront', new File(['x'], 'f.jpg', { type: 'image/jpeg' }))
    await expect(call('post', '/verification/identity', formData)).rejects.toMatchObject({ status: 400 })
  })
})

describe('mock space routes', () => {
  beforeEach(() => resetMockDb())

  const logInAs = (email) => call('post', '/auth/login', { email, password: 'password1' })

  it("lists only the owner's own spaces as dashboard cards", async () => {
    await logInAs('owner@roombnb.test')
    const { items } = await call('get', '/spaces/mine')
    expect(items.map((s) => s.status)).toEqual(['published', 'visit_scheduled', 'awaiting_visit', 'draft', 'rejected'])
    expect(items[0]).toMatchObject({ categoryName: 'Study room', hourlyPriceIqd: 15000 })

    await logInAs('renter@roombnb.test')
    expect((await call('get', '/spaces/mine')).items).toHaveLength(0)
    await expect(call('get', '/spaces/1/manage')).rejects.toMatchObject({ status: 404 }) // not theirs
  })

  it('refuses to submit without an approved ID (403), then with missing fields (400)', async () => {
    await logInAs('renter@roombnb.test')
    const { space } = await call('post', '/spaces', { title: 'My room' })
    await expect(call('post', `/spaces/${space.id}/submit`, { ownershipDeclared: true })).rejects.toMatchObject({ status: 403 })

    db.users[0].identityStatus = 'verified'
    await expect(call('post', `/spaces/${space.id}/submit`, { ownershipDeclared: false })).rejects.toMatchObject({
      status: 400,
      fields: expect.objectContaining({ location: expect.any(String), photos: expect.any(String), ownershipDeclared: expect.any(String) }),
    })
  })

  it('submits a complete draft', async () => {
    await logInAs('owner@roombnb.test')
    await call('patch', '/spaces/4', { capacity: 50, lat: 35.5, lng: 45.4, landmark: 'Near the bazaar', hourlyPriceIqd: 60000 })
    const formData = new FormData()
    formData.append('photos', new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
    await call('post', '/spaces/4/photos', formData)

    const { space } = await call('post', '/spaces/4/submit', { ownershipDeclared: true })
    expect(space.status).toBe('awaiting_visit')
    expect(space.ownershipDeclaredAt).not.toBeNull()
  })

  it('sends a live space back for a visit when it moves or holds more people, not for other edits', async () => {
    await logInAs('owner@roombnb.test')
    expect((await call('patch', '/spaces/1', { title: 'New title', capacity: 5 })).space.status).toBe('published')
    expect((await call('patch', '/spaces/1', { capacity: 12 })).space.status).toBe('awaiting_visit')
  })

  it('keeps at most 10 photos', async () => {
    await logInAs('owner@roombnb.test')
    const formData = new FormData()
    for (let i = 0; i < 9; i++) formData.append('photos', new File(['x'], `${i}.jpg`, { type: 'image/jpeg' }))
    await expect(call('post', '/spaces/1/photos', formData)).rejects.toMatchObject({ status: 400 }) // 2 + 9 = 11
  })
})

describe('mock availability routes', () => {
  beforeEach(() => resetMockDb())

  beforeEach(() => call('post', '/auth/login', { email: 'owner@roombnb.test', password: 'password1' }))

  it('replaces the weekly rules and refuses overlapping or backwards ranges', async () => {
    const rules = [{ dayOfWeek: 1, startTime: '09:00', endTime: '12:00' }]
    expect((await call('put', '/spaces/1/availability-rules', { rules })).rules).toEqual(rules)
    expect((await call('get', '/spaces/1/availability-rules')).rules).toEqual(rules)

    const overlapping = [...rules, { dayOfWeek: 1, startTime: '11:00', endTime: '13:00' }]
    await expect(call('put', '/spaces/1/availability-rules', { rules: overlapping })).rejects.toMatchObject({ status: 400 })
    const backwards = [{ dayOfWeek: 2, startTime: '13:00', endTime: '10:00' }]
    await expect(call('put', '/spaces/1/availability-rules', { rules: backwards })).rejects.toMatchObject({ status: 400 })
  })

  it('accepts half hours, but not other minutes or ranges under an hour', async () => {
    const put = (startTime, endTime) => call('put', '/spaces/1/availability-rules', { rules: [{ dayOfWeek: 1, startTime, endTime }] })
    await expect(put('09:30', '12:30')).resolves.toBeTruthy()
    await expect(put('09:15', '12:00')).rejects.toMatchObject({ status: 400 })
    await expect(put('09:00', '09:30')).rejects.toMatchObject({ status: 400 })
  })

  it('refuses overlapping exceptions and extra hours inside the weekly hours', async () => {
    // 2030-01-10 is a Thursday; the study room is open Thursdays 17:00–22:00
    const blockedDay = { kind: 'blocked', startsAt: '2030-01-09T21:00:00.000Z', endsAt: '2030-01-10T21:00:00.000Z', note: '' }
    await call('post', '/spaces/1/exceptions', blockedDay)
    await expect(call('post', '/spaces/1/exceptions', blockedDay)).rejects.toMatchObject({ status: 409 })

    // Thu 17 Jan 2030, 18:00–20:00 Sulaimani = 15:00–17:00 UTC: inside the normal hours
    const inside = { kind: 'extra', startsAt: '2030-01-17T15:00:00.000Z', endsAt: '2030-01-17T17:00:00.000Z', note: '' }
    await expect(call('post', '/spaces/1/exceptions', inside)).rejects.toMatchObject({ status: 400 })
    // 09:00–12:00 on the same Thursday: outside, accepted
    const outside = { kind: 'extra', startsAt: '2030-01-17T06:00:00.000Z', endsAt: '2030-01-17T09:00:00.000Z', note: '' }
    await expect(call('post', '/spaces/1/exceptions', outside)).resolves.toBeTruthy()
  })

  it('adds and removes exceptions', async () => {
    const { exception } = await call('post', '/spaces/1/exceptions', {
      kind: 'blocked', startsAt: '2030-01-01T21:00:00.000Z', endsAt: '2030-01-02T21:00:00.000Z', note: '',
    })
    expect((await call('get', '/spaces/1/exceptions')).items.map((e) => e.id)).toContain(exception.id)
    await call('delete', `/spaces/1/exceptions/${exception.id}`)
    expect((await call('get', '/spaces/1/exceptions')).items.map((e) => e.id)).not.toContain(exception.id)
  })

  it('refuses a longest booking shorter than the shortest', async () => {
    await expect(call('patch', '/spaces/1', { minHours: 5, maxHours: 3 })).rejects.toMatchObject({
      fields: { maxHours: expect.any(String) },
    })
  })
})

describe('mock visit routes', () => {
  beforeEach(() => resetMockDb())

  const logInAs = (email) => call('post', '/auth/login', { email, password: 'password1' })
  const available = async () => (await call('get', '/visit-slots/available')).items
  const oneWeek = 7 * 24 * 60 * 60 * 1000

  it('offers the office-hour times of the next week, 30 minutes each, with their type', async () => {
    await logInAs('owner@roombnb.test')
    const items = await available()
    const now = Date.now()
    expect(items.length).toBeGreaterThan(20)
    for (const slot of items) {
      expect(new Date(slot.startsAt).getTime()).toBeGreaterThan(now)
      expect(new Date(slot.startsAt).getTime()).toBeLessThan(now + oneWeek)
      expect(new Date(slot.endsAt) - new Date(slot.startsAt)).toBe(30 * 60 * 1000)
    }
    expect(new Set(items.map((s) => s.mode))).toEqual(new Set(['in_person', 'video']))
    expect(items.map((s) => s.startsAt)).not.toContain(db.visits[0].startsAt) // the podcast studio's time
  })

  it('books a free time (its type comes from the office hours), hides it, and cancels it again', async () => {
    await logInAs('owner@roombnb.test')
    const before = await available()
    const chosen = before.find((s) => s.mode === 'in_person')

    const { visit } = await call('post', '/spaces/3/visit', { startsAt: chosen.startsAt })
    expect(visit).toMatchObject({ mode: 'in_person', status: 'scheduled', startsAt: chosen.startsAt, endsAt: chosen.endsAt })
    expect(db.spaces[2].status).toBe('visit_scheduled')
    expect(await available()).toHaveLength(before.length - 1)
    expect((await call('get', '/spaces/mine')).items[2].visit).toEqual({ startsAt: chosen.startsAt, mode: 'in_person' })

    expect((await call('delete', '/spaces/3/visit')).space.status).toBe('awaiting_visit')
    expect(await available()).toHaveLength(before.length)
    expect((await call('get', '/spaces/3/visit')).visit).toBeNull()
  })

  it('refuses a taken time (409), a space that needs no visit (409) and a time outside office hours (400)', async () => {
    await logInAs('owner@roombnb.test')
    const taken = db.visits[0].startsAt
    await expect(call('post', '/spaces/3/visit', { startsAt: taken })).rejects.toMatchObject({ status: 409 })
    const free = (await available())[0].startsAt
    await expect(call('post', '/spaces/1/visit', { startsAt: free })).rejects.toMatchObject({ status: 409 })
    const threeAtNight = new Date(new Date(free).getTime() + 2 * 24 * 60 * 60 * 1000)
    threeAtNight.setUTCHours(0, 0, 0, 0) // 03:00 in Sulaimani: never office hours
    await expect(call('post', '/spaces/3/visit', { startsAt: threeAtNight.toISOString() })).rejects.toMatchObject({ status: 400 })
  })

  it("won't cancel a visit whose time has started", async () => {
    await logInAs('owner@roombnb.test')
    db.visits[0].startsAt = '2020-01-01T10:00:00.000Z'
    await expect(call('delete', '/spaces/2/visit')).rejects.toMatchObject({ status: 409 })
  })

  it('lets the admin replace the office hours, refusing bad times and overlaps', async () => {
    await logInAs('admin@roombnb.test')
    const keepVideo = db.visitHours.filter((r) => r.mode === 'video') // keeps the booked video visit covered
    const hours = [...keepVideo, { dayOfWeek: 1, startTime: '09:30', endTime: '11:00', mode: 'in_person' }]
    expect((await call('put', '/admin/visit-hours', { hours })).hours).toHaveLength(hours.length)
    expect((await call('get', '/admin/visit-hours')).hours).toHaveLength(hours.length)

    const put = (range) => call('put', '/admin/visit-hours', { hours: [...keepVideo, range] })
    await expect(put({ dayOfWeek: 1, startTime: '09:15', endTime: '11:00', mode: 'video' })).rejects.toMatchObject({ status: 400 })
    await expect(put({ dayOfWeek: 1, startTime: '16:00', endTime: '15:00', mode: 'video' })).rejects.toMatchObject({ status: 400 })
    await expect(put({ dayOfWeek: 1, startTime: '16:00', endTime: '18:00', mode: 'in_person' })).rejects.toMatchObject({
      status: 400, // overlaps Monday's 15:00–17:00 video hours
    })
  })

  it("refuses office hours that remove a booked visit, naming it, but past visits don't count", async () => {
    await logInAs('admin@roombnb.test')
    const inPersonOnly = db.visitHours.filter((r) => r.mode === 'in_person')
    await expect(call('put', '/admin/visit-hours', { hours: inPersonOnly })).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining('Podcast studio – Bakhtiary'),
    })
    // The same hours but as in person: the video visit would lose its type, so also refused
    const asInPerson = db.visitHours.map((r) => ({ ...r, mode: 'in_person' }))
    await expect(call('put', '/admin/visit-hours', { hours: asInPerson })).rejects.toMatchObject({ status: 409 })

    db.visits[0].startsAt = '2020-01-01T13:00:00.000Z'
    await expect(call('put', '/admin/visit-hours', { hours: inPersonOnly })).resolves.toBeTruthy()
  })

  it('lists every booked visit still waiting for a result for the admin, also past ones', async () => {
    await logInAs('admin@roombnb.test')
    db.visits[0].startsAt = '2020-01-01T13:00:00.000Z'
    const { items } = await call('get', '/admin/visits')
    expect(items).toEqual([expect.objectContaining({ id: 1, mode: 'video', spaceTitle: 'Podcast studio – Bakhtiary' })])
  })

  it('needs all 3 checks to approve, and notes to reject', async () => {
    await logInAs('admin@roombnb.test')
    const checks = { spaceExists: true, matchesPhotos: false, capacityRealistic: true }
    await expect(call('post', '/admin/visits/1/complete', { ...checks, result: 'approved' })).rejects.toMatchObject({ status: 400 })
    await expect(call('post', '/admin/visits/1/complete', { ...checks, result: 'rejected', notes: ' ' })).rejects.toMatchObject({
      fields: { notes: expect.any(String) },
    })

    await call('post', '/admin/visits/1/complete', { ...checks, result: 'rejected', notes: 'Smaller than the photos.' })
    expect(db.spaces[1]).toMatchObject({ status: 'rejected', rejectionReason: 'Smaller than the photos.' })
    expect((await call('get', '/admin/visits')).items).toHaveLength(0)
    await expect(call('post', '/admin/visits/1/complete', { ...checks, result: 'rejected', notes: 'x' })).rejects.toMatchObject({
      status: 409,
    })
  })

  it('runs the whole flow: a user books a visit, the admin approves, the space is live and the user is an owner', async () => {
    db.users[0].identityStatus = 'verified'
    db.spaces[3].ownerId = 1 // give Dara a submitted space
    db.spaces[3].status = 'awaiting_visit'
    db.spaces[3].ownershipDeclaredAt = '2026-10-03T09:00:00Z'
    await logInAs('renter@roombnb.test')
    const chosen = (await available()).find((s) => s.mode === 'video')
    const { visit } = await call('post', '/spaces/4/visit', { startsAt: chosen.startsAt })

    await logInAs('admin@roombnb.test')
    expect((await call('get', '/admin/spaces')).items.map((s) => s.id)).toContain(4)
    await call('patch', `/admin/visits/${visit.id}`, { meetingLink: 'https://meet.google.com/xyz' })
    await call('post', `/admin/visits/${visit.id}/complete`, {
      spaceExists: true, matchesPhotos: true, capacityRealistic: true, result: 'approved', notes: '',
    })
    expect(db.spaces[3].status).toBe('published')
    expect(db.spaces[3].publishedAt).not.toBeNull()
    expect(db.users[0].role).toBe('owner')
    expect((await call('get', '/admin/spaces')).items.map((s) => s.id)).not.toContain(4)
  })

  it('rejects a space early and frees its booked time', async () => {
    await logInAs('admin@roombnb.test')
    await expect(call('post', '/admin/spaces/2/reject', { reason: '' })).rejects.toMatchObject({ status: 400 })
    const { space } = await call('post', '/admin/spaces/2/reject', { reason: 'Bedroom, not a studio.' })
    expect(space).toMatchObject({ status: 'rejected', rejectionReason: 'Bedroom, not a studio.', visit: null })

    await logInAs('owner@roombnb.test')
    expect((await available()).map((s) => s.startsAt)).toContain(db.visits[0].startsAt)
  })

  it('refuses a meeting link that is not a link', async () => {
    await logInAs('admin@roombnb.test')
    await expect(call('patch', '/admin/visits/1', { meetingLink: 'meet me there' })).rejects.toMatchObject({
      fields: { meetingLink: expect.any(String) },
    })
  })
})

describe('fail', () => {
  it('throws an Error shaped like the ones apiCall throws', () => {
    expect(() => fail(403, 'Not allowed', { a: 'b' })).toThrow(
      expect.objectContaining({ message: 'Not allowed', status: 403, fields: { a: 'b' } }),
    )
  })
})
