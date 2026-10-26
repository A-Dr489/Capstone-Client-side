import { describe, expect, it } from 'vitest'
import { findMockRoute } from '../../../utils/mock/mockRoutes'

function call(method, url, query) {
  const route = findMockRoute(method, url)
  if (!route) throw new Error(`No mock route for ${method} ${url}`)
  return route(query)
}

describe('mock notifications', () => {
  it('lists them newest first, 20 at a time, linking to the fake bookings', async () => {
    const first = await call('get', '/notifications', { page: 1, limit: 20 })
    expect(first.items).toHaveLength(20)
    expect(first.total).toBeGreaterThan(20) // so the page has "Show more"
    expect(first.items[0].link).toMatch(/^\/bookings\/mock-booking-\d+$/)
    expect(Object.keys(first.items[0]).sort()).toEqual(['body', 'createdAt', 'id', 'link', 'readAt', 'title', 'type'])
    const dates = first.items.map((n) => n.createdAt)
    expect([...dates].sort().reverse()).toEqual(dates)
  })

  it('counts the unread ones, and marks one or all read', async () => {
    expect(await call('get', '/notifications/unread-count')).toEqual({ count: 3 })
    const { items } = await call('get', '/notifications', { page: 1, limit: 1 })
    const { notification } = await call('post', `/notifications/${items[0].id}/read`)
    expect(notification.readAt).toEqual(expect.any(String))
    expect(await call('get', '/notifications/unread-count')).toEqual({ count: 2 })
    await call('post', '/notifications/read-all')
    expect(await call('get', '/notifications/unread-count')).toEqual({ count: 0 })
    await expect(call('post', '/notifications/nope/read')).rejects.toMatchObject({ status: 404 })
  })
})
