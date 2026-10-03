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

describe('fail', () => {
  it('throws an Error shaped like the ones apiCall throws', () => {
    expect(() => fail(403, 'Not allowed', { a: 'b' })).toThrow(
      expect.objectContaining({ message: 'Not allowed', status: 403, fields: { a: 'b' } }),
    )
  })
})
