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

describe('fail', () => {
  it('throws an Error shaped like the ones apiCall throws', () => {
    expect(() => fail(403, 'Not allowed', { a: 'b' })).toThrow(
      expect.objectContaining({ message: 'Not allowed', status: 403, fields: { a: 'b' } }),
    )
  })
})
