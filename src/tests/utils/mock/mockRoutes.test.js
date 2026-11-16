import { describe, expect, it } from 'vitest'
import { fail, findMockRoute } from '../../../utils/mock/mockRoutes'

// Sample routes, passed in as the third argument (the real table is empty right now).
const thing = { name: 'Original' }
const ROUTES = [
  { method: 'get', path: '/things', handler: (params, query) => ({ items: [], page: query.page }) },
  { method: 'get', path: '/things/:id', mockIdsOnly: true, handler: ({ id }) => ({ id, thing }) },
  { method: 'get', path: '/things/:id/broken', mockIdsOnly: true, handler: () => fail(404, 'Thing not found') },
]

describe('mock routes', () => {
  it('mocks only the Sprint 4 review endpoints: Sprints 1–3 are all live', () => {
    expect(findMockRoute('post', '/spaces/1b4e28ba-2fa1-41d2-883f-0016d3cca427/review')).toBeTypeOf('function')
    expect(findMockRoute('get', '/spaces/1b4e28ba-2fa1-41d2-883f-0016d3cca427/my-review')).toBeTypeOf('function')
    expect(findMockRoute('get', '/spaces/1b4e28ba-2fa1-41d2-883f-0016d3cca427/reviews')).toBeTypeOf('function')
    expect(findMockRoute('get', '/conversations')).toBeNull()
    expect(findMockRoute('get', '/notifications/unread-count')).toBeNull()
    expect(findMockRoute('post', '/bookings/quote')).toBeNull()
    expect(findMockRoute('get', '/bookings/1b4e28ba-2fa1-41d2-883f-0016d3cca427')).toBeNull()
    expect(findMockRoute('post', '/bookings/1b4e28ba-2fa1-41d2-883f-0016d3cca427/confirm')).toBeNull()
    expect(findMockRoute('get', '/search')).toBeNull()
    expect(findMockRoute('get', '/spaces/mock-space-3')).toBeNull()
    expect(findMockRoute('get', '/users/mock-user-1/spaces')).toBeNull()
  })

  it('matches the method and the path, and passes the id, the query string and the body', async () => {
    const withBody = [{ method: 'post', path: '/things', handler: (params, query, body) => ({ got: body.name }) }]
    expect(await findMockRoute('get', '/things', ROUTES)({ page: 2 })).toEqual({ items: [], page: 2 })
    expect((await findMockRoute('get', '/things/mock-7', ROUTES)()).id).toBe('mock-7')
    expect(await findMockRoute('post', '/things', withBody)({}, { name: 'Lamp' })).toEqual({ got: 'Lamp' })
    expect(findMockRoute('post', '/things', ROUTES)).toBeNull()
    expect(findMockRoute('get', '/other', ROUTES)).toBeNull()
  })

  it('answers mockIdsOnly routes only for fake ids', () => {
    expect(findMockRoute('get', '/things/mine', ROUTES)).toBeNull()
    expect(findMockRoute('get', '/things/1b4e28ba-2fa1-41d2-883f-0016d3cca427', ROUTES)).toBeNull()
  })

  it('returns copies, so changing an answer does not change the fake data', async () => {
    ;(await findMockRoute('get', '/things/mock-1', ROUTES)()).thing.name = 'Changed'
    expect(thing.name).toBe('Original')
  })

  it('throws errors shaped like the backend ones', async () => {
    await expect(findMockRoute('get', '/things/mock-1/broken', ROUTES)()).rejects.toMatchObject({
      message: 'Thing not found', status: 404, fields: {},
    })
  })
})
