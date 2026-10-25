import { minutesOf, timeOf } from '../time'
import { sulaimaniDate, toUtcIso } from '../format'
import { AMENITIES, CATEGORIES, addDays, db } from './mockData'

// TEMPORARY fake answers for the Sprint 2 endpoints the backend hasn't built yet.
// apiCall uses them only when VITE_USE_MOCKS=true; every other request goes to the real backend.
// When an endpoint is ready on the backend, delete its line from ROUTES (FRONTEND_DOCS.md, Phase 2.A).
//
// Routes marked `mockIdsOnly` answer only for the fake data (ids starting with "mock-"). Any other id
// goes to the real backend, so for example GET /spaces/mine is never caught by GET /spaces/:id.
const ROUTES = [
  { method: 'get', path: '/search', handler: search },
  { method: 'get', path: '/spaces/:id', mockIdsOnly: true, handler: spaceDetails },
  { method: 'get', path: '/spaces/:id/calendar', mockIdsOnly: true, handler: calendar },
  { method: 'get', path: '/spaces/:id/reviews', mockIdsOnly: true, handler: reviews },
  { method: 'get', path: '/users/:id', mockIdsOnly: true, handler: publicUser },
  { method: 'get', path: '/users/:id/spaces', handler: userSpaces },
]

// Returns a function that answers the request (given its query string), or null when no mock route matches.
export function findMockRoute(method, url) {
  const parts = url.split('?')[0].split('/').filter(Boolean)
  for (const route of ROUTES) {
    const routeParts = route.path.split('/').filter(Boolean)
    if (route.method !== method.toLowerCase() || routeParts.length !== parts.length) continue

    const params = {}
    const matches = routeParts.every((part, i) => {
      if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(parts[i])
      return part.startsWith(':') || part === parts[i]
    })
    if (!matches || (route.mockIdsOnly && !params.id.startsWith('mock-'))) continue

    // A copy, so a page can never change the fake data by accident.
    return (query) => structuredClone(route.handler(params, query || {}))
  }
  return null
}

// Throws an error shaped like the ones apiCall makes from real backend errors.
export function fail(status, message, fields = {}) {
  const error = new Error(message)
  error.status = status
  error.fields = fields
  throw error
}

// ---------- the endpoints ----------

// GET /search  (PLAN.md, Phase 2.A)
function search(params, query) {
  const lat = Number(query.lat)
  const lng = Number(query.lng)
  if (query.lat === undefined || query.lng === undefined || Number.isNaN(lat) || Number.isNaN(lng)) {
    fail(400, 'Please correct the highlighted fields', { lat: 'A map position is required' })
  }
  const radiusKm = Number(query.radiusKm) || 10
  const page = Math.max(1, Number(query.page) || 1)
  const limit = Math.min(100, Number(query.limit) || 20)
  const amenityIds = query.amenities ? String(query.amenities).split(',').map(Number) : []

  const hasWindow = query.date || query.startTime || query.hours
  if (hasWindow && !(query.date && query.startTime && query.hours)) {
    fail(400, 'Please correct the highlighted fields', { date: 'Choose a date, a start time and the number of hours together' })
  }

  let items = db.spaces
    .filter((space) => space.status === 'published')
    .map((space) => ({ space, distanceKm: distanceKm(lat, lng, space.lat, space.lng) }))
    .filter(({ space, distanceKm }) => {
      if (distanceKm > radiusKm) return false
      if (query.category && space.categoryId !== Number(query.category)) return false
      if (query.people && space.capacity < Number(query.people)) return false
      if (query.minPrice && space.hourlyPriceIqd < Number(query.minPrice)) return false
      if (query.maxPrice && space.hourlyPriceIqd > Number(query.maxPrice)) return false
      if (!amenityIds.every((id) => space.amenityIds.includes(id))) return false
      if (query.minRating && !(space.avgRating >= Number(query.minRating))) return false
      if (hasWindow && !isFree(space, query.date, query.startTime, Number(query.hours))) return false
      return true
    })

  const sort = query.sort || 'distance'
  items.sort((a, b) => {
    if (sort === 'price') return a.space.hourlyPriceIqd - b.space.hourlyPriceIqd
    if (sort === 'rating') return (b.space.avgRating || 0) - (a.space.avgRating || 0) || b.space.reviewCount - a.space.reviewCount
    return a.distanceKm - b.distanceKm
  })

  const total = items.length
  items = items.slice((page - 1) * limit, page * limit).map(({ space, distanceKm }) => ({
    ...card(space),
    lat: space.lat,
    lng: space.lng,
    distanceKm: Math.round(distanceKm * 10) / 10,
  }))
  return { items, total }
}

// GET /spaces/:id  (public details)
function spaceDetails({ id }) {
  const space = publishedSpace(id)
  const owner = db.owners.find((o) => o.id === space.ownerId)
  return {
    space: {
      id: space.id,
      title: space.title,
      description: space.description,
      categoryId: space.categoryId,
      categoryName: categoryName(space),
      capacity: space.capacity,
      areaM2: space.areaM2,
      city: space.city,
      lat: space.lat,
      lng: space.lng,
      landmark: space.landmark,
      addressText: space.addressText,
      amenities: AMENITIES.filter((a) => space.amenityIds.includes(a.id)),
      extraFeatures: space.extraFeatures,
      hourlyPriceIqd: space.hourlyPriceIqd,
      securityDepositIqd: space.securityDepositIqd,
      paymentTiming: space.paymentTiming,
      houseRules: space.houseRules,
      minHours: space.minHours,
      maxHours: space.maxHours,
      advanceNoticeHours: space.advanceNoticeHours,
      bufferMinutes: space.bufferMinutes,
      photos: space.photos,
      avgRating: space.avgRating,
      reviewCount: space.reviewCount,
      publishedAt: space.publishedAt,
      // No phone: the owner's number is never shown to renters (changed 18 Oct 2026).
      owner: { id: owner.id, fullName: owner.fullName, profilePhotoUrl: owner.profilePhotoUrl, memberSince: owner.memberSince },
    },
  }
}

// GET /spaces/:id/calendar?from=YYYY-MM-DD&days=7
function calendar({ id }, query) {
  const space = publishedSpace(id)
  const from = query.from || sulaimaniDate()
  const days = Math.min(14, Number(query.days) || 7)
  return {
    days: Array.from({ length: days }, (_, i) => {
      const date = addDays(from, i)
      return {
        date,
        slots: Array.from({ length: 48 }, (_, slot) => ({ start: timeOf(slot * 30), status: slotStatus(space, date, slot * 30) })),
      }
    }),
  }
}

// GET /spaces/:id/reviews?page=&limit=
function reviews({ id }, query) {
  const space = publishedSpace(id)
  const page = Math.max(1, Number(query.page) || 1)
  const limit = Math.min(100, Number(query.limit) || 10)
  return { items: space.reviews.slice((page - 1) * limit, page * limit), total: space.reviews.length }
}

// GET /users/:id  (the real backend already has it; this answers only for the fake owners)
function publicUser({ id }) {
  const owner = db.owners.find((o) => o.id === id)
  if (!owner) fail(404, 'User not found')
  return {
    user: {
      id: owner.id,
      fullName: owner.fullName,
      profilePhotoUrl: owner.profilePhotoUrl,
      isOwner: true,
      lateCancellations: 0,
      memberSince: owner.memberSince,
    },
  }
}

// GET /users/:id/spaces?page=&limit=  (new: the owner's published spaces, for the public profile)
function userSpaces({ id }, query) {
  const page = Math.max(1, Number(query.page) || 1)
  const limit = Math.min(100, Number(query.limit) || 20)
  const all = db.spaces
    .filter((s) => s.ownerId === id && s.status === 'published')
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)) // newest first
    .map(card)
  return { items: all.slice((page - 1) * limit, page * limit), total: all.length }
}

// ---------- helpers ----------

function publishedSpace(id) {
  const space = db.spaces.find((s) => s.id === id && s.status === 'published')
  if (!space) fail(404, 'Space not found')
  return space
}

function categoryName(space) {
  return CATEGORIES.find((c) => c.id === space.categoryId).name
}

// The short form of a space used in lists (search results, profile).
function card(space) {
  return {
    id: space.id,
    title: space.title,
    categoryName: categoryName(space),
    capacity: space.capacity,
    city: space.city,
    hourlyPriceIqd: space.hourlyPriceIqd,
    avgRating: space.avgRating,
    reviewCount: space.reviewCount,
    coverPhotoUrl: space.photos[0] ? space.photos[0].url : null,
  }
}

// Straight-line distance in km between two points (haversine).
function distanceKm(lat1, lng1, lat2, lng2) {
  const rad = (deg) => (deg * Math.PI) / 180
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(a))
}

// The status of the 30 minutes starting at `minute` (0–1410) on `date` (Sulaimani time):
//   closed: outside the weekly hours and extra hours, in a blocked period, already past, or inside the notice time
//   booked: taken by an accepted booking or the buffer after it
//   free:   can be booked
export function slotStatus(space, date, minute) {
  const start = Date.parse(toUtcIso(date, timeOf(minute)))
  const end = start + 30 * 60000
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()

  const inWeeklyHours = space.rules.some(
    (rule) => rule.dayOfWeek === weekday && minute >= minutesOf(rule.startTime) && minute + 30 <= minutesOf(rule.endTime),
  )
  const between = (e) => [Date.parse(e.startsAt), Date.parse(e.endsAt)]
  const inExtra = space.exceptions.some((e) => e.kind === 'extra' && start >= between(e)[0] && end <= between(e)[1])
  const blocked = space.exceptions.some((e) => e.kind === 'blocked' && start < between(e)[1] && end > between(e)[0])
  if ((!inWeeklyHours && !inExtra) || blocked) return 'closed'
  if (start < Date.now() + space.advanceNoticeHours * 3600000) return 'closed'

  const buffer = space.bufferMinutes * 60000
  const booked = space.bookings.some((b) => start < Date.parse(b.endsAt) + buffer && end > Date.parse(b.startsAt))
  return booked ? 'booked' : 'free'
}

// Is the space free for `hours` hours from `startTime` on `date`? (the search's optional time window)
function isFree(space, date, startTime, hours) {
  if (hours < space.minHours || hours > space.maxHours) return false
  for (let minute = minutesOf(startTime); minute < minutesOf(startTime) + hours * 60; minute += 30) {
    // A window may run past midnight into the next day.
    const day = minute >= 1440 ? addDays(date, 1) : date
    if (slotStatus(space, day, minute % 1440) !== 'free') return false
  }
  return true
}
