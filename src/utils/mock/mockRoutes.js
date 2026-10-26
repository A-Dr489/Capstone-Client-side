import * as bookings from './mockBookings'
import * as conversations from './mockConversations'
import * as notifications from './mockNotifications'

// TEMPORARY fake answers for endpoints the backend hasn't built yet.
// apiCall uses them only when VITE_USE_MOCKS=true; every other request goes to the real backend.
// When an endpoint is ready on the backend, delete its line from ROUTES (FRONTEND_DOCS.md, Phase 2.A).
//
// A handler gets (params from the path, query string, request body) and returns the answer
// (or a promise of it). Routes marked `mockIdsOnly` answer only for fake ids (starting with "mock-");
// any other id goes to the real backend, so a route like GET /spaces/:id never catches GET /spaces/mine.
const ROUTES = [
  // Sprint 3, Phase 3.A (mockBookings.js)
  { method: 'post', path: '/bookings/quote', handler: bookings.quote },
  { method: 'post', path: '/bookings', handler: bookings.create },
  { method: 'get', path: '/bookings', handler: bookings.list },
  { method: 'get', path: '/bookings/:id', handler: bookings.details },
  { method: 'post', path: '/bookings/:id/accept', handler: bookings.accept },
  { method: 'post', path: '/bookings/:id/decline', handler: bookings.decline },
  { method: 'post', path: '/bookings/:id/cancel', handler: bookings.cancel },
  // Phase 3.B
  { method: 'post', path: '/bookings/:id/confirm', handler: bookings.confirm },
  { method: 'post', path: '/bookings/:id/keep-deposit', handler: bookings.keepDeposit },
  // Phase 3.C (mockConversations.js); the live part is in fakeSocket.js
  { method: 'get', path: '/conversations', handler: conversations.list },
  { method: 'get', path: '/conversations/unread-count', handler: conversations.unreadCount },
  { method: 'post', path: '/conversations', handler: conversations.create },
  { method: 'get', path: '/conversations/:id', handler: conversations.details },
  { method: 'get', path: '/conversations/:id/messages', handler: conversations.messages },
  { method: 'post', path: '/conversations/:id/messages', handler: conversations.send },
  { method: 'post', path: '/conversations/:id/read', handler: conversations.read },
  // Phase 3.D (mockNotifications.js)
  { method: 'get', path: '/notifications', handler: notifications.list },
  { method: 'get', path: '/notifications/unread-count', handler: notifications.unreadCount },
  { method: 'post', path: '/notifications/read-all', handler: notifications.readAll },
  { method: 'post', path: '/notifications/:id/read', handler: notifications.read },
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
