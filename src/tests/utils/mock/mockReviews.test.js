import { beforeEach, describe, expect, it, vi } from 'vitest'
import apiCall from '../../../utils/apiCall'
import { db } from '../../../utils/mock/mockReviews'
import { findMockRoute } from '../../../utils/mock/mockRoutes'

// The review mock reads the user and their (real) past bookings through apiCall; fake them here.
vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

const user = { id: 'u1', fullName: 'Sara Mahmoud', profilePhotoUrl: null }
const past = [
  { id: 'b1', status: 'completed', space: { id: 's1' } },
  { id: 'b2', status: 'completed', space: { id: 's1' } }, // a second stay: still one review
  { id: 'b3', status: 'timed_out', space: { id: 's2' } },
]

beforeEach(() => {
  db.reviews = []
  apiCall.mockImplementation(async (method, url) => (url === '/auth/me' ? { user } : { items: past, total: past.length }))
})

function call(method, url, query, body) {
  const route = findMockRoute(method, url)
  if (!route) throw new Error(`No mock route for ${method} ${url}`)
  return route(query, body)
}

describe('mock reviews', () => {
  it('one review per renter and space: post, find it again, edit, delete, write again', async () => {
    expect(await call('get', '/spaces/s1/my-review')).toEqual({ review: null, canReview: true })
    const { review } = await call('post', '/spaces/s1/review', {}, { rating: 4, comment: '  Quiet room.  ' })
    expect(review).toMatchObject({ rating: 4, comment: 'Quiet room.' })
    expect((await call('get', '/spaces/s1/my-review')).review).toEqual(review)
    expect((await call('get', '/spaces/s1/reviews', { page: 1, limit: 10 })).items[0]).toMatchObject({ rating: 4, renterName: 'Sara M.' })
    await expect(call('post', '/spaces/s1/review', {}, { rating: 5 })).rejects.toMatchObject({ status: 409 })

    expect((await call('patch', '/spaces/s1/review', {}, { rating: 5, comment: '' })).review).toMatchObject({ rating: 5, comment: null })
    await call('delete', '/spaces/s1/review')
    expect((await call('get', '/spaces/s1/reviews', {})).total).toBe(0)
    expect((await call('post', '/spaces/s1/review', {}, { rating: 3 })).review.rating).toBe(3)
  })

  it('needs a completed booking (not timed out), whole stars from 1 to 5 and at most 1,000 characters', async () => {
    expect(await call('get', '/spaces/s2/my-review')).toEqual({ review: null, canReview: false })
    await expect(call('post', '/spaces/s2/review', {}, { rating: 5 })).rejects.toMatchObject({ status: 403 })
    await expect(call('post', '/spaces/s1/review', {}, { rating: 0 })).rejects.toMatchObject({ status: 400, fields: { rating: 'Choose 1 to 5 stars.' } })
    await expect(call('post', '/spaces/s1/review', {}, { rating: 5, comment: 'x'.repeat(1001) })).rejects.toMatchObject({ status: 400, fields: { comment: expect.any(String) } })
    await expect(call('patch', '/spaces/s1/review', {}, { rating: 5 })).rejects.toMatchObject({ status: 404 })
  })
})
