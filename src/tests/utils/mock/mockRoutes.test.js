import { describe, expect, it } from 'vitest'
import { findMockRoute } from '../../../utils/mock/mockRoutes'
import { addDays, db } from '../../../utils/mock/mockData'
import { sulaimaniDate } from '../../../utils/format'

// Calls a mock route the way apiCall does and returns the answer (or throws its error).
function call(url, query) {
  const route = findMockRoute('get', url)
  if (!route) throw new Error(`No mock route for ${url}`)
  return route(query)
}

const SULAIMANI = { lat: 35.5613, lng: 45.4373 }
const published = db.spaces.filter((s) => s.status === 'published')

describe('mock routes: matching', () => {
  it('matches only the Sprint 2 endpoints, and only fake ids where marked', () => {
    expect(findMockRoute('get', '/search')).toBeTypeOf('function')
    expect(findMockRoute('get', '/spaces/mock-space-3')).toBeTypeOf('function')
    expect(findMockRoute('get', '/spaces/mock-space-3/calendar')).toBeTypeOf('function')
    expect(findMockRoute('get', '/users/mock-user-1')).toBeTypeOf('function')
    // the new profile list answers for every user, also real ones (the backend doesn't have it yet)
    expect(findMockRoute('get', '/users/1b4e28ba-2fa1-41d2-883f-0016d3cca427/spaces')).toBeTypeOf('function')

    // real ids and Sprint 1 endpoints go to the real backend
    expect(findMockRoute('get', '/spaces/mine')).toBeNull()
    expect(findMockRoute('get', '/spaces/1b4e28ba-2fa1-41d2-883f-0016d3cca427')).toBeNull()
    expect(findMockRoute('get', '/users/1b4e28ba-2fa1-41d2-883f-0016d3cca427')).toBeNull()
    expect(findMockRoute('patch', '/spaces/mock-space-3')).toBeNull()
    expect(findMockRoute('get', '/categories')).toBeNull()
  })

  it('returns copies, so changing an answer does not change the fake data', () => {
    call('/spaces/mock-space-3').space.title = 'Changed'
    expect(call('/spaces/mock-space-3').space.title).not.toBe('Changed')
  })
})

describe('mock routes: GET /search', () => {
  it('needs a map position', () => {
    expect(() => call('/search', {})).toThrow(expect.objectContaining({ status: 400, fields: { lat: expect.any(String) } }))
  })

  it('returns published spaces within 10 km, nearest first, with the card fields', () => {
    const { items, total } = call('/search', { ...SULAIMANI, limit: 100 })
    expect(total).toBe(items.length)
    expect(items.length).toBeGreaterThan(5)
    expect(items.every((item) => item.distanceKm <= 10)).toBe(true)
    expect(items.map((i) => i.distanceKm)).toEqual([...items.map((i) => i.distanceKm)].sort((a, b) => a - b))
    expect(items.find((i) => i.id === 'mock-space-1')).toBeUndefined() // paused
    expect(items.find((i) => i.id === 'mock-space-2')).toBeUndefined() // a draft
    expect(Object.keys(items[0]).sort()).toEqual(
      ['avgRating', 'capacity', 'categoryName', 'city', 'coverPhotoUrl', 'distanceKm', 'hourlyPriceIqd', 'id', 'lat', 'lng', 'reviewCount', 'title'].sort(),
    )
  })

  it('a smaller radius finds fewer spaces, and Erbil spaces are not found from Sulaimani', () => {
    const wide = call('/search', { ...SULAIMANI, radiusKm: 25, limit: 100 })
    const narrow = call('/search', { ...SULAIMANI, radiusKm: 2, limit: 100 })
    expect(narrow.total).toBeLessThan(wide.total)
    expect(wide.items.every((i) => i.city === 'Sulaimani')).toBe(true)
  })

  it('applies category, people, price, amenities and rating filters', () => {
    const base = { ...SULAIMANI, radiusKm: 25, limit: 100 }
    const byCategory = call('/search', { ...base, category: 2 }).items
    expect(byCategory.every((i) => i.categoryName === 'Study room')).toBe(true)

    expect(call('/search', { ...base, people: 20 }).items.every((i) => i.capacity >= 20)).toBe(true)

    const priced = call('/search', { ...base, minPrice: 10000, maxPrice: 30000 }).items
    expect(priced.every((i) => i.hourlyPriceIqd >= 10000 && i.hourlyPriceIqd <= 30000)).toBe(true)

    const withWifi = call('/search', { ...base, amenities: '1,3' }).items
    expect(withWifi.every((i) => ['1', '3'].every((a) => db.spaces.find((s) => s.id === i.id).amenityIds.includes(Number(a))))).toBe(true)

    expect(call('/search', { ...base, minRating: 4 }).items.every((i) => i.avgRating >= 4)).toBe(true)
  })

  it('sorts by price and by rating', () => {
    const base = { ...SULAIMANI, radiusKm: 25, limit: 100 }
    const prices = call('/search', { ...base, sort: 'price' }).items.map((i) => i.hourlyPriceIqd)
    expect(prices).toEqual([...prices].sort((a, b) => a - b))
    const ratings = call('/search', { ...base, sort: 'rating' }).items.map((i) => i.avgRating || 0)
    expect(ratings).toEqual([...ratings].sort((a, b) => b - a))
  })

  it('pages the results with page and limit (20 by default)', () => {
    const all = call('/search', { ...SULAIMANI, radiusKm: 25, limit: 100 })
    expect(call('/search', { ...SULAIMANI, radiusKm: 25 }).items).toHaveLength(Math.min(20, all.total))
    const second = call('/search', { ...SULAIMANI, radiusKm: 25, limit: 5, page: 2 })
    expect(second.items.map((i) => i.id)).toEqual(all.items.slice(5, 10).map((i) => i.id))
    expect(second.total).toBe(all.total)
  })

  it('a time window needs date, start time and hours together, and keeps only spaces free then', () => {
    expect(() => call('/search', { ...SULAIMANI, date: '2030-01-01' })).toThrow(expect.objectContaining({ status: 400 }))

    // Find, in tomorrow's calendar of some space, 2 free hours and 1 booked hour.
    const tomorrow = addDays(sulaimaniDate(), 1)
    let freeCase
    let bookedCase
    for (const space of published) {
      const { days } = call(`/spaces/${space.id}/calendar`, { from: tomorrow, days: 1 })
      const slots = days[0].slots
      const freeAt = slots.findIndex((s, i) => i % 2 === 0 && slots.slice(i, i + 4).length === 4 && slots.slice(i, i + 4).every((x) => x.status === 'free'))
      const bookedAt = slots.findIndex((s, i) => i % 2 === 0 && s.status === 'booked')
      if (!freeCase && freeAt >= 0 && space.minHours <= 2 && space.maxHours >= 2) freeCase = { space, start: slots[freeAt].start }
      if (!bookedCase && bookedAt >= 0 && space.minHours <= 1) bookedCase = { space, start: slots[bookedAt].start }
    }

    const around = (space) => ({ lat: space.lat, lng: space.lng, radiusKm: 1, limit: 100 })
    const found = call('/search', { ...around(freeCase.space), date: tomorrow, startTime: freeCase.start, hours: 2 })
    expect(found.items.map((i) => i.id)).toContain(freeCase.space.id)
    const notFound = call('/search', { ...around(bookedCase.space), date: tomorrow, startTime: bookedCase.start, hours: 1 })
    expect(notFound.items.map((i) => i.id)).not.toContain(bookedCase.space.id)
  })
})

describe('mock routes: space details, calendar, reviews', () => {
  it('shows a published space with its owner and amenity names, and nothing internal', () => {
    const { space } = call('/spaces/mock-space-3')
    expect(space.owner).toEqual(expect.objectContaining({ fullName: expect.any(String) }))
    expect(space.owner).not.toHaveProperty('phone') // never shown to renters
    expect(space.amenities.every((a) => typeof a.name === 'string')).toBe(true)
    expect(space.categoryName).toEqual(expect.any(String))
    for (const internal of ['rules', 'exceptions', 'bookings', 'reviews', 'ownerId', 'status']) {
      expect(space).not.toHaveProperty(internal)
    }
  })

  it('answers 404 for a space that is not published', () => {
    expect(() => call('/spaces/mock-space-1')).toThrow(expect.objectContaining({ status: 404 }))
    expect(() => call('/spaces/mock-space-2/calendar')).toThrow(expect.objectContaining({ status: 404 }))
    expect(() => call('/spaces/mock-space-999')).toThrow(expect.objectContaining({ status: 404 }))
  })

  it('the calendar has 48 half-hour slots per day, closed outside the weekly hours', () => {
    const space = published[0]
    const from = addDays(sulaimaniDate(), 7)
    const { days } = call(`/spaces/${space.id}/calendar`, { from, days: 7 })
    expect(days).toHaveLength(7)
    expect(days[0].date).toBe(from)
    expect(days[0].slots).toHaveLength(48)
    expect(days[0].slots[1]).toEqual({ start: '00:30', status: expect.any(String) })
    for (const day of days) {
      const weekday = new Date(`${day.date}T00:00:00Z`).getUTCDay()
      if (!space.rules.some((r) => r.dayOfWeek === weekday)) {
        expect(day.slots.every((s) => s.status === 'closed')).toBe(true)
      }
    }
    // Next week has no bookings yet, so every open slot is free.
    expect(days.flatMap((d) => d.slots).every((s) => s.status !== 'booked')).toBe(true)
  })

  it('times that have already passed today are closed', () => {
    const space = published.find((s) => s.rules.some((r) => r.startTime === '09:00' || r.startTime === '08:00'))
    const { days } = call(`/spaces/${space.id}/calendar`, { from: addDays(sulaimaniDate(), -1), days: 1 })
    expect(days[0].slots.every((s) => s.status === 'closed')).toBe(true) // yesterday
  })

  it('lists reviews newest first, with the total', () => {
    const space = published.find((s) => s.reviewCount >= 2)
    const { items, total } = call(`/spaces/${space.id}/reviews`)
    expect(total).toBe(space.reviewCount)
    expect(items[0].createdAt >= items[1].createdAt).toBe(true)
    expect(items[0]).toEqual(expect.objectContaining({ rating: expect.any(Number), comment: expect.any(String), renterName: expect.any(String) }))
  })
})

describe('mock routes: public profiles', () => {
  it('shows a fake owner in the real endpoint\'s shape, and their published spaces', () => {
    const { user } = call('/users/mock-user-1')
    expect(user).toEqual(expect.objectContaining({ id: 'mock-user-1', isOwner: true, memberSince: expect.any(String) }))
    expect(user).not.toHaveProperty('phone')
    expect(user).not.toHaveProperty('email')

    const { items, total } = call('/users/mock-user-1/spaces')
    expect(total).toBe(items.length)
    expect(items.length).toBeGreaterThan(0)
    expect(items.every((i) => db.spaces.find((s) => s.id === i.id).status === 'published')).toBe(true)
  })

  it('a real user has no fake spaces, and an unknown fake owner answers 404', () => {
    expect(call('/users/1b4e28ba-2fa1-41d2-883f-0016d3cca427/spaces')).toEqual({ items: [], total: 0 })
    expect(() => call('/users/mock-user-99')).toThrow(expect.objectContaining({ status: 404 }))
  })
})
