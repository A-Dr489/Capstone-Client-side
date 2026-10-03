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

describe('fail', () => {
  it('throws an Error shaped like the ones apiCall throws', () => {
    expect(() => fail(403, 'Not allowed', { a: 'b' })).toThrow(
      expect.objectContaining({ message: 'Not allowed', status: 403, fields: { a: 'b' } }),
    )
  })
})
