import apiCall from '../apiCall'
import { fail } from './mockRoutes'

// TEMPORARY fake review endpoints for Phase 4.A (PLAN.md), until the backend builds them.
// One review per renter and space (changed after your review), allowed once the renter has a
// completed booking there. The bookings are real: the mock reads your past bookings from the
// backend to decide, and keeps the reviews here, in memory (a refresh forgets them).
// It also answers a space's review list, so a posted review shows on the space's page. (The
// space's average and count come from the real backend, so they don't change on the mock.)

export const db = { reviews: [] } // { id, spaceId, renterId, rating, comment, renterName, renterPhoto, createdAt, updatedAt }
let counter = 0

// GET /spaces/:id/my-review   -> { review | null, canReview }
export async function mine({ id }) {
  const { user } = await apiCall('get', '/auth/me')
  return { review: answerOrNull(findMine(id, user.id)), canReview: await hasCompletedBooking(id) }
}

// POST /spaces/:id/review  { rating, comment }
export async function create({ id }, query, body) {
  const user = await reviewer(id)
  if (findMine(id, user.id)) fail(409, 'You already reviewed this space.')
  const { rating, comment } = checkBody(body)
  counter += 1
  const now = new Date().toISOString()
  const [first, last] = user.fullName.split(' ')
  const review = {
    id: `mock-review-${counter}`, spaceId: id, renterId: user.id, rating, comment,
    renterName: last ? `${first} ${last[0]}.` : first, renterPhoto: user.profilePhotoUrl,
    createdAt: now, updatedAt: now,
  }
  db.reviews.push(review)
  return { review: answer(review) }
}

// PATCH /spaces/:id/review  { rating, comment }
export async function update({ id }, query, body) {
  const user = await reviewer(id)
  const review = findMine(id, user.id)
  if (!review) fail(404, 'Review not found')
  Object.assign(review, checkBody(body), { updatedAt: new Date().toISOString() })
  return { review: answer(review) }
}

// DELETE /spaces/:id/review
export async function remove({ id }) {
  const { user } = await apiCall('get', '/auth/me')
  const review = findMine(id, user.id)
  if (!review) fail(404, 'Review not found')
  db.reviews = db.reviews.filter((r) => r !== review)
  return { ok: true }
}

// GET /spaces/:id/reviews?page=&limit=   newest first (the Sprint 2 shape)
export function listForSpace({ id }, query) {
  const page = Math.max(1, Number(query.page) || 1)
  const limit = Math.min(50, Number(query.limit) || 10)
  const found = db.reviews.filter((r) => r.spaceId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return {
    items: found.slice((page - 1) * limit, page * limit).map((r) => ({
      id: r.id, rating: r.rating, comment: r.comment, renterName: r.renterName, renterPhoto: r.renterPhoto, createdAt: r.createdAt,
    })),
    total: found.length,
  }
}

// ---------- helpers ----------

// The logged-in user, if they may review this space (a completed booking there, any time ago).
async function reviewer(spaceId) {
  const { user } = await apiCall('get', '/auth/me')
  if (!(await hasCompletedBooking(spaceId))) fail(403, 'You can review a space after a completed booking there.')
  return user
}

// Reads the renter's past bookings from the real backend.
async function hasCompletedBooking(spaceId) {
  const { items } = await apiCall('get', '/bookings', null, { as: 'renter', tab: 'past', page: 1, limit: 100 })
  return items.some((b) => b.status === 'completed' && b.space.id === spaceId)
}

function findMine(spaceId, userId) {
  return db.reviews.find((r) => r.spaceId === spaceId && r.renterId === userId)
}

function checkBody(body) {
  const rating = Number(body.rating)
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) fail(400, 'Please correct the highlighted fields', { rating: 'Choose 1 to 5 stars.' })
  const comment = String(body.comment || '').trim()
  if (comment.length > 1000) fail(400, 'Please correct the highlighted fields', { comment: 'Use at most 1,000 characters.' })
  return { rating, comment: comment || null }
}

// The review as the renter's own answers carry it.
function answer(r) {
  return { id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt, updatedAt: r.updatedAt }
}
function answerOrNull(r) {
  return r ? answer(r) : null
}
