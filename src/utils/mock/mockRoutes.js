import * as admin from './mockAdmin'
import * as disputes from './mockDisputes'
import * as reviews from './mockReviews'

// TEMPORARY fake answers for endpoints the backend hasn't built yet.
// apiCall uses them only when VITE_USE_MOCKS=true; every other request goes to the real backend.
// When an endpoint is ready on the backend, delete its line from ROUTES (FRONTEND_DOCS.md, Phase 2.A).
//
// A handler gets (params from the path, query string, request body) and returns the answer
// (or a promise of it). Routes marked `mockIdsOnly` answer only for fake ids (starting with "mock-");
// any other id goes to the real backend, so a route like GET /spaces/:id never catches GET /spaces/mine.
//
// All of Sprints 1–3 is live (BACKEND_RESPONSE_SPRINT3.md, 9 Nov 2026).
const ROUTES = [
  // Sprint 4, Phase 4.A (mockReviews.js): one review per renter and space. The bookings are real.
  { method: 'get', path: '/spaces/:id/my-review', handler: reviews.mine },
  { method: 'post', path: '/spaces/:id/review', handler: reviews.create },
  { method: 'patch', path: '/spaces/:id/review', handler: reviews.update },
  { method: 'delete', path: '/spaces/:id/review', handler: reviews.remove },
  { method: 'get', path: '/spaces/:id/reviews', handler: reviews.listForSpace }, // live since Sprint 2; mocked so posted reviews show
  // Phase 4.B (mockDisputes.js): disputes, the admin's dispute screens, and the Report button
  { method: 'get', path: '/bookings/:id/dispute', handler: disputes.forBooking },
  { method: 'post', path: '/bookings/:id/dispute', handler: disputes.open },
  { method: 'get', path: '/disputes/:id', handler: disputes.details },
  { method: 'post', path: '/disputes/:id/reply', handler: disputes.reply },
  { method: 'get', path: '/admin/disputes', handler: disputes.adminList },
  { method: 'get', path: '/admin/disputes/:id', handler: disputes.adminDetails },
  { method: 'post', path: '/admin/disputes/:id/resolve', handler: disputes.resolve },
  { method: 'post', path: '/reports', handler: disputes.report },
  // Phase 4.C (mockAdmin.js): the strike standing, and the admin dashboard
  { method: 'get', path: '/users/me/standing', handler: admin.standing },
  { method: 'get', path: '/admin/stats', handler: admin.stats },
  { method: 'get', path: '/admin/users', handler: admin.listUsers },
  { method: 'post', path: '/admin/users/:id/status', handler: admin.changeUser },
  { method: 'get', path: '/admin/spaces', handler: admin.listSpaces },
  { method: 'post', path: '/admin/spaces/:id/status', handler: admin.changeSpace },
  { method: 'get', path: '/admin/reports', handler: admin.listReports },
  { method: 'post', path: '/admin/reports/:id/close', handler: admin.closeReport },
]

// Returns a function that answers the request (given its query string and body), or null when no
// mock route matches.
export function findMockRoute(method, url, routes = ROUTES) {
  const parts = url.split('?')[0].split('/').filter(Boolean)
  for (const route of routes) {
    const routeParts = route.path.split('/').filter(Boolean)
    if (route.method !== method.toLowerCase() || routeParts.length !== parts.length) continue

    const params = {}
    const matches = routeParts.every((part, i) => {
      if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(parts[i])
      return part.startsWith(':') || part === parts[i]
    })
    if (!matches || (route.mockIdsOnly && !params.id.startsWith('mock-'))) continue

    // A copy, so a page can never change the fake data by accident.
    return async (query, data) => structuredClone(await route.handler(params, query || {}, data || {}))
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
