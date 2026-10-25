// TEMPORARY fake answers for endpoints the backend hasn't built yet.
// apiCall uses them only when VITE_USE_MOCKS=true; every other request goes to the real backend.
// When an endpoint is ready on the backend, delete its line from ROUTES (FRONTEND_DOCS.md, Phase 2.A).
//
// Empty right now: every Sprint 2 endpoint is live (25 Oct 2026). Add a route here when a later
// sprint needs the frontend before the backend, for example:
//   { method: 'get', path: '/bookings/:id', handler: bookingDetails },
//   function bookingDetails(params, query) { return { booking: { id: params.id, … } } }
// Routes marked `mockIdsOnly` answer only for fake ids (starting with "mock-"); any other id goes to
// the real backend, so a route like GET /spaces/:id never catches GET /spaces/mine.
const ROUTES = []

// Returns a function that answers the request (given its query string), or null when no mock route matches.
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
